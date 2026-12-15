# 3D素体と装備の制作手順

## 共有仕様

- 座標は glTF の Y 上、Z 正面、キャラクターの左が +X。正面・真横・背面のTポーズを同一倍率で用意する。反対側の絵がなければ鏡像で補い、非対称部分を確認する。元絵の性別・寸法を記録する。生成元、加工中間物、Studio の保存データはリポジトリ外か rabbit-3d-trials/ に保管する。
- 現行GLBは座標原点が体の中央。足裏が約 -0.98、頭頂 +0.99、肩 Y 約 +0.56。ロード時に床を Y=0 に合わせる。素体頭部は首を固定したまま約89%に縮小して7.5頭身に近づける。防具はこの補正を含んだ外寸で作る。
- hunter-rig.js の HN 17関節・SLENDER_SK が共通骨格。左右の向き、階層とモーションのトラック名を変更しない。工房・試験表示とも同じ Bone を用いる。装備メッシュの skinIndex/skinWeight を読み込み時に設定。GLB単体では静的で、リグは実行時に付く。揺れ用の追加8関節は通信とモーションの配列に含めない。
- wardrobe.js は部位ごとのローカル変換、ボーン固定、2関節ブレンド、表示範囲、揺れを担当。髪・顔・胸・腹・上腕・前腕・手・腰・太もも・すね・足の11領域を三角形の中心から推定。境界の素体を薄く残して隙間を軽減。形状により原画・メッシュの修正が必要。全装備で覆う場合は素体GLBを読まない。
- 近距離から8超で遠距離、6未満で復帰。読込完了まで旧モデルを保持し、遅れて返った古い装備変更は破棄。同じURLと調整の形状は参照カウントで共有する。非表示処理後に同一テクスチャの部位をまとめる。装備の交換では骨格を作り直さない。
- ゲームの既存モーションは hunter-motions.js と hunt3d.html を使用。工房の wardrobe-motion.js は既存クリップを読む。Tポーズ、待機、歩行、しゃがみ、ジャンプ・着地は工房の確認用。戦闘操作や攻撃判定を追加しない。工房は動きの確認用で、武器本体のプレビューは既存の武器工房を使う。

## 量産手順

1. Studioの既存生成、または tools/rabbit-image-to-3d.py を使う。入力は front.png / right.png / back.png / left.png。Hunyuan3D 2mv は形状生成。元のComfyUI環境の更新は不要。着色済みでテクスチャ内蔵のGLBにする。桜・紐・顔は原画投影後、側面の境界を確認する。今回の着色・背景処理は個別の試験工程で、汎用自動着色は未実装。
2. 分割済みであればそのまま次へ。単一メッシュの場合、次のコマンドで9部位の初期形状を作る。Python の numpy、trimesh、Pillow を使用。入力はTポーズでZ方向の中心が0付近のモデル。形状を高さ1200単位に正規化する。--guide で neck、shoulder、elbow、belt、thigh、leg_width、skirt_back、crown を JSON で変更できる。耳のないモデルでは crown を増やして頭頂と肩の距離を調整する。元モデルごとに検品する。

```powershell
python tools/split-wardrobe.py source/wolf.glb source/boar.glb --sex female --out staging
blender -b --factory-startup --python-exit-code 1 -P tools/prepare-hunter-3d.py -- staging prepared
```

3. Blender 5.3で各部位を軽量化し、-near.glb と -far.glb を作る。入出力は別の作業ディレクトリにする。この手順の far は仮のもの。遠距離の防具は26方向の遮蔽を部位別に調べて、境界と可視面の隣接領域を保護してから削減する。近距離では内部面の除去を行わない。全面が同じテクスチャの素材を推奨。髪や薄い布でアルファが必要な場合は JPEG 変換を避ける。
   続けて防具の遠距離版を近距離版から作り直す。見えない内壁を除いて形だけを減らし、色を新しい1枚の絵に写す（腰の面が減らない、模様が崩れる、つなぎ目に穴が開く問題を避ける）。素体の far には使わない。

```powershell
blender -b --factory-startup --python-exit-code 1 -P tools/bake-far-lod.py -- prepared/wolf-near.glb img/3d/wardrobe/wolf-far.glb
```

   面数の目標は出力名の次の引数に JSON ファイル（例 {"waist":16000}）、画像の大きさはさらにその次の引数で変えられる。近距離版を直したら必ず作り直す。
4. 3D装着工房で男女を選び「新しい防具を追加」。英小文字・数字・下線のシリーズIDとテクスチャ内蔵GLBを指定。頭 head、胴 body、腰 waist、腕 upperArmL / upperArmR / armL / armR、脚 legL / legR。単一部位の場合も名前に左右を明記する。部位指定で読み込んだ独立モデルには外接箱による自動補正を行う。1部位の複数メッシュは同じGLBにまとめる。設定は男女・装備枠・内部メッシュ名で区別される。
5. 位置XYZ、角度XYZ（度）、倍率XYZを調整。自動ウェイトの関節幅・補正、または固定ボーンを指定する。「骨格」と「ウェイト」で確認。非表示範囲を実際に覆う領域に限定する。腰は skirt、上着は cape / fur、頭は hairTail、腕は tassel を用途に合わせる。強さ、減衰、角度上限、脚との間隔を確認。単一部位の選択時にも非表示範囲と揺れは装備枠全体に適用される。
6. 5枠を個別に外し、別装備と混ぜ、四方向・走行・攻撃・ガード・しゃがみ・ジャンプで確認。4人表示とLODを切り替え、描画差と速度を測定する。髪の下、切断面、腰飾りや脚の奥側を特に確認。
7. 「保存」はブラウザーごとの localStorage、追加GLBは IndexedDB。「ゲーム用出力」は設定一式の catalog.json。GLBは別途通知された名前で配置する。公開前に出力JSONを既存の img/3d/wardrobe/catalog.json と比較し、対応するシリーズの必要な変更だけを統合。far がない場合は near を共用。モデル更新時は既存の装備データの modelSet と同じIDに対応させる。新規の能力やレシピは別途既存の登録手順で扱う。装着工房からゲームセーブや能力値は変更しない。

補足：2026-12-15 以降の支給画像は、兜や頭巾の空洞の中、目のあたりに赤い点が付く（りょうさんの指定）。点の位置を測って catalog の face の高さ・左右・奥行きを決める。点は形状生成と着色の前に、周りの黒で塗りつぶす。防具にも赤い布があるので、探すのは顔の空洞の中だけにする。

補足：胴と腰のように2枠で1つの素体領域を覆う場合は、胴に "hideWith":{"belly":"waist"} を付ける。同じシリーズがそろったときだけ隠れる。肩の毛皮や肩当てが高さ1.68を超える胴には "closedShoulders":true を付ける。緑背景の三面図は、細い指や布の先に緑が残るので着色前に抜く。

補足（大きな肩当て）：肩当てを胴と腕から切り離し、plateL・plateR という部品にして胴の "parts" に入れ、胴に "shoulderPlates":1.1 を付ける。値は腕への追従の上限で、3で腕と完全に同じ動き、1.1で約3分の1。面が腕や胴とつながったままだと伸びるので必ず切り離し、下に見える腕の上側は袖でふさぐ。例は rhino。

補足（細い腕を太くする）：catalog の arm と body の両方に同じ "armInner" を書く。行は [腕先への距離, 倍率, 動かさない外側の線の高さ]。外側の線を残して体の内側へだけ太くなる。片方だけに書くと肩の継ぎ目に段ができる。例は boar・bull の女性。

補足（背中の毛と肩の金具）：背中の毛を "spring":"cape" にするとき、腕の裏まで巻き込むなら "capeBack" でマントとみなす奥行きを深くする（既定0.12）。肩の金具の先が高さ1.68を超えると頭の骨に付いて針のように伸びるので、"shoulderPlates" を付ける。例は wolf の女性。

### 顔の窓（v0.54.0以降）

防具の頭には顔を含めない。正面画像で目から顎までの輪郭を決め、`tools/cut-face-opening.py` の `cut()` で頭メッシュを切り抜いてから遠距離モデルを焼く。catalog.json の頭は `"hide":["hair"]` とし、`"face":{"x","y","z","scale"}` で素体の顔を窓に合わせる（bind 空間の m。目と顎の高さから求める）。頭のモデルに首元が付いている場合は `"neck":false`（輪郭の奥の裏当ても付く）。胴などに元のあごの切れ端が残るときは、その部位に `"trim":[半幅,y下,y上,z手前]` を付ける。仮面のように顔を覆う頭だけ `"hide":["hair","face"]` にする。

### 画像から顔を追加する（v0.55.0以降）

1. 正面・髪なし・無地背景の画像で、中心x、顎y、目y、輪郭の左右、虹彩の中心と半径を測り、画像と同じフォルダーの faces.json に全員分を書く（形式は `tools/face-image.py` の先頭）。
2. `python tools/face-image.py フォルダー` を実行する。`img/3d/wardrobe/faces/` の画像と `lib/jsm/dokadon/face-pictures.js` が書き換わる。faces.json には今までの顔も残しておく（測った値の控え：`docs/hunter-3d/faces/faces.json`。face-pictures.js は全員分を書き直すため）。
3. 名前と `sex` を block-hunter.js の `APPEARANCE.face` の末尾に加える。

## 回帰試験

起動したリポジトリのルートで実施。Playwright と Edge を使い、本来のセーブに触れない新規ブラウザーコンテキストを用いる。Studio は別データディレクトリで起動する。Studio がない場合は --studio を省略して静的ページだけでも確認可能。

```powershell
python tools/test-wardrobe.py --origin http://127.0.0.1:18762 --studio http://127.0.0.1:18761
python tools/test-wardrobe-room.py --origin http://127.0.0.1:18762
node --test tests/multiplayer-perf.test.mjs
python tools/rabbit-image-to-3d.py --self-test
```

画像と計測結果は rabbit-3d-trials/checks/ に出力される。4タブ試験は同一PC内の BroadcastChannel を利用する。試験結果と未確認点は WORK_STATUS.md に記載する。
