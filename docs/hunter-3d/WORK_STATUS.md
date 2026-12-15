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
