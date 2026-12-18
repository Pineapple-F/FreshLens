"""Supplementary controls for FreshLens. Run after features.py and experiment.py.

python controlled_study.py cache
Input order follows results/split.csv; regenerate caches if the split changes.
This script only writes control_* files. No adapter trained with overlapping
sources is exported. Probe and adapter checkpoints are selected on validation
macro F1, with earliest epoch breaking ties.
"""
from pathlib import Path
import argparse
import csv
import json
import random
from collections import defaultdict

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from core import C, R, M, ZH, metric, save
from experiment import logits

torch.set_num_threads(2)


def index_groups(rows):
    groups = defaultdict(dict)
    for i, row in enumerate(rows):
        name = Path(row["file"]).name
        aug = name[:name.index("Screen Shot")]
        key = row["group"]
        assert aug not in groups[key]
        groups[key][aug] = i
    return dict(groups)


def aggregate(samples):
    samples = np.array(samples, dtype=float)
    return dict(mean=float(samples.mean()), sd=float(samples.std()),
                min=float(samples.min()), max=float(samples.max()))


def paired_interval(diff):
    """CI on the mean over repeated randomizations conditional on this dataset."""
    x = np.asarray(diff)
    assert len(x) == 100
    half = 1.98421695 * x.std(ddof=1) / np.sqrt(len(x))  # two-sided Student t, 99 df
    return dict(**aggregate(diff), ci95_mean=[x.mean()-half, x.mean()+half],
                central95_runs=np.quantile(x, [.025, .975]).tolist(),
                positive=int((x > 0).sum()))


def probe_ci(gr, truth, probe, adapter):
    # Paired cluster resampling, conditional on the two fitted seed-42 heads.
    by_group = np.array([
        np.bincount(6*truth[ix]+p[ix], minlength=36)
        for members in gr.values() for ix in [list(members.values())]
        for p in [probe, adapter]
    ]).reshape(len(gr), 2, 6, 6)
    rng = np.random.default_rng(42)
    deltas = []
    for _ in range(2000):
        cm = by_group[rng.integers(0, len(gr), len(gr))].sum(0)
        f1 = (2*np.diagonal(cm, axis1=1, axis2=2)/(cm.sum(1)+cm.sum(2))).mean(1)
        deltas.append(f1[0]-f1[1])
    return np.quantile(deltas, [.025, .975]).tolist()


def study(cache, ranks_only=False):
    def read(path):
        return torch.load(path, map_location="cpu", weights_only=True)
    with (R/"split.csv").open(encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    tr, va, te, ex = [[r for r in rows if r["split"] == s]
                      for s in ["train","val","test","excluded"]]
    assert [len(x) for x in [tr, va, te, ex]] == [1458, 351, 2698, 9092]
    gt, gv, ge, gx = map(index_groups, [tr, va, te, ex])
    assert len(gt) == 162 and len(gv) == 39 and len(ge) == 1310
    assert set(gx) == set(ge) and len(set(gt) | set(gv) | set(ge)) == 1511
    assert all(len(v)==9 for v in gt.values())
    assert all(set(gx[g]).isdisjoint(ge[g]) and len(gx[g])+len(ge[g])==9 for g in ge)
    X,V,E = read(cache/"main.pt").split([len(tr), len(va), len(te)])
    extra = read(cache/"excluded.pt")
    assert len(extra) == len(ex)
    head = read(M/"head.pt")
    def labels(rs):return torch.tensor([C.index(Path(r["file"]).parent.name) for r in rs])
    y, val, test, yx = map(labels, [tr, va, te, ex])
    truth = test.numpy()

    def fit(x, target, seed, linear=False, rank=8, return_adapter=False):
        # Same optimizer, training budget and validation rule as experiment.py.
        torch.manual_seed(seed)
        if linear:
            head6 = nn.Linear(x.shape[1],6, bias=True)
            params = list(head6.parameters())
            pred = head6
        else:
            A=nn.Parameter(torch.randn(rank,768)*.02)
            B=nn.Parameter(torch.zeros(512,rank))
            params=[A,B]
            def pred(z):return logits(z,head,dict(A=A,B=B))
        opt = torch.optim.AdamW(params, lr=.001, weight_decay=.01)
        best=-1
        for epoch in range(1,21):
            for ix in torch.randperm(len(x)).split(64):
                loss=F.cross_entropy(pred(x[ix]), target[ix])
                opt.zero_grad()
                loss.backward()
                opt.step()
            with torch.no_grad():
                score=metric(val,pred(V).argmax(1))["macro"]
                if score>best:
                    best=score
                    selected=epoch
                    saved=[p.detach().clone() for p in params]
        with torch.no_grad():
            for p,b in zip(params,saved):p.copy_(b)
            if return_adapter:
                assert not linear
                return pred(E).argmax(1).numpy(), selected, best, A.detach(), B.detach()
            return pred(E).argmax(1).numpy(), selected, best

    if ranks_only:
        # Same protocol as experiment.py; preserve the original deployed adapter.
        T = head["T"].double()
        centered = T - T.mean(0,keepdim=True)
        result = dict(
            seeds=[42,43,44],
            text_rank=int(torch.linalg.matrix_rank(T)),
            text_singular_values=torch.linalg.svdvals(T).tolist(),
            centered_text_rank=int(torch.linalg.matrix_rank(centered)),
            centered_text_singular_values=torch.linalg.svdvals(centered).tolist(),
            by_rank={},
        )
        original = json.loads((R/"clip.json").read_text(encoding="utf-8"))
        for rank in [1,2,3,4,5,6,8,16]:
            trials=[]
            for seed in result["seeds"]:
                p,epoch,val_score,A,B = fit(X,y,seed,rank=rank,return_adapter=True)
                m = metric(truth,p)
                if f"rank{rank}" in original:
                    old=original[f"rank{rank}"][seed-42]
                    assert old["test"]["cm"] == m["cm"] and epoch == old["epoch"]
                # Verify the argmax of the collapsed linear rule on held-out rows.
                W = head["W"].double() + B.double() @ A.double()
                pred_linear = (E.double() @ W.T @ T.T).argmax(1).numpy()
                singular = torch.linalg.svdvals(centered @ B.double() @ A.double())
                trials.append(dict(seed=seed,epoch=epoch,val_macro=val_score,test=m,
                    argmax_disagreements=int((p!=pred_linear).sum()),
                    centered_update_singular_values=singular.tolist()))
            result["by_rank"][str(rank)] = dict(parameters=1280*rank,trials=trials,
                **{k:aggregate([r["test"][k] for r in trials]) for k in ["macro","acc","recall","fpr"]})
        save("control_ranks.json",result)
        return

    # A head that has no access to text prototypes or the pretrained projection.
    preds=[]
    runs=[]
    for seed in [42,43,44]:
        p,epoch,best=fit(X,y,seed,linear=True)
        preds.append(p)
        runs.append(dict(seed=seed,epoch=epoch,val_macro=best,test=metric(truth,p)))
    with (R/"control_probe.csv").open("w",encoding="utf-8-sig",newline="") as f:
        wr=csv.writer(f)
        wr.writerow(["file","truth","probe42","probe43","probe44"])
        for i,r in enumerate(te):
            wr.writerow([r["file"],ZH[truth[i]],*[ZH[p[i]] for p in preds]])
    lora=json.loads((R/"clip.json").read_text(encoding="utf-8"))
    q=np.array(lora["lora"]["pred"])
    # Cache order sanity check against the packaged rank-8 model.
    assert np.array_equal(logits(E,head,read(M/"lora.pt")).argmax(1).numpy(),q)
    p=preds[0]
    comp=dict(delta_macro_probe_minus_lora=metric(truth,p)["macro"]-metric(truth,q)["macro"],
              ci95_group_bootstrap=probe_ci(ge,truth,p,q),
              both_correct=int(((truth==p)&(truth==q)).sum()),
              probe_only_correct=int(((truth==p)&(truth!=q)).sum()),
              lora_only_correct=int(((truth!=p)&(truth==q)).sum()),
              neither_correct=int(((truth!=p)&(truth!=q)).sum()))
    keys=["macro","acc","recall","fpr"]
    probe=dict(parameters=4614,runs=runs,seed42_vs_rank8=comp,
               mean_probe={k:aggregate([r["test"][k] for r in runs]) for k in keys},
               mean_lora={k:aggregate([r["test"][k] for r in lora["rank8"]]) for k in keys})
    save("control_probe.json",probe)
    print("Probe:",probe["mean_probe"]["macro"],comp,flush=True)

    # Matched contamination. A treated group contributes only one image to
    # training, and no actual test image enters training. For each chosen
    # counterpart, use exactly the same augmentation and class in both arms.
    trials=[]
    with (R/"control_pairs.csv").open("w",encoding="utf-8",newline="") as f:
        wr=csv.writer(f)
        wr.writerow(["seed","slot","augmentation","clean_train","overlap_train","target_group"])
        for seed in range(100,200):
            rng=random.Random(seed)
            clean=[];overlap=[];target=[]
            for c in C:
                pool=[k for k in gx if k.startswith(c+"/")]
                independent=[k for k in gt if k.startswith(c+"/")]
                for a,b in zip(independent,rng.sample(pool,len(independent))):
                    aug=rng.choice(sorted(gx[b]))
                    clean.append(gt[a][aug]);overlap.append(gx[b][aug])
                    target.extend(ge[b].values())
                    wr.writerow([seed,len(clean),aug or "original",tr[clean[-1]]["file"],
                                 ex[overlap[-1]]["file"],b])
            assert len(clean)==len(overlap)==162 and torch.equal(y[clean],yx[overlap])
            seen=np.zeros(len(te),dtype=bool);seen[target]=True
            a,ea,va_score=fit(X[clean],y[clean],seed)
            b,eb,vb_score=fit(extra[overlap],yx[overlap],seed)
            row=dict(seed=seed,clean_epoch=ea,overlap_epoch=eb,clean_val=va_score,
                     overlap_val=vb_score,target_n=int(seen.sum()))
            for name,mask in [("target",seen),("other",~seen),("all",np.ones_like(seen))]:
                for arm,p in [("clean",a),("overlap",b)]:
                    m=metric(truth[mask],p[mask])
                    for k in ("macro","acc"):
                        row[f"{name}_{arm}_{k}"]=m[k]
                for k in ("macro","acc"):
                    row[f"{name}_delta_{k}"]=row[f"{name}_overlap_{k}"]-row[f"{name}_clean_{k}"]
            for k in ("macro","acc"):
                row["target_minus_other_delta_"+k]=row["target_delta_"+k]-row["other_delta_"+k]
            trials.append(row)
    with (R/"control_trials.csv").open("w",encoding="utf-8",newline="") as f:
        wr=csv.DictWriter(f,fieldnames=trials[0].keys());wr.writeheader();wr.writerows(trials)
    out={"trials":100,"class_counts":torch.bincount(y[clean]).tolist(),
         "target_groups":162,"other_groups":1148,
         "interval":"paired t interval of mean over 100 seed draws; conditional on fixed split",
         "summary":{k:(paired_interval if "delta" in k else aggregate)([r[k] for r in trials])
                    for k in trials[0] if k!="seed"}}
    save("control_overlap.json",out)
    print("Matched source controls:",out,flush=True)


if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("cache",type=Path)
    parser.add_argument("--ranks-only",action="store_true",help="Run eight-rank sweep instead of leakage/probe controls")
    args=parser.parse_args()
    study(args.cache,args.ranks_only)
