"""Check the four-model snapshot against the fixed Kaggle split and reported metrics."""
import csv
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from core import R, ROOT, ZH, KINDS, metric, stress
from domain_snapshot import render

def test_frozen_domain_outputs():
    data=json.loads((R/'domain_kaggle.json').read_text())
    with (R/'predictions.csv').open(encoding='utf-8-sig') as f:
        truth={row['file']:ZH.index(row['label']) for row in csv.DictReader(f)}
    assert data['files']==list(truth)
    assert len(truth)==2698
    def check(files,row):
        expected=metric([truth[f] for f in files],row['pred'])
        assert all(row[k]==v for k,v in expected.items())
    check(data['files'],data['test'])
    sample=[p.as_posix() for p in stress([Path(f) for f in truth])]
    assert data['stress_files']==sample
    for kind in KINDS:
        check(sample,data['stress'][kind])
    bg=[f.replace(chr(92),'/') for f in json.loads((R/'background.json').read_text())['files']]
    for kind in ['original','green']:
        check(bg,data['background'][kind])
    assert len(data['photos'])==84
    for key,item in data['photos'].items():
        assert set(item)==set(KINDS)
        for scores in item.values():
            assert len(scores)==6 and min(scores)>=0 and np.isclose(sum(scores),1)
        if int(key)<10000:
            assert np.argmax(item['clean'])==data['test']['pred'][int(key)]
    assert (ROOT/'static/domain-results.js').read_text()==render(data)
