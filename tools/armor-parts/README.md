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

## 着た姿の絵から作るやり方（巨象から、2026-12-25）
絵もPCの画像生成で作る。男女で別のデザインにできる。
1. 着た姿（前と後ろ）の絵を作り、`side.py KEY` で横を足す（`view3/KEY.png`）。
2. `piece.py KEY/部位`：3方向から同じ部位だけを切り出し、ほかを消させる（`cut/KEY/部位.png`）。頭の防具は、髪を消すのをもう1回かける。
3. `prep_views.py SET` → `gen.py` → low → unwrap → paint → fit。くっきりさせる `redraw.py` は要らない（`_hi.png` は写しでよい）。
4. 男は `SET_m`、女は `SET_fa`・`SET_fb` で別々に作り、`near-male.glb` と `near-female.glb` を1つのフォルダーに集めて `install.py`。
- 肩当てが大きい時は部位 `plate` に分ける（catalog の body の parts に plateL・plateR を足す）。袖と一緒だと腕を下ろした時に角が横へ寝る。
- 顔を出す頭の防具は install.py の `OPEN` に足す（顔と髪を隠さない）。
- 胴の脇の穴を暗くしたくない時は `SET/nohole` という空のファイルを置く。
- `gamecheck.py 出力先 SET:性別`：狩りで着た姿とエラーを見る。
- 帽子のふちが頭から浮く時は fit.json の head に `hug`（`q`＝前・横・後ろを何m寄せるか、`yf`・`yb`＝ふちの高さ）。catalog の head に `"hairFit":"cloth-cap","faceOpening":"none"` を足すと、髪が帽子の中に収まり、前のふちも切れない。`head.py OUT.png SET:性別:style=raven` で髪型ごとに頭を近くから見る。
- 薄い布や板の部位は、減らす時に表と裏の壁が混ざって模様が崩れる。`outer.py SET/PART` で裏の壁を外してから low に進む（元は `raw_full.glb`）。針穴だらけの形（面を減らすと表面がごつごつになる）は、先に `close.py SET/PART` で穴を埋める（scikit-image が要る）。
- 黒い布の胴は、腕の穴と間違えて暗く塗られるので `nohole` を置く。
- fit.json：胴 `low`＝裾の細さ、腰 `front`・`back`＝膝とかかとのためのスカートの膨らみ（m）、脚 `pelvis`＝前が開いた腰当ての下を埋める黒い布（半径x,y,z・中心y,z）。
- 頭の輪飾りと筒の袖は `hand.py` で計算して作る。髪の太さは `hairshape.py none`（髪をつぶさない時）で測る。輪飾りには `hairFit` を付けない（髪がつぶれて隙間と地肌が見える）。
- 手が開いて見える時は catalog の arm に `handRoll: 90` と `fingerReach: 0.14`（install.py の OPT）。
- 狩場9〜12の組は、`data/world.json` の装備の行の `look` を専用の組の id に変える（変えないと目録には出ても、ゲームの装備は借り物の形のまま）。`gamecheck.py` が教える。
- **胴の高さ**：襟の前が 1.67〜1.70（床からのm）になるように fit.json の body `top`・`bot` を決める。低いと首が長く、襟が浮いて見える。`head.py` で首、`chest.py` で脇を必ず見る。
- 脇に穴が開く時は body の `lining`＝[r,g,b]：素体の形の下地を脇だけに足して塞ぐ。袖が細い筒に見える時は upperArm の `k`（素体の腕は半径 約0.06）。
- 絵は `tpose.py KEY` でTポーズの前と後ろを作り、横も足してから部位に分ける。
- 女性用は `compare.py` で元の絵と同じ背丈に並べ、胸のいちばん出た所と帯の高さを線で比べる。ずれは body `ymap`＝[[今の高さ, 直した高さ], …] と waist `top` で直す。
- 襟が広くて首が浮く時は body `neck`（1より小さくすると寄る）と `neckline: true`（素体の首を布の色で足す）。
- `tside.py KEY` がTポーズの横を足して三面図 tpose/KEY.png にする。piece.py の `T` にその中の範囲を書く。`trim9.py` は砂蛇だけの手直し（同じ絵に二度かけない）。

## 素体の寸法に合わせる（必ずやる、2026-12-26）
防具は絵の幅だけで合わせず、素体（男女）を測ってから体に沿わせる。
1. `python girth.py` … 素体の首・胸・腰・腕・脚の幅、奥行き、周りを測って `body.json` に書く（素体を変えた時だけ）。
2. `fit.json` のその防具に `"snug":{}` を入れて `python fit.py 名前`。`snug.py` の表 `CM`（男女・部位ごとの、体からの距離の下限と上限）に収まるように動かす。形で変えたい部位だけ `snug` の中に `lo`・`hi`・`hang`・`side` を書く。
3. `python snug.py 名前` … 体との隙間（cm、前・横・後ろ）を出す。マイナスはめり込み。首・手首・足首の端のほかにマイナスが無いことを確かめる。
4. 上着が一続きの服は、腰の上端を胴の下へ入れる（紅蓮の男性の `snug` を手本に）。裾の角が跳ねる時は `hemline`・`tip`、切れ目から裏が見える時は `under`。
5. `six.py`・`zb.py`・`mot6.py`・`mix6.py` で前後左右、動き、組み合わせを見る。絵と並べる図は `near.py`。
裾の細い女性防具は `install.py` で腰に `armsClose` を付ける（腕を体の横へ下ろす立ち姿）。広がった短い裾には付けない（手が裾に隠れる）。
6. 女性の背中の反りは `wardrobe.js` の `uprightTorso` が、素体と防具を同じだけ動かして直す（2026-12-26）。GLB は動かす前の形のまま作り、二重に直さない。
7. 長い裾の防具は `install.py` で腰に `physics` の `trail` を付け、`runs.py` で走る姿を後ろと横から必ず見る（付けないと靴が裾を突き抜ける）。
