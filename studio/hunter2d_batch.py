"""Batch tool for 2.5D hunter projects (same code as the Studio tab).

Examples (repository root, Studio Python):
  python studio/hunter2d_batch.py list
  python studio/hunter2d_batch.py new forest_rabbit --name ウサギ防具 --import forest_rabbit.png --directions 16
  python studio/hunter2d_batch.py run <project id> [...] --steps matte normalize interpolate export --methods rife flow
  python studio/hunter2d_batch.py folder <set> <folder with 00.png..07.png> --directions 16 --preset ウサギ標準
"""
import argparse
import json
import os
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import hunter2d_routes  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]


def data_dir():
    if os.environ.get('DOKADON_STUDIO_DATA'):
        return Path(os.environ['DOKADON_STUDIO_DATA'])
    return Path(os.environ['LOCALAPPDATA']) / 'DOKADON Studio'


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest='command', required=True)
    sub.add_parser('list')
    new = sub.add_parser('new')
    new.add_argument('set')
    new.add_argument('--name')
    new.add_argument('--directions', type=int, default=8)
    new.add_argument('--import', dest='atlas')
    new.add_argument('--preset')
    run = sub.add_parser('run')
    run.add_argument('projects', nargs='+')
    run.add_argument('--steps', nargs='+', default=['matte', 'normalize', 'interpolate', 'export'])
    run.add_argument('--methods', nargs='+', default=['rife', 'flow'])
    folder = sub.add_parser('folder', help='new project from 8 direction images named 00..07 (png/jpg/webp)')
    folder.add_argument('set')
    folder.add_argument('path', type=Path)
    folder.add_argument('--name')
    folder.add_argument('--directions', type=int, default=8)
    folder.add_argument('--preset')
    args = parser.parse_args()
    store = hunter2d_routes.Store(data_dir(), ROOT)
    if args.command == 'list':
        result = store.summary()['projects']
    elif args.command == 'new':
        result = store.create({'set': args.set, 'name': args.name, 'directions': args.directions,
                               'importAtlas': args.atlas, 'preset': args.preset})
        result = {'id': result['id'], 'directions': result['directions']}
    elif args.command == 'run':
        result = store.batch({'projects': args.projects, 'steps': args.steps, 'methods': args.methods})
    else:
        project = store.create({'set': args.set, 'name': args.name, 'directions': args.directions, 'preset': args.preset})
        step = args.directions // 8
        for base in range(8):
            source = next((p for ext in ('png', 'jpg', 'jpeg', 'webp') for p in [args.path / f'{base:02d}.{ext}'] if p.is_file()), None)
            if source:
                store.upload(project['id'], base * step, source.read_bytes())
        result = {'id': project['id']}
    print(json.dumps(result, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
