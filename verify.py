"""Recompute public results and audit source groups without downloading images."""
from core import *
with (R/'split.csv').open(encoding='utf8') as f:rows=list(csv.DictReader(f))
groups={k:{r['group'] for r in rows if r['split']==k} for k in ['train','val','test','excluded']}
assert list(map(len,groups.values()))==[162,39,1310,1310]
assert groups['excluded']==groups['test']
assert len(set.union(*groups.values()))==1511
s=json.loads((R/'summary.json').read_text())
with (R/'predictions.csv').open(encoding='utf-8-sig') as f:pred=list(csv.DictReader(f))
assert [r['file'] for r in pred]==[r['file'] for r in rows if r['split']=='test']
assert all(C.index(Path(r['file']).parent.name)==ZH.index(r['label']) for r in pred)
col=lambda k:[ZH.index(r[k]) for r in pred]
for k in ['cnn','zero','lora']:
    m=metric(col('label'),col(k))
    assert m['cm']==s[k]['test']['cm']
    for key in ['acc','macro','recall','fpr']:
        assert abs(m[key]-s[k]['test'][key])<1e-8
    print(k,'Macro-F1 %.4f, recall %.4f, false positive rate %.4f'%(m['macro'],m['recall'],m['fpr']))
print('Passed: 1,511 groups, 2,698 predictions per model.')
