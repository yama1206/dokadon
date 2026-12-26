"""ボスのモデルと動きを書き出す。

  python tools/bosses/make.py                 全部
  python tools/bosses/make.py mole grados     名前を指定
  python tools/bosses/make.py --clips mole    動き（boss.json の clips）だけ作り直す

--clips は、絵から作り直したモデルに入れ替えた後でも、骨の名前が同じならそのまま使える。
絵から作った物（art_rigs.json にある名前）は、--clips なしでは飛ばす。作り直しは from_art.py。
"""
import importlib, json, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE)); sys.dont_write_bytecode = True


def main():
    if {'-h', '--help'} & set(sys.argv): print(__doc__); return
    args = sys.argv[1:]; only = '--clips' in args; names = [a for a in args if not a.startswith('-')]; known = []; drawn = json.loads((HERE/'art_rigs.json').read_text(encoding='utf-8'))
    for file in sorted(HERE.glob('stage*.py')):
        for build in importlib.import_module(file.stem).BOSSES:
            name = build.__name__; known.append(name)
            if names and name not in names: continue
            if not only and name in drawn: print(name, '絵から作った物なので飛ばす'); continue
            model, clips = build()
            scale = getattr(model, 'mob', 0) or hasattr(model, 'tall')*1. # 雑魚は、できあがりの大きさを mob に入れておく
            if not only: model.save(clips, bool(scale), scale or 1); continue
            path = HERE.parents[1]/('img/3d/mobs' if scale else 'img/3d/bosses')/name/('mob.json' if scale else 'boss.json'); doc = json.loads(path.read_text(encoding='utf-8')); parts = {p['id'] for p in doc['parts']}
            doc['clips'] = {k: {**c, 'tracks': {p: t for p, t in c['tracks'].items() if p in parts}} for k, c in clips.items()}
            path.write_text(json.dumps(doc, ensure_ascii=False, separators=(',', ':')), encoding='utf-8'); print(name, '動き', len(clips))
    missing = set(names)-set(known)
    if missing: sys.exit('知らない名前: '+', '.join(sorted(missing)))


main()
