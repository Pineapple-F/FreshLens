"""Prepare original-image external benchmarks; never labels public images as home captures.

The Hugging Face raw-config mirror is used because Mendeley can block scripted
downloads. Image files remain local; manifests retain provenance and checksums.
"""
import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
import hashlib
import io
import json
from pathlib import Path
import random
import threading
import time
from urllib.parse import urlencode

from PIL import Image, ImageOps
import requests

ROOT = Path(__file__).resolve().parent
CLASSES = ['freshapples', 'freshbanana', 'freshoranges', 'rottenapples', 'rottenbanana', 'rottenoranges']
SOURCES = {
    'sultana2022': {'repo': 'Project-AgML/fresh_rotten_fruit_classification', 'doi': '10.17632/bdd69gyhv8.1',
                    'page': 'https://data.mendeley.com/datasets/bdd69gyhv8/1', 'license': 'CC BY 4.0'},
    'fruitvision2025': {'repo': 'Project-AgML/FruitVision_quality_classification', 'doi': '10.17632/xkbjx8959c.2',
                        'page': 'https://data.mendeley.com/datasets/xkbjx8959c/2', 'license': 'CC BY-NC-ND 4.0'},
}
_local = threading.local()


def session(proxy=None):
    if not hasattr(_local, 'session'):
        _local.session = requests.Session()
        _local.session.headers['User-Agent'] = 'FreshLens-external-evaluation/1.1'
    if proxy:
        _local.session.proxies.update(http=proxy, https=proxy)
    return _local.session


def get(url, proxy=None):
    for attempt in range(6):
        try:
            response = session(proxy).get(url, timeout=(15, 90))
            response.raise_for_status()
            return response
        except requests.RequestException:
            if attempt == 5:
                raise
            time.sleep(min(10,2**attempt))


def class_name(row, labels):
    fruit = row.get('fruit', row.get('fruit_type', '')).lower().strip()
    state = labels[row['label']].lower()
    if fruit not in ['apple', 'banana', 'orange'] or state not in ['fresh', 'rotten']:
        return None
    return state + {'apple': 'apples', 'banana': 'banana', 'orange': 'oranges'}[fruit]


def fingerprint(data):
    with Image.open(io.BytesIO(data)) as raw:
        im = ImageOps.exif_transpose(raw).convert('RGB')
        pixels = hashlib.sha256(f'{im.size}'.encode() + im.tobytes()).hexdigest()
        small = list(im.convert('L').resize((9, 8)).getdata())
        bits = ''.join('1' if small[y * 9 + x] > small[y * 9 + x + 1] else '0' for y in range(8) for x in range(8))
        return {'width': im.width, 'height': im.height, 'pixel_sha256': pixels, 'dhash': f'{int(bits, 2):016x}'}


def download_checked(url,path,expected,proxy=None):
    """Resume large public shards; keep partial bytes if a connection drops."""
    if path.exists():
        with path.open('rb') as stream:
            if hashlib.file_digest(stream,'sha256').hexdigest()==expected:return
    tmp=path.with_suffix('.download')
    for attempt in range(8):
        offset=tmp.stat().st_size if tmp.exists() else 0
        try:
            response=session(proxy).get(url,headers={'Range':f'bytes={offset}-'} if offset else {},stream=True,timeout=(20,120))
            response.raise_for_status()
            if offset and response.status_code!=206:offset=0
            if offset and not response.headers.get('Content-Range','').startswith(f'bytes {offset}-'):
                raise ValueError('Server returned an unexpected byte range')
            count=offset;reported=count//(64*1024**2)
            with tmp.open('ab' if offset else 'wb') as stream:
                for chunk in response.iter_content(1024**2):
                    stream.write(chunk);count+=len(chunk)
                    if count//(64*1024**2)>reported:
                        reported=count//(64*1024**2);print(path.name,round(count/1024**2),'MiB',flush=True)
            with tmp.open('rb') as stream:actual=hashlib.file_digest(stream,'sha256').hexdigest()
            if actual!=expected:raise ValueError('Downloaded shard checksum mismatch')
            tmp.replace(path);return
        except requests.RequestException as error:
            if attempt==7:raise
            print('Download interrupted; resuming',path.name,type(error).__name__,flush=True)
            time.sleep(min(10,2**attempt))


def prepare(name, limit=0, workers=6, proxy=None, parquet=False):
    if parquet:
        return prepare_parquet(name,limit,proxy)
    source = SOURCES[name]
    base = 'https://datasets-server.huggingface.co/rows?'
    def page(offset, revision=None):
        params = dict(dataset=source['repo'], config='raw', split='train', offset=offset, length=100)
        if revision:
            params['revision'] = revision
        return get(base + urlencode(params), proxy).json()
    first = page(0)
    features = {x['name']: x['type'] for x in first['features']}
    labels = features['label']['names']
    rows = first['rows']
    print(name, 'scanning', first['num_rows_total'], 'raw-image metadata rows', flush=True)
    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures = [pool.submit(page, offset) for offset in range(100, first['num_rows_total'], 100)]
        for future in as_completed(futures):
            rows.extend(future.result()['rows'])
    candidates = {c: [] for c in CLASSES}
    for item in rows:
        category = class_name(item['row'], labels)
        if category:
            candidates[category].append(item)
    selected = []
    for category, values in candidates.items():
        values.sort(key=lambda x: x['row_idx'])
        if limit and len(values) > limit:
            values = random.Random(42).sample(values, limit)
        selected.extend((category, item) for item in values)
    print(name, 'selected', len(selected), {c: len(v) for c, v in candidates.items()}, flush=True)
    destination = ROOT / 'data' / 'external' / name
    destination.mkdir(parents=True, exist_ok=True)

    def download(entry):
        category, item = entry
        index, row = item['row_idx'], item['row']
        path = destination / category / f'{index:05d}.jpg'
        path.parent.mkdir(parents=True, exist_ok=True)
        if path.exists():
            data = path.read_bytes()
        else:
            data = get(row['image']['src'], proxy).content
        hashes = fingerprint(data)
        if not path.exists():
            temporary = path.with_suffix('.download')
            temporary.write_bytes(data)
            temporary.replace(path)
        # The viewer's revision is part of the observed image URL. No expiring URLs
        # are committed; row index + revision makes the mirror provenance explicit.
        revision = row['image']['src'].split('/--/')[1]
        return {'file': path.relative_to(ROOT).as_posix(), 'class': category,
                'label': CLASSES.index(category), 'row_index': index, 'mirror_revision': revision,
                'sha256': hashlib.sha256(data).hexdigest(), **hashes}

    records = []
    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures = [pool.submit(download, entry) for entry in selected]
        for future in as_completed(futures):
            records.append(future.result())
            if len(records) % 100 == 0 or len(records) == len(selected):
                print(name, 'downloaded', len(records), '/', len(selected), flush=True)
    records.sort(key=lambda x: (x['label'], x['row_index']))
    seen, unique = set(), []
    for record in records:
        if record['pixel_sha256'] not in seen:
            unique.append(record)
            seen.add(record['pixel_sha256'])
    result = {'schema_version': 1, 'dataset': name, 'source': source, 'purpose': 'external_public_test',
              'self_captured': False, 'mirror_config': 'raw', 'mirror_split': 'train',
              'note': 'Mirror train names storage only; no external image is used for model training. '
                      'Viewer-decoded JPEG bytes are checksummed; byte identity to the Mendeley ZIP is not claimed. '
                      'Distinct rows do not establish distinct physical fruits. Near-duplicate dHash is supplied for audit, not specimen identity.',
              'selection_seed': 42, 'limit_per_class': limit or None,
              'raw_pool_counts': {c: len(v) for c, v in candidates.items()},
              'counts': dict(Counter(x['class'] for x in unique)),
              'selected_before_exact_dedup': len(records), 'exact_pixel_duplicates_removed': len(records) - len(unique),
              'records': unique}
    out = ROOT / 'results' / 'external_data'
    out.mkdir(parents=True, exist_ok=True)
    target = out / f'{name}.json'
    target.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8', newline='\n')
    print('Manifest:', target, flush=True)
    return result


def prepare_parquet(name,limit,proxy):
    """Use checksummed repository Parquet shards, avoiding viewer rate limits."""
    import pyarrow.parquet as pq
    source=SOURCES[name]
    info=get('https://huggingface.co/api/datasets/'+source['repo'],proxy).json()
    revision=info['sha']
    files=get(f'https://huggingface.co/api/datasets/{source["repo"]}/tree/{revision}/raw',proxy).json()
    folder=ROOT/'data'/'external'/name
    folder.mkdir(parents=True,exist_ok=True)
    records=[];pool_counts=Counter();raw_index=0;shards=[]
    for item in files:
        if not item['path'].endswith('.parquet'):continue
        shard=ROOT/'data'/'downloads'/name/Path(item['path']).name
        shard.parent.mkdir(parents=True,exist_ok=True)
        expected=item['lfs']['oid']
        url=f'https://huggingface.co/datasets/{source["repo"]}/resolve/{revision}/{item["path"]}'
        download_checked(url,shard,expected,proxy)
        shards.append({'path':item['path'],'sha256':expected})
        table=pq.ParquetFile(shard)
        metadata=json.loads(table.schema_arrow.metadata[b'huggingface'])
        labels=metadata['info']['features']['label']['names']
        for batch in table.iter_batches(batch_size=32):
            for row in batch.to_pylist():
                index=raw_index;raw_index+=1
                category=class_name(row,labels)
                if not category:continue
                pool_counts[category]+=1
                data=row['image']['bytes']
                path=folder/category/f'{index:05d}.jpg'
                path.parent.mkdir(parents=True,exist_ok=True)
                if not path.exists() or hashlib.sha256(path.read_bytes()).hexdigest()!=hashlib.sha256(data).hexdigest():path.write_bytes(data)
                records.append({'file':path.relative_to(ROOT).as_posix(),'class':category,'label':CLASSES.index(category),
                                'row_index':index,'mirror_revision':revision,'sha256':hashlib.sha256(data).hexdigest(),**fingerprint(data)})
        print(name,'extracted',len(records),'six-class original rows',flush=True)
    if limit:
        records=[record for category in CLASSES for record in random.Random(42).sample(
            [r for r in records if r['class']==category],min(limit,pool_counts[category]))]
    records.sort(key=lambda x:(x['label'],x['row_index']))
    seen=set();unique=[]
    for record in records:
        if record['pixel_sha256'] not in seen:unique.append(record);seen.add(record['pixel_sha256'])
    result={'schema_version':1,'dataset':name,'source':source,'purpose':'external_public_test','self_captured':False,
            'mirror_config':'raw','mirror_split':'train','mirror_revision':revision,'shards':shards,
            'note':'Raw-config Parquet mirror image bytes. Train is the mirror storage split, not used for training. '
                   'Physical specimen identities are unavailable. Original Mendeley archive byte identity is not asserted.',
            'selection_seed':42,'limit_per_class':limit or None,'raw_pool_counts':dict(pool_counts),
            'counts':dict(Counter(r['class'] for r in unique)),'selected_before_exact_dedup':len(records),
            'exact_pixel_duplicates_removed':len(records)-len(unique),'records':unique}
    out=ROOT/'results'/'external_data';out.mkdir(parents=True,exist_ok=True)
    target=out/f'{name}.json';target.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8',newline='\n')
    print('Manifest:',target,flush=True)
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--dataset', choices=[*SOURCES, 'all'], default='all')
    parser.add_argument('--limit-per-class', type=int, default=0, help='0 = all six-class raw images; optional reproducible subset')
    parser.add_argument('--workers', type=int, default=6)
    parser.add_argument('--proxy')
    parser.add_argument('--parquet',action='store_true',help='Download checked raw Parquet shards; requires pyarrow')
    args = parser.parse_args()
    if args.limit_per_class < 0 or args.workers < 1:
        parser.error('limit must be nonnegative and workers must be positive')
    for name in SOURCES if args.dataset == 'all' else [args.dataset]:
        prepare(name, args.limit_per_class, args.workers, args.proxy,args.parquet)
