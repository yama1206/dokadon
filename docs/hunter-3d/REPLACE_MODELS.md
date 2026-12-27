# モデルと絵の差し替え方

ステージ5〜12の大型獣・小型獣は、絵なしで形から作った仮の3D。あとから絵をもとに作り直した物へ、**ファイルの入れ替えだけで**替えられる。

## モンスター
| | 場所 | 中身 |
|---|---|---|
| 大型獣 | `img/3d/bosses/<ID>/` | `boss.json`（骨・当たり判定・動き）と `<ID>.glb`（見た目） |
| 小型獣 | `img/3d/mobs/<ID>/` | `mob.json` と `<ID>.glb` |

- **見た目だけ替える**：`.glb` を入れ替える。骨の名前と位置は `boss.json` の `parts` と同じにする。大きさの単位は m、足の裏が y=0、顔は +Z。
- **骨の位置も変わる**：`boss.json` の `parts` も新しい物にする。骨の名前（body・neck・head・jaw・tail1…・armL/R・handL/R・thighL/R・footL/R など）が前と同じなら、`python tools/bosses/make.py --clips <ID>` で今の動きを付け直せる。
- 骨の名前を変えた時は、`tools/bosses/motions.py` の動きもその名前に合わせる。
- **絵から作る**（狩場5〜10の獣と、v0.157.0 の新しい12体はこの方法）：前・横（右向き）・後ろの絵から形を生成し、`作業フォルダー/<ID>/` に `raw.glb`・`front.png`・`side.png`・`back.png` を置いて `python tools/bosses/from_art.py 作業フォルダー <ID>`。大きさ・面数・骨の位置は `tools/bosses/art_rigs.json` に1体1行で書く。腕や脚が体とくっついて伸びる時は `zones` と `apart`、生成が崩れた部分を仮の形で補う時は `cut` と `code`、余分な脚は `drop`、翼の色むらやちらつきは `wide` と `puff`、短く描かれた尾は `stretch`。翼の膜が穴だらけの時は `solid`（`puff` より確実。scikit-image が要る）、片側だけ崩れた時は `mirror`、牙や水晶と体の色が混ざる時は `tusk`、絵で翼を高く上げている時は `lower`。正面や背面の絵で体の前に重なる牙や角は、先に絵から消しておく。あごの下など、どの絵にも写らない所は `tint`、えり飾りなどに隠れた所は `fold`。絵の背景を抜いた時に体の白い所まで抜けていないかも見る。 絵にない持ち物や炎は `tools/bosses/art_extras.py` に、ID と同じ名前の関数で足す。
- `make.py <ID>` は見た目も仮の物で上書きする。`art_rigs.json` に載っている物は飛ばす（動きだけの `--clips` は使える）。`stage*.py` の `BOSSES` からは外さない（骨の付き方の元に使う）。
- 小型獣を入れ替えたら、`mob-rigs.js` の中の `?v=` と、`mobs.js` が `mob-rigs.js` を読む `?v=` を新しい版にする。

## 防具
`data/world.json` の `standIn` は「まだ3Dが無い組 → 代わりに使う組」。新しい組を `img/3d/wardrobe/` に足して `catalog.json` に載せれば、自動で本物に替わる。9〜12の装備は `gear` の `look` を新しい組の名前にする。

## 武器
`img/3d/weapons/<組>_<種類>.glb`（種類は `sword gs tachi hammer lance bow`。双剣は片手剣の刃を使う）。`lib/jsm/kajutou/weapon-models.js` の `BEAST` に `大型獣のID:'組'` を足すと専用の形になる。それまでは `STAND_IN` の組が代わり。

## 地面・遠景
`img/3d/stages/<key>/` の `grass dirt cliff stone far`（.webp）を同じ名前で入れ替える。

## 替えた後
`python tools/check-world.py` で動きや骨の足りない所を見つけ、`enemy-gallery.html` と実際の狩りで確かめる。ブラウザーに古いファイルが残るので、版（`?v=`）も上げる。
