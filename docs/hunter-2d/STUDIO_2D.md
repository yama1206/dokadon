# DOKADON Studio 2.5D防具制作（Studio側の仕様と現状）

担当: Claude（Studio側）。ゲーム描画（hunt3d.html / armor-gallery.html / hunter-2d.js / 既存アトラス）は変更しない。素材交換は [STUDIO_INTERFACE.md](STUDIO_INTERFACE.md) に従う。

## 起動と場所
- Studio の「2.5D防具制作」タブ（`#hunter2d`）。既存の3D防具生成・装着プレビュー・武器工房などとは独立。
- フロント: `studio/hunter2d.js`（工程タブ）、`studio/hunter2d-parts.js`（部位・関節）、`studio/hunter2d-anim.js`（骨格投影・モーション）、`studio/hunter2d.css`
- サーバー: `studio/hunter2d.py`（画像処理の本体。Pillow/numpy/scipyのみ）、`studio/hunter2d_routes.py`（API）。`server.py` は2か所のフックのみ追加。
- 保存先: `<Studioデータ>/hunter2d/projects/<id>/`（project.json、slots/、candidates/、raw/、parts/、export/）。プリセットは `hunter2d/presets.json`。ゲームの `img/` には書き込まない。
- 一括処理CLI: `python studio/hunter2d_batch.py list|new|run|folder`
- 検査: `python studio/tests/hunter2d_check.py [--browser] [--shots DIR]`（一時データで本体サーバーを起動し、コア・API・画面を検査。Chromiumの場所は環境変数 DOKADON_CHROMIUM で指定可）

## 工程タブ
1. 方向素材: 8/16/32方向の切替（原画は等間隔の番号を維持）、方向ごとの登録・差し替え、背景透過（外周から連結した背景色のみ。囲まれた白い毛皮は残す）、縮尺と足元（身長464px・足元16px・足元の中心をセル中央）、検査（透過、足元、身長、中心、半透明）、承認/却下、左右反転で作る（mirroredFromを記録）、360度回転プレビュー（ドラッグ・自動回転・原画だけ表示・基準線。ゲームと同じく最寄り方向＋ヒステリシスで切替、クロスフェードなし）。
2. 方向補間: 中間方向ごとに候補を作り、前後の原画と並べて比較。方法は
   - RIFE（rife-ncnn-vulkan、PCのGPU/Vulkan）: RGBは黒背景の乗算済み色、αは別のグレー画像として補間して合成。t=0.5以外は再帰（32方向）。未導入なら `studio/install-rife.ps1` で `<Studioデータ>/tools` に導入。
   - オプティカルフロー（CPU、自作）: 双方向のピラミッドLucas–Kanade、中間フロー近似（Super SloMo式）、αで遮蔽を考慮した合成。
   - クロスフェード: 二重像の比較用。採用ボタンなし。
   自動検査（半透明率、面積、身長、前後の方向から動きで説明できない画素の割合）で「要確認」を出す。最後の検査は方法に依存せず（RIFEにも適用）、forest_rabbit で正常0.5〜4%、崩れ10〜20%、しきい値6%。候補は原画と区別して保存し、承認するまで書き出しは draft。崩れた方向は手描き差し替え・反転・却下→再生成。
3. 部位・関節: 方向ごとに関節20点（自動推定→ドラッグ/数値で調整）、骨カプセルによる自動切り分け（太もも上の腰布・草摺は腰に割当）、ブラシで塗り直し/割り当て解除、耳・リボン・毛皮などの任意部位、追従ボーン・親・描画順（奥行きから自動→上下で調整）・位置/角度/倍率、関節補描（隣接部位の関節付近の画素を重ねて切り出し、回転で穴が開かないようにする）、補描原画の登録（隠れて見えない部位や裏面）、関節を曲げて隙間を確認する表示、警告（画素なし・少ない・自動のみ）。
4. モーション確認: 待機・歩行・走行・回避・攻撃（片手剣/大剣）・ガード。ゲームの `img/3d/hunter/motions/*.glb` を `hunter-motions.js` の `loadHunterMotions` と `hunter-rig.js` の骨格でそのまま読み、関節を方向のカメラ平面へ投影。部位は原画の長さを保ち、向きだけモーションから取る（伸縮0.6〜1.12倍、カメラ方向を向いた骨は親の回転へ寄せる、骨盤の傾きは±35°）。足はクリップごとの最低点を床にして接地。待機はゲームにクリップがないため呼吸と腕の揺れの手続き。
5. 書き出し・一括処理: 契約どおりのアトラスPNG（8: forest_rabbit.png 1024×1024、16: _16 1024×2048、32: _32 2048×2048）とメタデータJSON、部位データ（下書き）。制作設定プリセットの保存・新規作成時の適用。複数プロジェクトの一括（透過・足元・補間・書き出し）。

## 書き出し形式（v1）
- `<set>[_16|_32].png` と同名 `.json`: `format: dokadon-hunter2d-atlas`, `version: 1`, directions, columns/rows, cell, size, foot, order, turn, frames[{index, angle, rect, source(source/flow/rife/manual/mirror), from, mirroredFrom, status}], draft, unapproved。
- `<set>_parts.json` と `<set>_parts/dNN_<part>.png`: `format: dokadon-hunter2d-parts`, `version: 1`, `draft: true`（ランタイム未合意）。defs（id, label, bone, slot=防具5スロット, parent, optional）、frames[dir]{joints, order, pivots, offsets, edits, status, overlap, images}。部位画像はセル座標の offset に置くと原画に一致する（検査で IoU>0.97 を確認）。
- ボーン名は hunter-rig.js の HN と同じ（hips, chest, head, uArmL…footR）。2D関節名は hunter2d-anim.js の JOINTS。

## 決めごと・注意
- 回転の向きは既定「右回り（90°で右側面）」。ゲームの方向判定との左右照合は P1（ゲーム側）の結果で合わせる。プロジェクト設定で切替可能。
- 32方向の補間元は既定で原画のみ（承認済み中間を補間元にしない）。
- 混合装備・欠損時の扱いはゲーム側の仕様に従う。Studioは欠損を警告し、勝手に補わない。
- メッシュ変形は未実装（剛体＋関節補描）。毛皮・布に2ボーンの変形を部位単位で追加する予定。

## RIFE実測（2026-12-14、りょうさんのPC RTX 4070、rife-v4.6）
- 1回約0.74秒（透過分を含め1枚約1.5秒、22.5°刻みの間は再帰で約3秒）。32方向の中間24枚をRIFEとフローの両方で約80秒。
- 0°〜45°: 両方きれい。45°〜135°（斜め前→真横→斜め後ろ）: 両方崩れる（RIFEは腕や毛皮が溶けて黒くにじみ、フローは二重像）。135°〜180°: RIFEのほうがすっきり。左右反対側も同じ傾向。
- 結論: 真横の前後は補間では作れない。67.5°・112.5°（と反対側の247.5°・292.5°）の原画を追加すれば、残りの間は補間で作れる見込み。
- 比較画像と数値: ブランチ claude/rife-eval の eval/rife/。

## 2026-12-15 追加: シート取り込み・Tポーズ・腕下ろし16方向
- 方向タブ「シートを取り込む」: 1枚に並んだ複数方向（透過または白背景）を連結成分で切り出し、行→列の順で 0（正面）から右回りに登録。`allowWide` はセルに収まらない横長（Tポーズ）を共通縮尺で縮めて登録（`wideScale`）。
- 部位タブの基準姿勢: `apose`（通常）/ `tpose`。Tポーズ素材は部位・関節推定用。側面でカメラに向いた腕は下ろせない制約あり。
- 腕下ろし16方向: りょうさんのPCの ComfyUI で Qwen-Image-Edit 2511（fp8 + Lightning 4step、Apache 2.0、約38秒/枚）を使い、Tポーズ16方向から腕を下ろした16枚を生成。Studioで背景抜き・足元合わせ・検査（全方向問題なし）→ `forest_rabbit_16.png/json` を書き出し。ブランチ claude/armsdown16 の eval/armsdown16_cells/。
- 16→32方向のフロー補間: 説明できない画素は全中間方向で約6〜7%（しきい値6%付近、8→16のときの10〜19%より大幅に改善）。目視でも大きな溶けはないが、境界ぎりぎりのため承認は目視判断。出力 eval 用（/mnt/project-files/hunter2d/armsdown/）。
- 16枚は1枚ずつ生成したため、背中のリボンや前垂れの細部が方向ごとに少し違う。ゲームで回したときに気になる方向は描き直しまたは再生成で差し替える。
