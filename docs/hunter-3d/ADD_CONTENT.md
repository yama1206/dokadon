# ステージ・モンスターの足し方（AI向けの手順書）

数字と並びは表に集めてある。**足したら必ず `python tools/check-world.py`**（足りないファイルや書きまちがいを場所つきで出す）。絵や3Dの差し替えは [REPLACE_MODELS.md](REPLACE_MODELS.md)。

| 何を | どこに |
|---|---|
| ステージの並び・ボス・雑魚・素材・装備 | `data/world.json` |
| ボスの技のひな形 | `data/move-kits.json` |
| ステージ5から先の地図・見た目・仕掛けの場所 | `wild-stages.js` |
| 仕掛けの中身 | `field-hazards.js` |
| 3Dモデルと動き | `img/3d/bosses/<ID>/`、`img/3d/mobs/<ID>/`（作るのは `tools/bosses/`） |
| 地面と遠景の絵 | `img/3d/stages/<key>/` の `grass dirt cliff stone far`（.webp） |

ステージ1〜4の大型獣・小型獣の強さは、以前からの場所（`boss-names.js`・`mobs.js` など）にある。

## 順番を変える
`data/world.json` の `stages` を並べ替えるだけ。狩場の番号・解放の順・依頼の一覧は並びから決まる。強さ（hp・damage・atk）と報酬は動かないので、必要ならいっしょに直す。

## 大型獣を足す
1. `stages` の `bosses` に ID を足す。
2. `bosses` に1行。`body` は体の型（quad など、似たボスの行を写す）、`moves` は `[ひな形, 表示名, 属性の色]`。ひな形は `move-kits.json` の名前だけ使える。専用の技が要る時は、ひな形を足すか `boss-moves.js` に書く。
3. `drops` に素材を3つ以上（よく出る・ふつう・めったに出ない、の順）。新しい素材は `materials` にも書く。
4. `gear` に1行書くと、武器と防具5部位がまとめてできる。`look` は防具の3Dの組。専用の3Dが無い間は、ある組の名前か `standIn` にある名前を書く。
5. `tools/bosses/stage*.py` に、体を作る関数（関数名＝ID）を書いて、ファイルの最後の `BOSSES` に足す。体の部品は `shapes.py`（beast・bird・spider・human・scorpion など）、動きは `motions.of(ID)`。技の時間は `move-kits.json` から自動で合う。`python tools/bosses/make.py <ID>` で書き出す。

## 小型獣を足す
1. `stages` の `mobs` に ID、`mobs` に1行。`ai` は melee（近づいて打つ）・dash（突進）・archer（弾）・hop（とびはね）・spore（まき散らす）。`packSize` は `[最少, 最多]` で、**最多は3まで**（りょうさんの指定）。`reward` の素材は `materials` か、もんだんの素材。
2. 体は `mobm(ID, 名前, 形, 長さm, 軸)` で作り、`motions.quad_mob` などで動きを付ける。

## 中型獣にする
`data/world.json` の `medium` に ID を足すだけで、討伐所・獣生態録の分け方、体力（大型の枠なら0.6倍）、依頼の数（小型の枠なら3体）が変わる。小型の枠の物は `hp` を多め、`packSize` を `[1, 1]`、`heavy` を true にする。小さい体は `size` で大きくする（1.5なら1.5倍）。
- 小型の枠（`mobs`）の中型獣は、同じ狩場の大型獣の狩りの途中にも自動で現れる。
- 大型の枠（`bosses`）の物も途中に出すには、`guests` に1行と、`mob-guests.js` の `STRIKE` に近くの攻撃を1つ足す。

## 上位（強い個体）
大型の枠（`bosses`）に足した獣は、上位の依頼も自動でできる。強さとごほうびは `data/high-rank.json`：`base` は全員分（`hp`・`damage` は [倍率, 足す数]）、`each` に `"wolf":{"hp":[1.8,2000]}` と書くとその獣だけ変わり、`except` に入れると出ない。開放条件は `high-rank.js` の `highRankOpen`（全体）と `highQuestOpen`（依頼ごと）。

## ステージを足す
1. 景色は `field-wild.js` が共通で作る。`stages` に `{"key", "name", "scene":"field-wild.js", "bosses", "mobs", "mobMoney", "mix"}` を足す。
2. `wild-stages.js` の `WILD_MAPS` に地図、`WILD_LOOKS` に見た目を、同じ key で足す。似たステージを写して直すのが早い。
3. 絵5枚を `img/3d/stages/<key>/` に置く（`tools/stage-art.py`）。
4. 仕掛けは地図の `hazards`。使える種類：`sink mirage fall crumble trap wall wind gust bolt miasma fog`。`at` は地図のます目、`areas` はエリア番号、`every` は次までの秒。置く場所は、岩や壁に重ならない所にする。

## 仕掛けの種類を足す
`field-hazards.js` の `KINDS` に `名前(h) { 準備; return dt => { 毎コマの動き }; }` を1つ足す。前ぶれ（円や揺れ）を必ず先に見せる。共闘では各自の画面で自分の狩人にだけ効く。

## 仕上げ
- `python tools/check-world.py` → 狩り（`hunt3d.html?enemy=<ID>`、`?quest=mix_<狩場番号>`、`?quest=min_<ID>`）→ 敵ギャラリー → 共闘。
- 変えたファイルは、読みこむ側の `?v=` も新しい版にそろえる。
