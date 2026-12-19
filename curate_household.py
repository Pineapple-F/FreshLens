"""Select reviewed tabletop photographs and measure the fixed models on them.

Selection reads scene rules and the existing split, never prediction files.
Downloaded originals stay under data/. Sources and selected hashes are retained.
"""
import argparse
from collections import Counter
import csv
import hashlib
import json
from pathlib import Path
import random
import shutil
import zipfile

from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parent
RESULTS = ROOT / 'results'
CLASSES = ['freshapples', 'freshbanana', 'freshoranges',
           'rottenapples', 'rottenbanana', 'rottenoranges']
NAMES = ['新鲜苹果', '新鲜香蕉', '新鲜橙子', '腐坏苹果', '腐坏香蕉', '腐坏橙子']


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def inside(index, ranges):
    return any(first <= index <= last for first, last in ranges)


def select():
    rules_path = RESULTS / 'household_review_rules.json'
    rules = read(rules_path)
    split_path = RESULTS / 'domain_split.json'
    roles = {r['file']: r['split'] for r in read(split_path)['records']}
    rows, inputs, sources = [], {}, {}
    for dataset, rule in rules['sources'].items():
        path = RESULTS / 'external_data' / f'{dataset}.json'
        spec = read(path)
        inputs[path.relative_to(ROOT).as_posix()] = digest(path)
        sources[dataset] = spec['source']
        for index, record in enumerate(spec['records']):
            rows.append({**record, 'dataset': dataset, 'manifest_index': index,
                         'previous_split': roles.get(record['file'], 'external_test'),
                         'scene_candidate': inside(index, rule['include_ranges'])
                         and not inside(index, rule['exclude_ranges'])})
    # Group before selecting, including excluded scene candidates and train/val.
    # This also catches cross-source lookalikes of Sultana training photographs.
    parent = list(range(len(rows)))

    def find(index):
        while parent[index] != index:
            parent[index] = parent[parent[index]]
            index = parent[index]
        return index

    for label in range(6):
        indices = [i for i, r in enumerate(rows) if r['label'] == label]
        hashes = [int(rows[i]['dhash'], 16) for i in indices]
        for a, index in enumerate(indices):
            for b in range(a):
                if (hashes[a] ^ hashes[b]).bit_count() <= rules['similarity_hamming_max']:
                    parent[find(index)] = find(indices[b])
    groups = {}
    for i, row in enumerate(rows):
        groups.setdefault(find(i), []).append(row)
    blocked = {group for group, members in groups.items()
               if any(r['previous_split'] in ('train', 'val') for r in members)}
    rng = random.Random(rules['seed'])
    chosen, used, pools = [], set(), {}
    for dataset in rules['sources']:
        pools[dataset] = {}
        for label in range(6):
            pool = {}
            for group, members in groups.items():
                if group in blocked or group in used:
                    continue
                eligible = [r for r in members if r['dataset'] == dataset
                            and r['label'] == label and r['scene_candidate']
                            and r['previous_split'] not in ('train', 'val')]
                if eligible:
                    pool[group] = eligible
            pools[dataset][CLASSES[label]] = len(pool)
            target = rules['per_source_per_class']
            if len(pool) < target:
                raise ValueError(f'{dataset}/{CLASSES[label]}: only {len(pool)} suitable groups; need {target}')
            for group in rng.sample(sorted(pool), target):
                row = dict(rng.choice(pool[group]))
                row.pop('scene_candidate')
                row['scene_group'] = f"scene-{min(r['file'] for r in groups[group])}"
                row['scene'] = 'light_tabletop_closeup'
                row['scene_note'] = '浅色背景上的水果近拍，有自然阴影或背景纹理'
                path = ROOT / row['file']
                if digest(path) != row['sha256']:
                    raise ValueError('Photo checksum changed: ' + row['file'])
                copied = ROOT / 'data/household_scene' / row['class'] / f"{dataset}-{row['row_index']:05d}.jpg"
                copied.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(path, copied)
                row['selected_file'] = copied.relative_to(ROOT).as_posix()
                chosen.append(row)
                used.add(group)
    chosen.sort(key=lambda r: (r['label'], r['dataset'], r['row_index']))
    manifest = {'schema_version': 1, 'title': '家庭场景照片测试',
                'purpose': 'household_scene_test', 'source_type': 'public_dataset_subset',
                'scene_definition': rules['scene_definition'], 'self_captured': False,
                'selection_uses_predictions': False, 'seed': rules['seed'], 'sources': sources,
                'input_sha256': {**inputs, 'results/household_review_rules.json': digest(rules_path),
                                 'results/domain_split.json': digest(split_path)},
                'reviewed_images': len(rows), 'review_pages': rules['review_pages'],
                'available_groups': pools, 'n': len(chosen),
                'counts': dict(Counter(r['class'] for r in chosen)),
                'grouping': 'same label; dHash Hamming <= 4 connected components across both sources',
                'records': chosen}
    write(RESULTS / 'household_scene_manifest.json', manifest)
    managed = ROOT / 'data/household_scene'
    expected = {ROOT / row['selected_file'] for row in chosen}
    for path in managed.glob('*/*.jpg'):
        if not path.resolve().is_relative_to(managed.resolve()):
            raise ValueError('Unexpected managed photo path')
        if path not in expected:
            path.unlink()
    contact_sheets(chosen)
    print('Selected', len(chosen), 'photographs;', manifest['counts'], flush=True)


def contact_sheets(rows):
    folder = ROOT / 'tmp/household-selected'
    folder.mkdir(parents=True, exist_ok=True)
    for start in range(0, len(rows), 60):
        sheet = Image.new('RGB', (1800, 2100), '#f4f4f0')
        draw = ImageDraw.Draw(sheet)
        for offset, row in enumerate(rows[start:start + 60]):
            with Image.open(ROOT / row['file']) as raw:
                thumb = ImageOps.contain(ImageOps.exif_transpose(raw).convert('RGB'), (292, 176))
            x = (offset % 6) * 300
            y = (offset // 6) * 210
            sheet.paste(thumb, (x + (300 - thumb.width) // 2, y + (176 - thumb.height) // 2))
            draw.text((x + 3, y + 179), f"{start + offset} {row['dataset']} {row['row_index']}", fill='black')
        sheet.save(folder / f'selected-{start // 60:02d}.jpg', quality=94)


def evaluate(batch_size):
    import time
    import numpy as np
    import torch
    from core import metric, M
    from serve import Engine

    manifest_path = RESULTS / 'household_scene_manifest.json'
    manifest = read(manifest_path)
    for path, checksum in manifest['input_sha256'].items():
        if digest(ROOT / path) != checksum:
            raise ValueError('Selection input changed: ' + path)
    engine = Engine()
    names = ['cnn', 'zero', 'lora', 'domain']
    measured = []
    started = time.perf_counter()
    for offset in range(0, manifest['n'], batch_size):
        images = []
        for row in manifest['records'][offset:offset + batch_size]:
            path = ROOT / row['selected_file']
            if digest(path) != row['sha256']:
                raise ValueError('Photo checksum changed: ' + str(path))
            with Image.open(path) as raw:
                photo = ImageOps.exif_transpose(raw).convert('RGB')
                photo.thumbnail((960, 960))
                images.append(photo)
        measured.extend(engine.run_batch(images, include_domain=True).tolist())
        print('Household scene', min(offset + batch_size, manifest['n']), '/', manifest['n'], flush=True)
    scores = np.asarray(measured)
    predictions = scores.argmax(2)
    truth = np.array([r['label'] for r in manifest['records']])
    # The same frozen models previously processed these public datasets. Check
    # that this rerun agrees, while storing this run's actual scores and timing.
    lookup = {}
    for file in ['external_sultana2022.json', 'external_fruitvision2025.json', 'domain_adaptation.json']:
        for row in read(RESULTS / file)['records']:
            lookup[row['file']] = row['pred']
    disagreements = sum(pred.tolist() != lookup[row['file']]
                        for row, pred in zip(manifest['records'], predictions))
    by_source = {}
    for dataset in manifest['sources']:
        mask = np.array([r['dataset'] == dataset for r in manifest['records']])
        by_source[dataset] = {'n': int(mask.sum()),
                              'counts': dict(Counter(CLASSES[int(y)] for y in truth[mask])),
                              'methods': {name: metric(truth[mask], predictions[mask, j])
                                          for j, name in enumerate(names)}}
    previews = []
    for label in range(6):
        for dataset in manifest['sources']:
            row = next(r for r in manifest['records'] if r['label'] == label and r['dataset'] == dataset)
            target = ROOT / 'static/household' / f"{dataset}-{row['row_index']:05d}.jpg"
            target.parent.mkdir(parents=True, exist_ok=True)
            with Image.open(ROOT / row['file']) as raw:
                photo = ImageOps.exif_transpose(raw).convert('RGB')
                photo.thumbnail((640, 640))
                photo.save(target, quality=90)
            previews.append({'image': '/static/' + target.relative_to(ROOT / 'static').as_posix(),
                             'dataset': dataset, 'label': label, 'source_row': row['row_index'],
                             'original_sha256': row['sha256'], 'source': manifest['sources'][dataset]})
    output = {'schema_version': 1, 'title': manifest['title'], 'purpose': manifest['purpose'],
              'source_type': manifest['source_type'], 'self_captured': False, 'simulated': False,
              'provenance': 'fresh local inference using the fixed published models and optional adapter',
              'scene_definition': manifest['scene_definition'], 'n': manifest['n'],
              'counts': manifest['counts'], 'sources': manifest['sources'],
              'selection_manifest_sha256': digest(manifest_path),
              'methods': {name: metric(truth, predictions[:, j]) for j, name in enumerate(names)},
              'by_source': by_source, 'previews': previews,
              'runtime': {'torch': torch.__version__, 'device': str(next(engine.vis.parameters()).device),
                          'batch_size': batch_size, 'seconds': round(time.perf_counter() - started, 2)},
              'weights_sha256': {path.relative_to(ROOT).as_posix(): digest(path) for path in
                                 [M / 'cnn.pt', M / 'head.pt', M / 'lora.pt', M / 'lora-domain.pt',
                                  M / 'vision/model.safetensors']},
              'previous_prediction_disagreements': disagreements,
              'relationship': 'Selected from the existing external datasets; reported separately from the original Kaggle benchmark and full-source results.',
              'records': [{'file': row['file'], 'dataset': row['dataset'], 'label': row['label'],
                           'sha256': row['sha256'], 'pred': pred.tolist(), 'scores': score.tolist()}
                          for row, pred, score in zip(manifest['records'], predictions, scores)]}
    write(RESULTS / 'household_scene.json', output)
    print('Measured household scene results saved; previous top-1 differences:', disagreements, flush=True)
    export_package(manifest, output)


def export_package(manifest, measured):
    folder = ROOT / 'static/household'
    with (folder / 'selection.csv').open('w', encoding='utf-8-sig', newline='') as stream:
        writer = csv.writer(stream)
        writer.writerow(['数据来源', '照片编号', '类别', '原图文件', 'SHA256', '来源页面', '许可'])
        for row in manifest['records']:
            source = manifest['sources'][row['dataset']]
            writer.writerow([row['dataset'], row['row_index'], NAMES[row['label']], row['file'],
                             row['sha256'], source['page'], source['license']])
    target = ROOT / 'tmp/release/FreshLens-household-photos.zip'
    target.parent.mkdir(parents=True, exist_ok=True)
    packaged = {**manifest, 'records': [{**row, 'archive_file': 'photos/' +
                '/'.join(Path(row['selected_file']).parts[-2:])} for row in manifest['records']]}
    note = '家庭场景照片测试\n\n本组共 240 张，六类各 40 张，以浅色背景的桌面近拍为主。\n'
    note += '来源：Sultana 2022、FruitVision 2025，各 120 张。照片按原数据类别保存。\n\n'
    for name, source in manifest['sources'].items():
        note += f"{name}: {source['page']}\n许可：{source['license']}\n\n"
    note += 'manifest.json 记录原图来源和文件检查信息；results.json 是本次实际测试结果。\n'
    with zipfile.ZipFile(target, 'w', compression=zipfile.ZIP_DEFLATED) as archive:
        for row in packaged['records']:
            path = ROOT / row['selected_file']
            if digest(path) != row['sha256']:
                raise ValueError('Packaged photo changed: ' + row['selected_file'])
            archive.write(path, row['archive_file'])
        archive.writestr('manifest.json', json.dumps(packaged, ensure_ascii=False, indent=2))
        archive.writestr('results.json', json.dumps(measured, ensure_ascii=False, indent=2))
        archive.writestr('README.txt', note)
    print('Photo package:', target.name, round(target.stat().st_size / 1024**2, 1), 'MiB', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--select-only', action='store_true')
    parser.add_argument('--evaluate-only', action='store_true')
    parser.add_argument('--batch-size', type=int, default=16)
    args = parser.parse_args()
    if args.select_only and args.evaluate_only:
        parser.error('Choose only one stage')
    if args.batch_size < 1:
        parser.error('Batch size must be positive')
    if not args.evaluate_only:
        select()
    if not args.select_only:
        evaluate(args.batch_size)
