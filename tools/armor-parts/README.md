# 部位ごとの絵から防具を作る道具（2026-12-25）
作業は `rabbit-3d-trials/parts5/`（git対象外）にこのフォルダーの中身を写して行う。元の絵は `src/`（6部位×前・横・後ろの1枚、背景を抜いた物）。順番：
1. `prep.py SET`：絵を18枚に切る。範囲は boxes.json。
2. `gen.py SET`：ComfyUI（8188）の Hunyuan3D 2mv で形にする（1部位1〜2分）。横の絵は `left` に入れる。
3. `redraw.py SET`：絵をくっきりさせる。ComfyUI を使うので gen と同時に回さない。
4. `run.sh SET`：low（面を減らす）→ unwrap（UV）→ paint（色）→ fit（男女の体に合わせる）。
5. `install.py SET`：`img/3d/wardrobe/` に入れ、遠距離版を焼き、catalog.json に足す。`--nofar` は試し。**すでに載っている組の行は書き換えない。**
6. `shot.py OUT.png SET:性別:動き`：ポート18799で配信して目録を撮る。`stretch.py` は動いた時に引き伸ばされた三角を探す。

- 体ごとの寸法の直しは fit.json（部位名、`部位_m`・`部位_f`）。
- 形がぺらぺらの板になった部位（氷嶺の剛猿の前腕）は、`gen.py SET/PART --views front,side --force` で前半分だけ作り、`raw_half.glb` にして `halves.py SET/PART .7` で後ろ半分を足す。
- catalog の `armpit:true` は、胴の幅が広く肩当てが下に垂れる鎧用。脇の高さ（1.36）で布が裂けて黒い板のように見えるのを防ぐ。胴は 0.275 で切られて袖側は腕の部位になるので、body と arm の両方に付ける。
- 絵が要る防具は docs/hunter-3d/ARMOR_ART_PROMPTS.md。
