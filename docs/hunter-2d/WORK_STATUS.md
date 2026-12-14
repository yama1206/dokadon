# 2.5Dハンター 現在地と引き継ぎ

基準: main の cca21f406963a51b05d9f8775d3d336ef1d6f97e（2026-12-14、8方向透過PNG追加）。常に最新 main を確認する。

| 工程 | 状態 |
| --- | --- |
| ウサギ原画・8方向アトラス | GitHubに存在を確認 |
| 3D空間の試作表示・ギャラリー | コード存在を確認。ユーザーは見た目を好評価、方向切替のカクつきを指摘 |
| 16/32方向補間 | 8/16/32方向の実行時読み込み・自動選択・フォールバックを実装。中間原画は未登録。GPUクロスフェード試験あり |
| 部位分割と骨格連動 | 正面原画15部位の手動マスク・アンカー、親子連動、既存GLB再生用の独立ラボを実装。ゲーム本体の分割絵表示と隠れ面補描は未実装 |
| 武器/攻撃/混合防具 | 既存3D武器は残存。2D専用連動は未実装 |
| Studio統合 | 未実装 |
| PC・スマホの性能/回帰 | 未確認 |

## 次の作業（優先順）
- [ ] P1: 現行方向の見た目・左右・足元・カメラ角度をギャラリーで比較。8方向試作を基準として保存。
- [ ] P2: 8/16/32方向のランタイム対応済み。Studioから16方向の中間原画を受け取り、ギャラリー自動回転で比較・検証。クロスフェードは試験機能、初期値OFF。素材不足時は下位方向へ復帰。
- [ ] P3: ウサギ防具の頭・胴・腰・左右腕脚の分離原画とピボットを作り、リグに追従させる。まず待機・走行・回避。
- [ ] P4: 武器握り、攻撃その他のモーション、部位別装備と描画順。
- [ ] P5: Studioで再現可能な素材制作ツール、PC/スマホの実測、セーブ/戦闘/通信退行確認。

試作URL: https://yama1206.github.io/dokadon/armor-gallery.html?set=forest_rabbit#rabbit2d
村: https://yama1206.github.io/dokadon/hunt3d.html?visual=2.5d&rabbitPreview=1&village=gate

## 更新書式（作業終了時に追記し、上の状態も更新）
- 日付 / 作業者 / ブランチ・コミット
- 実装・素材の変更とその理由
- 実行したテスト・結果（未実行は明記）
- 現在の不具合・制約
- 次に行う具体的な最小タスク

## 2026-12-14 / ChatGPT / main
- AGENTS.md・CLAUDE.md・PIPELINE.md を追加。どちらのエージェントでも最新状態から同じ手順で再開可能。
- tools/check-hunter-2d.mjs と hunter-2d-renderer-checks.mjs を追加。方向判定、角度ラップ、境界のヒステリシス、素材欠損、混合装備での復帰、武器の可視性、破棄処理など35チェックをモック環境で実行し成功。リポジトリ上のPNGヘッダーは1024×1024、8bit RGBAと確認。実ブラウザー・実機は未検証。
- GitHub Actions の hunter-2d-check.yml を追加 (f00edd117985cae06fdc72925781ed1846c49cb1)。ローカル実行: node --experimental-default-type=module tools/check-hunter-2d.mjs (Node.js 22)。Actions実行結果は確認できた場合のみ追記。
- 次の実装: P1/P2。8方向アトラスを維持し、16方向のメタデータ形式と方向切替を実装してテストを拡張。中間素材の画質確認後に採用。続いて分割素材とリグ投影。

## 並行開発の分担（2026-12-14）
- Studio側をClaude、ゲーム描画をChatGPTで並行開発する場合は [STUDIO_INTERFACE.md](STUDIO_INTERFACE.md) の素材交換仕様と変更範囲に従う。
- 8/16/32方向のPNG契約を定義済み（a25bfe34783b3380b180d5a645cbd3b8974bfd07）。16/32方向のランタイム・補間原画はまだ未実装。Studioは別ブランチで既存機能を維持しながら制作タブを追加する。

## 2026-12-14 / ChatGPT / main — 方向切替v2
- ffa547ee971aa6100b338554e7b4c5346094d349: STUDIO_INTERFACE.md のセル規格に合わせ、8/16/32方向のアトラス判定、UV、方向判定、保存を実装。最大方向の利用可能な素材を選び、指定方向がなければ下位へ復帰。既存8方向PNGは変更なし。補間試験は同一アトラスの隣接2画像をGPUでアルファ重み付き混合、初期値OFF。真の中間方向画像生成ではない。
- 584a25b83e6a6a79ac526bca4b0da913315ec0ff: 防具ギャラリーの方向数選択、自動回転、補間ON/OFF比較、Studio出力PNGの登録。保存は方向数別。
- 9375c1f3654cb4ac05e6367fc01ee75bb9ceb09e: ゲームの試作URLに rabbitDirections=8/16/32/auto、rabbitBlend=1 を接続。通常の3Dや戦闘ルールは変更なし。
- 35840988a37120fc2378f000573fed632426b609: 170項目のモック・数学テストを実行し成功。GitHub Actions push run 49315449224 は success。49dc6c5dca0f43dcf600727e4f2aca1e5dc9fe23 で追加PNGヘッダー検査を導入、実行中のため結果は未確認。
- 実WebGLでのシェーダーコンパイル、画質、スマホFPSは未確認。補間で二重像になる場合はOFFへ。16/32方向の中間原画・部位アニメーションは未実装。
- 次の作業: ClaudeのStudio出力16方向PNGをギャラリーに登録して8方向と比較し、足元・左右・装飾の一致を確認。その後、分離原画とボーンの投影・ピボット仕様を共同で確定し、待機/走行/回避のリグ連動を実装する。
- 確認用: https://yama1206.github.io/dokadon/armor-gallery.html?set=forest_rabbit&v=0.49.12-rabbit2d2#rabbit2d
- 試験用: https://yama1206.github.io/dokadon/hunt3d.html?visual=2.5d&rabbitPreview=1&village=gate&rabbitDirections=8&rabbitBlend=1&v=0.49.12-rabbit2d2

## 2026-12-15 / ChatGPT / main — Mixamoモーション再利用の土台
- ユーザー希望: ダウンロード済みMixamoモーションを再利用する。既存の hunter-motions.js / weapon-motion.js とリグを維持し、2D用に動きを作り直すのではなく、その最終関節姿勢から2D表示を駆動する。run.glb / roll-moving.glb / greatsword-slash.glb が main に存在することを確認。PC上の未登録FBX/GLBは今回取り込んでいない。
- 845f9a56ac56f74355c60209d3e8ef9180090b78: hunter-2d-rig.js に15部位（頭・胴・腰・左右上腕・前腕・手・太もも・すね・足）の画面座標投影、仮想端点、2点アンカーからの回転/移動/倍率、奥行き順の基盤を追加。これは描画専用で戦闘・モーションの処理を変更しない。パーツ形式の最終合意はまだ。
- 23565979220f48e5406c3ded453104a156ba6bd5: ゲームに rabbitRigDebug=1 の骨格確認モードを追加。実際のモーション適用後の関節を投影して重ねる。通常表示では実行しない。現状の絵は静止画のまま。
- 72797de5680ce5421dabeed5fea65ee0299def1c: 23項目の数学・モック投影テストを実行して成功。a8ca51dd6dbded5fa1e6804f88347220eebda5b8 でCIへ追加。前回49dc6c5dca0f43dcf600727e4f2aca1e5dc9fe23 のCIは成功確認。新しいCIの結果と実機表示は未確認。
- 試験URL: https://yama1206.github.io/dokadon/hunt3d.html?visual=2.5d&rabbitPreview=1&village=gate&rabbitRigDebug=1&v=0.49.12-rabbitrig1
- 次: Studio担当と部位別の画像矩形・2点アンカー・方向別描画順・骨格との縮尺を合意し、分割原画を既存の関節に追従して描く。まず既存runとroll-movingで接地・関節の継ぎ目を確認。新規Mixamoモーションは既存リグにリターゲットして既存GLB規格へ変換し、必要な場合のみ追加する。

## 2026-12-15 / ChatGPT / main — 原画基準の正面部位試作
- ユーザー指摘: 既存の3D骨格の重ね表示は原画と位置が合わない。原画上のアンカーと3Dリグの基準姿勢を分け、動作差分を原画へリターゲットする方針。
- d9e4469390d301750b09943cb8e032bb4e8ed836: hunter-2d-front-lab.js で256×512の正面セルを実際の輪郭に合わせた15個の手描きポリゴンマスクで分割。各部位の2点アンカー、親子、描画順を定義。82adb93e614338016c2bda28477ef45c8ede7578 で内側の上腕マスクを修正。別方向への展開・隠れた面の補描は未実施。
- 66ac823e6c8245bc8741457c22851d03511ca28f: hunter-2d-lab.html で元絵と分割絵を並べ、既存run/roll-moving/greatsword-slash GLB、静止、再生位置、動作反映量、関節表示、部位単独表示を比較できる試作を追加。5d17ed78313d8cc238945eb0ebdd5b1c407a3f4b でギャラリーにリンク。既存ゲームの戦闘/描画設定を変更しない。
- 5fe36d03360427fb1aaa745f109f147d54eb09ee: 基準姿勢の変換が恒等、肘の親子接続、ポリゴン範囲など50項目の数学テストに成功。ad20eab737fb373c62ac608ee7f0c07c9c367ccc でCIへ統合。実ブラウザーでのモーション再生と見た目は未確認。正面だけの試作で、動くと隠れた絵がなく隙間・重複が出る。3D回転を完全再現するものではない。
- 確認URL: https://yama1206.github.io/dokadon/hunter-2d-lab.html?v=1
- 次: 正面の実機再生とアンカーの目視確認、欠損部分の専用分割原画を補描し、Studio側の制作結果と整合。正面を品質基準にして残りの方向へ展開し、3D空間での接地・遮蔽を実装する。

## 2026-12-14 / Claude / claude/project-thread-gd03v6（Studio側）
- Studio v0.21.0 に「2.5D防具制作」タブを追加（詳細: [STUDIO_2D.md](STUDIO_2D.md)）。既存3D機能・ゲーム本体・既存アトラスは未変更（server.py はルート追加のみ、index.html/app.js はタブ追加のみ）。
- 方向素材（8/16/32、登録・差替、透過、足元・縮尺、検査、反転、360度回転プレビュー）、方向補間（RIFE=PCのGPU用経路、自作オプティカルフロー=CPU、クロスフェード=比較用のみ、自動検査、承認/却下/手描き差替）、部位・関節（自動推定と手動、自動切り分けとブラシ、関節補描、描画順・親・追従ボーン・位置角度倍率、補描原画）、モーション確認（ゲームのモーションGLBを投影：待機/歩行/走行/回避/攻撃/ガード）、書き出し（契約どおりのアトラス＋JSON、部位JSON下書き）、プリセット・一括処理・CLI。
- テスト: `python studio/tests/hunter2d_check.py --browser` 47項目合格（Linux・Chromium、一時データ。mainの最新を統合後）。`node tools/check-hunter-2d.mjs` 合格（統合後のmainの全検査）。forest_rabbit 8方向→16/32方向のフロー補間とアトラス書き出しを確認。
- 品質の実測: 0°→45°間のフロー補間は二重像なし。45°→90°（斜め→側面）は動きが大きく二重像が出て、自動検査が「要確認」を出す。RIFEはクラウドでの実行が許可されず未計測。PC（RTX 4070）で install-rife.ps1 → 比較が次の作業。
- 未確認: Windows実機のStudioでの動作、RIFE実行、スマホ表示、ゲーム側でのアトラス読込。モーションは回避（転がり）が2D分割では破綻しやすい。部位の自動切り分けは目視修正が前提。
- 次の最小タスク: (1) PCでRIFEを導入し 45°→90° の候補を比較。不足なら 67.5° の原画を1枚追加。(2) forest_rabbit の正面・側面・背面で部位の手修正と補描原画。(3) 部位JSONの形式をゲーム担当と合意。部位JSONには main の hunter-2d-rig.js（PART_SEGMENTS・partTransform の2点アンカー）に合わせた runtimeIds と方向別 anchors（セル座標）を出力済み。ゲーム側の正面ラボ（hunter-2d-front-lab.js の手描きマスク）とStudioの切り分け結果の突き合わせが次の合意点。

## 2026-12-14 / Claude / claude/project-thread-gd03v6 — RIFE実測と検査の改善
- りょうさんのPC（RTX 4070）に rife-ncnn-vulkan 20221029（rife-v4.6）を `%LOCALAPPDATA%\DOKADON Studio\tools` に導入し、forest_rabbit 32方向でRIFEとフロー補間を比較（結果はブランチ claude/rife-eval の eval/rife/、要約は STUDIO_2D.md）。
- 0°〜45°・135°〜180°は補間で使える。45°〜135°はRIFEでも崩れる。67.5°/112.5°（反対側も）の原画追加が必要。
- 旧検査はRIFEの崩れを見逃していたため、方法に依存しない「動きで説明できない画素」検査を追加（しきい値6%）。テスト49項目合格（Linux・Chromium）。
- 次: 67.5°・112.5° の原画を用意（ChatGPTで作画）→ Studioに登録 → 残りをRIFE/フローで補間 → 16方向アトラスをゲーム担当に渡す。

## 2026-12-15 / Claude / claude/project-thread-gd03v6・claude/armsdown16 — 腕下ろし16方向
- りょうさんの16方向Tポーズ原画から、PCの Qwen-Image-Edit で腕を下ろした16方向を生成。Studioで背景抜き・足元合わせして契約どおりの `forest_rabbit_16.png`（1024×2048、足元16px・高さ464）を作成: ブランチ claude/armsdown16 の eval/armsdown16_cells/（d369959）。
- 同じブランチに PC 側で作った別版 img/2d/hunter/forest_rabbit_16.png（足元21px・高さ455、現行8方向に合わせた版、8fc93db）もある。ゲーム担当がどちらかを採用する（main には未反映）。
- 方向: 4番（90°）は現行8方向の「右側面」と同じ向きと確認（PC側）。シルエット比較は45°・135°は同じ向き、90°は判定があいまい。ギャラリーでの左右確認（P1）を推奨。
- 16→32方向のフロー補間: 全中間方向で説明できない画素 約6〜7%（境界付近）。採用は目視判断。
- Studio: シート取り込み（連結成分切り出し、横長許可）、Tポーズ基準姿勢、batch folder の任意枚数対応を追加。テスト `python studio/tests/hunter2d_check.py --browser` 50項目合格。
- 次: (1) ゲーム担当が16方向アトラスをギャラリーで8方向と比較・左右確認 (2) 方向ごとに細部が違う原画の差し替え (3) 腕下ろし16方向で部位分割・補描。
