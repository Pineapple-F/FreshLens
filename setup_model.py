"""Download the published visual encoder without requiring GitHub CLI."""
import argparse
import hashlib
import os
from pathlib import Path
import urllib.request

ROOT = Path(__file__).resolve().parent
WEIGHT = ROOT / 'models' / 'vision' / 'model.safetensors'
URL = 'https://github.com/Pineapple-F/FreshLens/releases/download/v1.0.0/model.safetensors'
SHA256 = '9d8e62abc2580d317a37de831ce36ada9822eb84ad92c5b90414d773e096fb56'


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def ensure_model(proxy=None):
    if WEIGHT.exists() and digest(WEIGHT) == SHA256:
        print('CLIP visual encoder: checksum verified.', flush=True)
        return WEIGHT
    WEIGHT.parent.mkdir(parents=True, exist_ok=True)
    opener = urllib.request.build_opener(
        urllib.request.ProxyHandler({'http': proxy, 'https': proxy})
    ) if proxy else urllib.request.build_opener()
    temporary = WEIGHT.with_suffix('.download')
    print('Downloading published CLIP visual encoder (167 MiB)...', flush=True)
    request = urllib.request.Request(URL, headers={'User-Agent': 'FreshLens/1.1'})
    with opener.open(request, timeout=60) as response, temporary.open('wb') as output:
        total = int(response.headers.get('Content-Length', 0))
        count = 0
        while chunk := response.read(4 * 1024 * 1024):
            output.write(chunk)
            count += len(chunk)
            print(f'  {count / 1024**2:.1f} / {total / 1024**2:.1f} MiB', flush=True)
    if digest(temporary) != SHA256:
        temporary.unlink(missing_ok=True)
        raise RuntimeError('Model checksum mismatch; download discarded. Please retry.')
    os.replace(temporary, WEIGHT)
    print('CLIP visual encoder: checksum verified.', flush=True)
    return WEIGHT


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--proxy', help='Optional HTTP proxy, e.g. http://127.0.0.1:10808')
    parser.add_argument('--check', action='store_true', help='Verify without downloading')
    args = parser.parse_args()
    if args.check:
        if not WEIGHT.exists() or digest(WEIGHT) != SHA256:
            raise SystemExit('Model missing or checksum mismatch. Run python setup_model.py.')
        print('Model checksum verified.')
    else:
        ensure_model(args.proxy)
