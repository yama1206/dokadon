# 頭・胴を横に動かして、もものつけ根・胴・頭の真ん中を暴角と同じ並びにそろえる。首が長いので暴角以外は頭を下げる
# 使い方：python align_fix.py <出力 PUPPET.json> [セット,...（省くと全部）]
# 新しいセットを puppet_export.py で書き出したら、そのセットだけこれを通して index.html の PUPPET に入れる（2回通すと2回ずれるので注意）
import sys, json, copy
import game_pose as G, align_parts as A
# 首が長く見える：4回まとめの絵は首の筒のいちばん下を頭のつけ根にしていた（暴角は筒の途中）。暴角以外は頭を下げる（ドット）
NECK_DROP = 4
def run(pup, ARM, sets):
    ref = A.measure("1b", pup, ARM); TT = (ref["torso"] - ref["thigh"]) / 4; HT = (ref["head"] - ref["torso"]) / 4
    new = copy.deepcopy(pup); info = {}
    for s in sets:
        if s == "1b": continue
        m = A.measure(s, pup, ARM); th, to, he = [m[k] / 4 for k in ("thigh", "torso", "head")]
        dt = (th + TT) - to; dh = (to + dt + HT) - he
        info[s] = (round(dt, 1), round(dh, 1))
        for k, dx in (("torso", dt), ("head", dh)):
            for p in ("a", "b"): new[s]["p"][k][p][0] = round(new[s]["p"][k][p][0] - dx * 4, 1)
        for p in ("a", "b"): new[s]["p"]["head"][p][1] = round(new[s]["p"]["head"][p][1] - NECK_DROP * 4, 1)
    return new, info
if __name__ == "__main__":
    pup, ARM = G.load_html(); sets = sys.argv[2].split(",") if len(sys.argv) > 2 else list(pup)
    new, info = run(pup, ARM, sets); json.dump(new, open(sys.argv[1], "w", encoding="utf-8"), separators=(",", ":"), ensure_ascii=False); print(json.dumps(info))
