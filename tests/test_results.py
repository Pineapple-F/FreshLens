"""Guard result provenance and split isolation without downloading source photos."""
import json
from pathlib import Path
import sys
import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from core import R,metric


def test_saved_external_predictions_reproduce_reported_metrics():
    for path in R.glob('external_*.json'):
        data=json.loads(path.read_text(encoding='utf-8'))
        if data.get('schema_version')!=1 or 'records' not in data:continue
        assert data['simulated'] is False and data['self_captured'] is False
        y=[r['label'] for r in data['records']]
        for i,(name,value) in enumerate(data['methods'].items()):
            actual=metric(y,[r['pred'][i] for r in data['records']])
            assert actual['cm']==value['cm']
            for key in ['macro','recall','fpr']:assert abs(actual[key]-value[key])<1e-10


def test_adaptation_groups_are_disjoint_and_epoch_uses_validation():
    if not (R/'domain_split.json').exists():return
    split=json.loads((R/'domain_split.json').read_text(encoding='utf-8'))
    groups={role:{r['group'] for r in split['records'] if r['split']==role} for role in ['train','val','test']}
    assert not (groups['train']&groups['val'] or groups['train']&groups['test'] or groups['val']&groups['test'])
    result=json.loads((R/'domain_adaptation.json').read_text(encoding='utf-8'))
    test={r['file'] for r in split['records'] if r['split']=='test'}
    assert {r['file'] for r in result['records']}==test
    assert result['chosen_epoch']==max(result['history'],key=lambda r:r['val']['macro'])['epoch']
    y=[r['label'] for r in result['records']]
    for i,key in enumerate(['cnn','zero','lora','domain']):
        assert metric(y,[r['pred'][i] for r in result['records']])['cm']==result['heldout_test'][key]['cm']
