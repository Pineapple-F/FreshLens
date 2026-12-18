#!/bin/zsh
cd "$(dirname "$0")"
if [[ -x ../../work/.venv/bin/python && -f ../../work/features.log ]]; then
  exec ../../work/.venv/bin/python serve.py
elif [[ -x .venv/bin/python ]]; then
  exec .venv/bin/python serve.py
elif command -v uv >/dev/null 2>&1; then
  exec uv run --python 3.11 --with-requirements requirements.txt serve.py
else
  python3 -m venv .venv && .venv/bin/python -m pip install -r requirements.txt && .venv/bin/python serve.py
fi
