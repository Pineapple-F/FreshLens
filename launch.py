"""Cross-platform first-run setup and launcher. Uses the Python running this file."""
import argparse
import hashlib
import os
from pathlib import Path
import subprocess
import sys
import venv

ROOT = Path(__file__).resolve().parent


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--proxy', help='Optional HTTP proxy for dependency/model downloads')
    parser.add_argument('--no-model', action='store_true', help='Browse existing samples without new-image inference')
    parser.add_argument('--setup-only', action='store_true')
    args = parser.parse_args()
    if sys.version_info < (3, 12):
        raise SystemExit('Please install Python 3.12 or newer; the pinned NumPy build requires Python >=3.12.')
    env = ROOT / '.venv'
    python = env / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')
    if not python.exists():
        venv.EnvBuilder(with_pip=True).create(env)
    marker = env / '.freshlens-requirements'
    fingerprint = hashlib.sha256((ROOT / 'requirements.txt').read_bytes()).hexdigest()
    if not marker.exists() or marker.read_text() != fingerprint:
        command = [str(python), '-m', 'pip', 'install', '-r', str(ROOT / 'requirements.txt')]
        if args.proxy:
            command.extend(['--proxy', args.proxy])
        subprocess.run(command, cwd=ROOT, check=True)
        marker.write_text(fingerprint)
    if not args.no_model:
        from setup_model import ensure_model
        ensure_model(args.proxy)
    if not args.setup_only:
        subprocess.run([str(python), str(ROOT / 'serve.py')], cwd=ROOT, check=True)


if __name__ == '__main__':
    main()
