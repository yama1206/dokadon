# dokadon

太鼓のリズムで部隊に命令する、横スクロールの協力ゲームです（最大5人）。
`index.html` の1ファイルで動きます。公開URL：https://yama1206.github.io/dokadon/

## 操作

| | ドン | カッ | ポーズ |
|---|---|---|---|
| コントローラー（PS配置） | × | ○ | OPTIONS |
| キーボード | Z（J） | X（K） | Esc |
| マウス | 左クリック | 右クリック | 左上のⅡ |
| スマホ | 下の赤いボタン（画面の左半分） | 下の青いボタン（画面の右半分） | 左上のⅡ |

メニューは「×・Z・Enter・クリック＝決定」「○・X＝戻る」、十字キー・矢印キーで移動します。

## 命令

| 命令 | リズム | 動き |
|---|---|---|
| 攻撃 | ドン・ドン・ドン・ドン | 敵に近づいて2回攻撃 |
| 前進 | ドン・カッ・ドン・カッ | 前に進む |
| 回避 | カッ・カッ・カッ・カッ | 次の4拍は無敵 |
| 溜め | ドン・ドン・カッ・カッ | 次の攻撃が2倍 |

## 絵の差し替え

次の場所に画像（PNG）を置くと、プログラムで描いた絵の代わりに表示されます。置かなければ今の絵のままです。

| 置き場所 | 中身 | 目安 |
|---|---|---|
| `img/bg/title.png` | タイトル画面の背景 | 横長（例 1920×1080） |
| `img/bg/base.png` | 拠点の背景 | 横長 |
| `img/bg/stage1.png` 〜 `stage8.png` | 各ステージの背景（横につなげて表示） | 横長。左右の端がつながる絵だときれい。**地面の高さは下から約18%**（キャラはそこに立ちます） |
| `img/enemy/<名前>.png` | 敵の絵 | 左向き・足元が画像の下端・背景は透明 |
| `img/icon/<武器種または防具部位>.png` | 装備メニューのアイコン | 正方形の透過PNG（表示は48×48） |
| `img/unit/hero.png` `shield.png` `spear.png` `archer.png` | ヒーロー・盾兵・槍兵・弓兵 | 右向き・足元が画像の下端・背景は透明 |

ステージ番号：1 風渡る草原／2 緑風の森林／3 腐毒の沼地／4 蒼流の水辺／5 晶石の大洞窟／6 灼熱の火山／7 氷雪地帯／8 忘却の地下墓地

敵の名前（ファイル名）：
`goblin` `goblin_archer` `slime` `wild_boar` `meadow_bull`（ボス）／
`forest_wolf` `beetle` `mushroom` `wolf`（ボス）／
`poison_frog` `leech` `carnivore_plant` `hydra`（ボス）／
`water_lizard` `piranha` `jellyfish` `water_spirit` `aquarios`（ボス）／
`cave_bat` `crystal_slime` `rock_shell` `cave_spider` `grados`（ボス）／
`magma_beetle` `molten_beast` `fire_wyvern` `volcano_dragon`（ボス）／
`snow_fox` `ice_seal` `snow_owl` `ice_ape`（ボス）／
`skeleton` `hobgoblin` `sniper` `yomi_samurai`（ボス）

## 太鼓の音の差し替え

`sound/don.wav`（または `.mp3` `.ogg`）と `sound/ka.wav` を置くと、その音が鳴ります。
置かなければ、プログラムで作った和太鼓の音（ドン＝皮の真ん中、カッ＝縁）が鳴ります。
音の頭（叩いた瞬間）がファイルの先頭に来るように、無音部分を切っておくとズレません。

## マルチプレイ

- 「部屋を作る」で部屋コードが出ます。ほかの人は「部屋コードで入る」か「部屋一覧から入る」。
- 通信は PeerJS（ホストが敵を動かす）。部屋一覧は Firebase（モンダンと同じプロジェクトの `dokadon_rooms`）。
- ステージ解放と鍛冶屋の範囲は、部屋でいちばん進んでいる人に合わせます。
- 素材は参加者全員が、一人のときと同じ量を受け取ります。
