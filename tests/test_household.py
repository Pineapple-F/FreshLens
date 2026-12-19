"""Check the scene test's coverage, split isolation and measured score tables."""
from collections import Counter
import hashlib
import json
from pathlib import Path
import sys

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from core import C, metric


def load(name):
    return json.loads((ROOT / 'results' / name).read_text(encoding='utf-8'))


def test_scene_selection_has_balanced_coverage_and_no_training_neighbors():
    manifest = load('household_scene_manifest.json')
    selected = manifest['records']
    assert len(selected) == manifest['n'] == 240
    assert Counter(r['class'] for r in selected) == dict.fromkeys(C, 40)
    assert Counter((r['dataset'], r['label']) for r in selected) == {
        (source, label): 20 for source in manifest['sources'] for label in range(6)}
    assert len({r['sha256'] for r in selected}) == 240
    assert len({r['scene_group'] for r in selected}) == 240
    blocked = [r for r in load('domain_split.json')['records'] if r['split'] in ('train', 'val')]
    for i, row in enumerate(selected):
        assert row['previous_split'] not in ('train', 'val')
        for other in blocked + selected[:i]:
            if row['label'] == other['label']:
                assert (int(row['dhash'], 16) ^ int(other['dhash'], 16)).bit_count() > 4
    for path, expected in manifest['input_sha256'].items():
        assert hashlib.sha256((ROOT / path).read_bytes()).hexdigest() == expected


def test_scene_metrics_match_every_measured_prediction():
    result = load('household_scene.json')
    manifest_path = ROOT / 'results/household_scene_manifest.json'
    assert hashlib.sha256(manifest_path.read_bytes()).hexdigest() == result['selection_manifest_sha256']
    assert result['simulated'] is False
    assert result['previous_prediction_disagreements'] == 0
    assert {r['file']: r['sha256'] for r in result['records']} == {
        r['file']: r['sha256'] for r in load('household_scene_manifest.json')['records']}
    for source in [None, *result['sources']]:
        rows = [r for r in result['records'] if source is None or r['dataset'] == source]
        stats = result['methods'] if source is None else result['by_source'][source]['methods']
        truth = [r['label'] for r in rows]
        for i, name in enumerate(['cnn', 'zero', 'lora', 'domain']):
            predictions = [r['pred'][i] for r in rows]
            assert predictions == np.asarray([r['scores'][i] for r in rows]).argmax(1).tolist()
            actual = metric(truth, predictions)
            assert actual == stats[name]


def test_scene_previews_cover_both_sources_and_all_classes():
    result = load('household_scene.json')
    assert len(result['previews']) == 12
    assert {(p['dataset'], p['label']) for p in result['previews']} == {
        (source, label) for source in result['sources'] for label in range(6)}
    selected_hashes = {r['sha256'] for r in result['records']}
    for photo in result['previews']:
        assert photo['original_sha256'] in selected_hashes
        assert (ROOT / photo['image'].lstrip('/')).is_file()
        assert photo['source']['license'] == result['sources'][photo['dataset']]['license']
