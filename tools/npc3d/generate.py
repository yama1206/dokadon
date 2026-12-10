"""村人（鍛冶屋の親方・よろず屋の娘・集会所の受付嬢）の形を ComfyUI の Hunyuan3D 2.1 で作る。
使い方（PC）: ComfyUI Desktop を起動してから  py tools/npc3d/generate.py
できたGLBは img/3d/npc/{名前}_raw.glb に置かれる。"""
import argparse, hashlib, json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'armor3d'))
from generate import Comfy, prep, reference  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
NPC = ROOT / 'img/3d/npc'
WORKFLOW = ROOT / 'img/3d/src/hy3d_workflow_api.json'

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--url', default='http://127.0.0.1:8188')
    ap.add_argument('names', nargs='*', default=['smith', 'shop', 'guild'])
    a = ap.parse_args()
    comfy = Comfy(a.url)
    for name in a.names:
        graph = json.loads(WORKFLOW.read_text(encoding='utf-8'))
        graph['7']['inputs']['steps'] = 40
        graph['8']['inputs']['octree_resolution'] = 320
        graph['10']['inputs']['target_face_count'] = 30000
        images = {'2': prep(reference(NPC / 'src' / f'{name}_front.jpg'))}
        # ComfyUI は同じ名前の画像を上書きしないので、絵ごとに違う名前で送る
        key = name + hashlib.sha256(images['2']).hexdigest()[:12]
        target = NPC / f'{name}_raw-{key}.glb'
        if target.exists():
            target.unlink()
        out = comfy.generate(images, graph, target)
        final = NPC / f'{name}_raw.glb'
        out.replace(final)
        print(f'{name}: {final} ({final.stat().st_size // 1024} KB)', flush=True)

if __name__ == '__main__':
    main()
