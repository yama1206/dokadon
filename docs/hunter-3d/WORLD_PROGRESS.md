# ステージ5〜12とモンスター追加の進み具合

りょうさんの指示：絵なしで一気に最後まで。使用量の上限で止まったら、リセット後に続ける。イラストから3Dにする案は取りやめ（「やっぱいいや」）。ただし、あとから差し替えられる作りは残す。

- [x] 地面と遠景の絵（8ステージ分）
- [x] 表 `data/world.json`・技のひな形 `data/move-kits.json`・地図と見た目 `wild-stages.js`・景色 `field-wild.js`
- [x] 景色を狩りの画面で確かめる（5〜12とも表示できた。そのあと嵐の草と雲の色、火山・遺跡の柱の色を直したので、もう一度見る）
- [x] ステージ5の実際の狩り → 公開
- [x] ボスのモデル：ステージ6〜8の9体（`tools/bosses/stage6_8.py`。ギャラリー5姿勢で確認。溶岩のひびを細くした3体 volcano_dragon・felgnas・crimson_serpent は見直しがまだ）
- [x] ボスのモデル：ステージ9〜12の8体（ギャラリーで確認）
- [x] 雑魚のモデル32種（ギャラリーで確認。八本脚の右側の脚が抜ける不具合も直した）
- [x] 防具の3Dが無いボス（ice_ape eternal_beast yomi_samurai abyss_spider bone_dragon の見込み）の扱いを確かめる
- [x] 仕掛け（`field-hazards.js`）：流砂・蜃気楼・落石・崩れる床・隠し罠・石壁・強風・落雷・突風・瘴気・毒霧
- [x] 点検の道具 `tools/check-world.py`、手順書 `ADD_CONTENT.md`・`REPLACE_MODELS.md`
- [x] 全部の依頼と共闘の試験、WORK_STATUS、公開

## 結果（v0.130.0 で公開）
- 防具の3Dが無い組は `data/world.json` の `standIn` の組で代わりをする。
- 仕掛けは共闘でも各自の画面ごとに起きる。
- 続きを足す時は [ADD_CONTENT.md](ADD_CONTENT.md)、3Dの差し替えは [REPLACE_MODELS.md](REPLACE_MODELS.md)。

## まだ足していないもの（もんだんにある追加の大型獣）
1 kama_mantis armadillo gale_bird rock_lizard ／ 2 flower_dragon hermit_crab salamander ／ 3 mud_whale queen_bee bog_leech hydra venomKing mireGiant ／ 4 twin_shark mola_fish deep_octopus giantWorm ／ 5 giant_bat quake_dragon crystal_scorpion ／ 6 scarab fire_phoenix fire_griffon ／ 7 ice_deer ice_bear ice_unicorn frost_cat ／ 8 headless_knight ghost_moth grave_rat black_wolf
