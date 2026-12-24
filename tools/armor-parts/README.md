# 部位ごとの絵から防具を作る道具（作りかけ、2026-12-25）
作業は `rabbit-3d-trials/parts5/`（git対象外）で行う。ここは控え。順番：
`prep.py SET`（絵を切る）→ `gen.py SET`（ComfyUI 8188 の Hunyuan3D 2mv、1部位1〜2分。横の絵は left に入れる）→ `redraw.py SET`（絵をくっきり）→ `run.sh SET`（low→unwrap→paint→fit）→ `install.py SET`（遠距離版と catalog.json。--nofar で試し）→ `shot.py`（ポート18799で配信して目録を撮影）。
- 2026-12-25：土竜の6部位の形はできた。着色と体への合わせ（fit.py）は書いたが、画面での検品はまだ。体ごとの直しは fit.json。
- 絵が要る防具は docs/hunter-3d/ARMOR_ART_PROMPTS.md。
- 次に直す所：paint.py が「uv がない」で止まる。unwrap.py の export_materials="NONE" のせいで trimesh が UV を読まないらしい（未確認）。材質を1つ付けて書き出す。warp の計算も2分近くかかるので、部位ごとに別プロセスにする。
