# DOKADON Studio

Windows上で動くドカドン専用の制作ツールです。防具の画像、生成結果、装着設定、ステージ案をローカルに保存します。

## 起動

このPCではデスクトップの **DOKADON Studio** をダブルクリックすると、ブラウザーで http://127.0.0.1:8719/ が開きます。ComfyUIが動作中なら接続し、停止中なら既存のComfy DesktopインストールにあるPythonとチェックポイントでローカルバックエンドを起動します。

別のPCではWindows PowerShellでリポジトリのルートから実行します。Python 3.12 x64とComfy Desktop版のHunyuan3D 2.1が必要です。

~~~powershell
powershell -ExecutionPolicy Bypass -File .\studio\install.ps1
~~~

セットアップはStudio専用の仮想環境を %LOCALAPPDATA%\DOKADON Studio\python に作ります。依存ライブラリを既に備えたPythonを使用する場合は -ReusePython が使えます。ブラウザーを開かずに起動する場合は次のコマンドを使います。

~~~powershell
& "$env:LOCALAPPDATA\DOKADON Studio\python\Scripts\python.exe" studio\launcher.py --no-browser
~~~

起動時のログは %LOCALAPPDATA%\DOKADON Studio の studio.log と comfy.log です。生成中ステータス、入力PNG、GLB、処理時間、GPU使用率、VRAM、システムRAMは同じ保存先の jobs に残ります。生成計測は数秒間隔のサンプルです。

## 防具を作る

1. **防具工房**で暴角のサンプルを開くか、PNG、JPEG、WebPをドロップします。画像名の「正面・側面・背面」または front・side・back を最初に判定し、そのほかは登録順に割り当てます。横または縦に等分した1枚の三面図も指定できます。
2. 部位と方向を選び、切り抜き範囲を確認します。暴角は既存の座標を再利用します。ほかの画像はシルエットを想定した初期範囲が入り、必要に応じてドラッグで上書きできます。1枚に収まらない部位はその部位だけ画像を差し替えられます。透過を保持した切り抜きPNGは生成履歴から取得できます。
3. 生成したい部位を選び、キューへ追加します。頭・胴・上腕・前腕・腰・脚を選べ、腕と脚は左右別です。Hunyuan3D 2.1は正面画像から形状を生成します。側面の厚みや兜の顔開口を整えたい場合は **三面図の輪郭（CPU）** も選べます。どちらの方法でも、登録した方向からテクスチャを投影します。
4. 履歴で完了した部位を選ぶと、ゲームの素体に装着します。正面・側面・背面、待機・走行・攻撃を切り替え、位置・回転・縮尺を保存できます。**同じバッチを装着** で生成済みの部位をまとめて装着できます。異なる防具も、部位ごとに順に選べば組み合わせられます。面頬付きの兜は内側の素体の顔を隠せます。三面輪郭で開口を選んだ場合は、既存の顔出し兜の形状を参考に顔の空間を作ります。
5. **GLBを保存**で部位モデル、**装着位置付きGLB**で装着時のバインド姿勢の座標を反映した静的モデルを出力できます。モーション確認はゲームの骨とウェイトを使うStudio内のプレビューです。装着設定のJSONは同じ部位に読み込めます。

GPUジョブは順次実行します。途中でStudioが停止した場合は再起動時にComfyUIのプロンプト履歴へ再接続します。実行中のジョブを中断した場合、再開は対象部位の先頭からです。中断は対象プロンプトIDを指定してComfyUIに通知します。VRAM不足を検知するとoctree 192、24ステップで一度再試行します。標準設定はoctree 256、30ステップです。生成の終了後、ComfyUIのキューが空いた時にモデルの解放を要求します。

## ステージを組む

ステージ案を新規作成・編集・複製し、JSONに出力できます。既存の8ステージの敵プール、ボス、素材名、描画用の色をひな形として使えます。既存の背景画像があるステージ1～4では画像も使えます。地形の長さ・起伏、天候・時間帯、解放条件・討伐条件・報酬を記録できます。樹木・岩・障害物・雑魚・ボスはプレビュー上で配置し、背景配置は自動配置もできます。

案は stages.json に保存します。出力データはバージョン1で、既存ゲームと同じ敵IDを使い、配置の x をステージ全長に対する0～1の割合で保持します。戦闘への読み込み、当たり判定、条件と報酬の実行、Hunyuan3Dでの背景オブジェクト生成は未実装です。

## ローカル運用

標準ではStudioと起動するComfyUIをループバックに限定します。スマートフォンでの操作画面はブラウザー幅390pxで確認しています。同じPC以外から操作する場合は、信頼できる暗号化済みのプライベートネットワークでPCのプライベートIPv4アドレスにバインドし、16文字以上の認証用パスワードを設定してください。ユーザー名は studio です。StudioのHTTP Basic認証自体に暗号化はありません。

~~~powershell
$env:DOKADON_STUDIO_PASSWORD = '<16文字以上のパスワード>'
& "$env:LOCALAPPDATA\DOKADON Studio\python\Scripts\python.exe" studio\server.py --bind '<PCのプライベートIPv4>'
~~~

既定ポートは8719です。通常起動とプライベート接続起動は同じ保存先を使うため、片方だけを起動します。このPCではLAN公開やファイアウォールの変更を行っていません。

## 既存環境とファイル構成

| 目的 | 既存実装・場所 |
|---|---|
| ComfyUI API | 127.0.0.1:8188。調査時のComfyUIは0.47.3、Python 3.13.12、PyTorch 2.12.1+cu130 |
| ComfyUI Python | %LOCALAPPDATA%\Comfy-Desktop\ComfyUI-Installs\ComfyUI\ComfyUI\.venv\Scripts\python.exe |
| 既存プロセス | venvのPythonで -s ComfyUI\main.py。Desktopの生成したモデル設定ファイルと共有input/outputを引数に指定 |
| モデル | %LOCALAPPDATA%\Comfy-Desktop\ComfyUI-Shared\models\checkpoints\hunyuan_3d_v2.1.safetensors |
| 既存の生成 | img/3d/src/hy3d_workflow_api.json と tools/armor3d/generate.py。画像の余白、Euler、CFG 5.5、VAE、surface net、デシメーションを再利用 |
| 三面図・前処理 | tools/armor3d/sources.json、views.py、pack.py。暴角の座標は sources.json、色の欠損埋めは pack.py の project_texture |
| 素体・装着 | img/3d/hunter/base.glb と前後WebP、catalog.json。hunt3d.html の骨、ウェイト、装着位置、モーションを使用 |
| 戦闘・ステージ | index.html の STAGES、QUESTS、ENEMIES、buildStage。現行の解放や報酬はコードに組み込まれています |
| Studio | server.py（ローカルAPIとキュー）、pipeline.py（生成とGLB）、game_bridge.py（既存ゲームの部位装着・モーション）、preview.js（3D表示と書き出し）、app.js（操作画面）、launcher.py と install.ps1（起動） |

以前の生成スクリプト自体は、Pillowが使えるPythonから次の形式で起動できます。既存スクリプトは一部の三面図を views.py の工程へ振り分け、Studioは同じ入力と座標を使ってHunyuan3Dへ投入します。

~~~powershell
python tools\armor3d\generate.py --url http://127.0.0.1:8188 <部位名>
~~~

本体から再利用している関数名やデータ宣言が変更された場合は、game_bridge.py と /stage-templates.js の抽出位置も確認してください。Studioはプレイ中の画面、ゲームのセーブ、既存の武器や防具へ書き込みません。

## 検証と引き継ぎ

- 暴角の三面図 img/3d/parts/bull_triview_alpha.png で実生成しました。最初の兜の試行はDecimateMeshの placement_mode を辞書で渡して失敗し、既存の成功履歴と同じ文字列 midpoint に修正して成功しました。
- Hunyuan3Dで全6部位・左右別9メッシュを生成しました。兜は標準設定で45.179秒、三角形3,452、計測最大VRAM 9,242 MiB、RAM 18,962 MiBでした。他8メッシュの低VRAM設定は26.408～33.784秒/件、計測最大VRAM 8,762 MiB、RAM 17,502 MiBでした。GPU使用率のピークは100%でした。
- 腰の生成を実行中に中断し、同じジョブを再開して完了しました。左脚はStudioのプロセスを再起動し、保存済みのプロンプトIDから処理を引き継いで完了しました。ComfyUIの自動起動コマンドは別のループバックポートで既存チェックポイントの検出まで確認し、本来の8188のComfyUIは稼働したままです。
- 三面輪郭も全9メッシュで実行し、約0.3～0.4秒/件で完了しました。暴角のHunyuan3D版は側面の形状が薄くなった部位があります。三面輪郭版は側面の輪郭を反映し、同じ素体で装着できます。どちらの方法でも現物に合わせた位置や厚みの確認は必要です。
- ステージ案の自動配置、ボス配置、保存、複製、再読み込みを別の検証用保存先で確認しました。メインの保存先に試験用ステージは作成していません。
- デスクトップにショートカットを作成し、リンクの参照先と起動用スクリプトを確認しました。自動審査がショートカット自体の起動操作を拒否したため、ダブルクリックと同じ起動操作の確認は残っています。
- 既存のPlaywrightが利用できるPythonで、次のコマンドを実行できます。インストール時の制作ツールにはPlaywrightは不要です。

~~~powershell
python studio\smoke.py 88ac919853e74562bc081d869a6d3526 --all
python studio\smoke.py 7ed9509c5644495eb54146fac66cc034 --all
~~~

- ローカル開発ブランチは codex/dokadon-studio です。対象リポジトリが公開設定のため、後から指定された「外部への公開は行わない」に従ってコミットはローカルに保持します。
- 次に進める項目は、一般的な三面図の部位検出精度、別の防具一式の装着確認、三面図を用いた形状生成の比較、ステージ案をセーブから分離して戦闘で読む機能、武器・モンスター工房、性能データ編集です。


## 武器工房

武器名と正面画像を指定して生成します。側面（左から）と背面も指定すると Hunyuan3D の三面図モデルを使います。三面図は刃先を上、柄を下にして、同じ縮尺でそろえてください。透過または白背景の PNG、JPEG、WebP に対応します。

三面図モードには ComfyUI のチェックポイント `hunyuan3d-dit-v2-mv_fp16.safetensors` が必要です。生成結果は武器工房で握り位置・角度・大きさを調整でき、GLB と握り・ポーズの設定をそれぞれ保存できます。
