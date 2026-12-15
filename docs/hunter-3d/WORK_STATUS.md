# 3D装着工房　2026-12-15

## ウサギ胴の襟補正（2026-12-15）
- v0.51.0 / Studio v0.22.0（experiment/rabbit-image-to-3d → main）。forest_rabbit の body に openCollar を設定。兜を外したときと別シリーズの頭装備では毛皮の切り口を内側へ折り込み、首の素体を残す。ウサギの兜の装着時は元の形を維持。過去に保存した工房の設定にも補正を適用する。
- 工房で素顔・クワガタ頭・ウサギ頭を正面／横／背面、近遠で比較。走行・大剣・歩行も抜き取り確認。遠距離版を拡大すると襟の角ばりが残る。

## クワガタ女性用・装着工房（2026-12-15）
- experiment/rabbit-image-to-3d、基点 cae8963。確認先は wardrobe.html?set=stag_beetle 。追加シリーズの一式ボタンは catalog.json の5枠と性別から構成する。通常起動時は従来どおりウサギを表示。
- 添付三面図を2mvで全身生成、44.083秒、6,582 MiB（GPU全体）、274,846三角形。角のみを頭装備に残し共通素体の髪と顔を表示。9部位で近距離97,124、遠距離85,239三角形。遠距離の腹の欠けを防ぐため胴・頭は近距離の削減率を維持。中間物と個別処理はローカル rabbit-3d-trials/stag/ に保管。
- 5枠着脱、ウサギとの混合、近遠、設定保存再読込、正面・横・背面、走行・大剣をローカル工房で確認。腰の甲殻と手の接触、横の色伸び、スマホ実機・通信戦での品質は追加確認が必要。
対象ブランチ `experiment/rabbit-image-to-3d`、ベース `origin/main c785d37`、生成試験ツール `d2aae8c`。ゲーム 0.50.0、Studio 0.21.0。実験ブランチで試用する。公開版への採用判定は保留。

## 確認経路
- リポジトリ直下で `python -m http.server 18762 --bind 127.0.0.1` を実行。http://127.0.0.1:18762/wardrobe.html で試着。ゲームは http://127.0.0.1:18762/hunt3d.html?visual=wardrobe 。男性は &sex=male を付ける。通常起動は従来表示。Studio は studio/server.py から起動した画面の「3D装着工房」。試験用の Studio は DOKADON_STUDIO_DATA を別フォルダーに設定して別ポートで起動する。
- 工房は初期状態で女性用の跳ね兎一式を表示。装備の所持やセーブを変更しない。ゲームの試験表示では既存の所持状態・装備 ID を利用する。男性用の兎は後日別制作の指定。男性のときは女性用モデルを適用しない。既存表示・試作データを削除していない。
- 素体、分割、スキニング、モデル追加と確認手順は [PIPELINE.md](PIPELINE.md) を参照。

## 実装結果と測定
- 支給画像上段の男性、下段の女性を既存の ComfyUI / Hunyuan3D 2mv で生成。男性 39.963 秒・6,089 MiB、女性 38.404 秒・6,473 MiB。ウサギは高解像度三面図の全身版 42.294 秒・6,089 MiB、元 224,442 三角形。いずれも seed 42、20 steps、octree 256、片側面は反転。VRAM は GPU 全体の約 200 ms 間隔の測定。ComfyUI のパッケージ・モデルは変更なし。元画像・非圧縮中間ファイルはローカルの rabbit-3d-trials/ にあり Git 対象外。
- Blender 5.3 で軽量化。女性素体 33,168 / 11,164、男性 35,644 / 11,990、ウサギ 71,811 / 47,789 三角形（近 / 遠）。遠距離の兎は 1024 角、近距離は 2048 角の JPEG。両方を四方向と動作で確認。遠距離で手指や紐、毛皮の細部が簡略化される。
- Windows、RTX 4070、Edge ヘッドレス、工房 1200×820。静止画キャプチャと計測は別。4人走行、各条件の安定後60フレーム、床込み。近距離 287,244 三角形・5 draw・約180 fps、遠距離 191,156・5 draw・約183 fps、自動 215,178・5 draw・約182 fps。GC 後の JS ヒープとバッファ保持量は近距離約23 MB、遠距離約20 MB、自動約35 MB。GPU メモリ、ブラウザー全体の消費量は含めない。同じモデルの4人は同じジオメトリを共有する。
- 4タブ同一PCの実ゲーム lhost/lguest で P1～P4 の参加、HP 表示、移動、3人分の遠隔素体、P4離脱を確認。通信仕様を変更していない。切替直後にホスト19 FPSの表示があり、各タブを前面にして2.2秒待った再試験のHUDは各180 FPS、P95 6ms、全シーン202～246 draw、約26.8～29.4万三角形、ブラウザー報告 JS ヒープ約110～135 MB。自動描画解像度85～100%。工房の同時4装備試験とは条件が異なる。
- 戦闘の通信内容は位置・向き・体力などに限定されているため、他人の実装備・性別・攻撃姿勢は再現できない。試験表示では遠隔3人は女性共通素体と移動量による歩行・走行。村では既存の装備・関節情報を使う。未指定の性別は見ている側の選択に従う。これを拡張する場合は旧クライアントとの互換性と通信仕様の合意が必要。
- 工房の男女切替、5枠の着脱、混合、正面・側面・背面、骨格とウェイト、揺れ、設定保存・再読込、GLB追加、JSON入出力、全19表示、既存24クリップの読込、390×844表示をテスト。ゲーム通常起動・男女試験モード・村・装備交換とセーブ不変をテスト。node --test tests/multiplayer-perf.test.mjs と画像生成グラフの --self-test に合格。

## 次の品質確認
1. 実スマホの4人戦とインターネット経由の試験は未実施。初回ロード、継続負荷、発熱、復帰時のメモリを確認する。PCの画面幅変更だけで実機合格にしない。
2. ウサギは同一全身メッシュから切り分けたため開いた断面がある。特に肩、腰、膝、手と腰飾りの重なり、攻撃時のスカートを継続確認する。関節角に応じた揺れ制限は厳密な衝突判定ではない。顔と髪も単一表面からの区分で髪の下の頭皮は未補完。全組合せ・全フレームでの貫通解消は未保証。
3. 男性用防具は別制作待ち。工房の既存シリーズは既存の立体形状を活用。全モンスターの新規三面図による再生成・個別検品は未完。モデル別設定を保存してからゲームへの採用判定を行う。

---

以下は画像生成開始前の記録。未検証・未実装の記述は当時の状況。

# ウサギ防具 画像→3D 試験（2026-12-15）
## 方針
ユーザーの指示により2.5D開発は中止し、画像から実メッシュを生成する方式を試す。旧方式・main・戦闘・セーブ・装備IDには変更しない。この文書は試験ブランチの方針であり、正式な量産ルールは結果を確認してから決める。

## 現在地
- experiment/rabbit-image-to-3d / 4f2b43b3c70a70d816eb211c32127ebc01bd5c3a: tools/rabbit-image-to-3d.py を追加。ComfyUI公式のHunyuan3D 2mv形状生成グラフを参照。四面図の抽出、共通余白・背景、APIグラフ、実行時のノード検査、逐次キュー、履歴保存を実装。出力は実験ディレクトリだけ。
- PCのComfyUIはこのチャットから接続不可。GPU生成、VRAM、実機モデル品質、テクスチャ、分割、骨格への装着は未検証/未実装。
- GitHubの旧8方向原画は腕を下ろした状態のスモークテスト用。最終品質の比較には高解像度・正投影T/Aポーズ四面図を使う。前の16方向TポーズPNGはチャット添付から入手する必要がある。8方向アトラスの順序は hunter-2d.js の定義に従う。16方向は同じ順序であることを目視確認する。
- 既存モデルの参照: https://yama1206.github.io/dokadon/armor-gallery.html?set=forest_rabbit

## PCでの実行（PowerShell、リポジトリのルート）
```powershell
git fetch origin experiment/rabbit-image-to-3d
git worktree add ../dokadon-rabbit-trial origin/experiment/rabbit-image-to-3d
cd ../dokadon-rabbit-trial
python -m pip install Pillow
python tools/rabbit-image-to-3d.py --self-test
python tools/rabbit-image-to-3d.py --atlas img/2d/hunter/forest_rabbit.png
```
既存作業ツリーは変更しない。最後のコマンドは生成をせず四面図・APIグラフを用意する。向きや背景を目視確認。
ComfyUI Desktopを起動し、使用中のモデルディレクトリの checkpoints に公式の hunyuan3d-dit-v2-mv_fp16.safetensors を配置する（既存2.1とは別モデル）。
モデル: https://huggingface.co/Comfy-Org/hunyuan3D_2.0_repackaged/resolve/main/split_files/hunyuan3d-dit-v2-mv_fp16.safetensors
公式チュートリアル: https://docs.comfy.org/tutorials/3d/hunyuan3D-2
利用条件も公式モデルカードで確認する。
```powershell
python tools/rabbit-image-to-3d.py --atlas img/2d/hunter/forest_rabbit.png --execute
```
ComfyUI出力の dokadon_trial 以下にGLB、作業ディレクトリの rabbit-3d-trials 以下に入力画像・グラフ・履歴を保存する。エラーの場合は勝手に既存環境を書き換えない。VRAM不足なら --resolution 128 で再試験する（品質差があるため比較時は設定を揃える）。
## A/B比較
- A: 全身4枚（front.png, left.png, back.png, right.png）を入れたフォルダ。--input で指定。Tポーズ全身から一体生成。
- B: 同じデザインで独立した防具四面図を parts/head, parts/body, parts/upperarm, parts/forearm, parts/waist, parts/leg 等に配置し --parts parts を併用。各フォルダの画像名はAと同じ。各部位の裏面が描かれていること。既存の素体と同一スケールへ合わせる作業は別途必要。
- 16方向シート（4×4）を使う場合は --atlas <ファイル> --cols 4 --rows 4。俯瞰原画は初回試験のみ。本番は正投影の水平視点を使う。
- 最初は形状のみ。同じseed、解像度、stepsで比較。前後左右の耳・毛皮・腰装飾・体型、隙間、形状の融合、生成秒数、VRAMを比較。VRAMはPC上で計測する。テクスチャ、軽量化、骨格、装備分割は合格後。
- 次: PCで旧原画を使った全身GLBを1個出し、Blenderで表裏・腕・腰を確認。結果と画像を共有。その後Tポーズ全身と部位別を生成し、既存ギャラリーに独立した比較モードを作る。モーションと装備IDは保持する。
- v0.51.0 検証済み。tools/test-wardrobe.py（4体表示含む）、tests/multiplayer-perf.test.mjs、生成グラフの自己テスト。ゲーム側は引き続き visual=wardrobe で試用。

## v0.51.1 クワガタ肩の修正（2026-12-15、experiment/rabbit-image-to-3d → main）
- stag_beetle の近遠 GLB の body 内に既存の毛皮テクスチャを使った裏当てを追加（各1,280三角形増）。closedShoulders で肩先を丸め、頭の回転から肩を分離。ウサギ胴の形状は変更なし。
- 腕なし、クワガタ腕、ウサギ腕で正面、横、上方を確認。待機、走行、大剣を近遠で抜き取り確認。tools/test-wardrobe.py 成功。拡大時の毛皮と髪の境界、スマホ実機での見え方は引き続き確認対象。
