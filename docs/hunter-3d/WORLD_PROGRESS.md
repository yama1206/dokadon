# ステージ5〜12とモンスター追加の進み具合

りょうさんの指示：絵なしで一気に最後まで。使用量の上限で止まったら、リセット後に続ける。イラストから3Dにする案は取りやめ（「やっぱいいや」）。ただし、あとから差し替えられる作りは残す。

- [x] 地面と遠景の絵（8ステージ分）
- [x] 表 `data/world.json`・技のひな形 `data/move-kits.json`・地図と見た目 `wild-stages.js`・景色 `field-wild.js`
- [x] 景色を狩りの画面で確かめる（5〜12とも表示できた。そのあと嵐の草と雲の色、火山・遺跡の柱の色を直したので、もう一度見る）
- [ ] ステージ5の実際の狩り → 公開
- [x] ボスのモデル：ステージ6〜8の9体（`tools/bosses/stage6_8.py`。ギャラリー5姿勢で確認。溶岩のひびを細くした3体 volcano_dragon・felgnas・crimson_serpent は見直しがまだ）
- [ ] ボスのモデル：ステージ9〜12の8体（鳥は `shapes.bird`、魚とエイは `motions.floating`、蠍は spider の burrow を使う予定。どれも未試験）
- [ ] 雑魚のモデル32種（ステージ6〜12。`motions.quad_mob` などを使う予定。未試験）
- [ ] 防具の3Dが無いボス（ice_ape eternal_beast yomi_samurai abyss_spider bone_dragon の見込み）の扱いを確かめる
- [ ] 仕掛け（`field-hazards.js`）：流砂・蜃気楼・落石・崩れる床・隠し罠・石壁・強風・落雷・突風・瘴気・毒霧
- [ ] 点検の道具 `tools/check-world.py`、手順書 `ADD_CONTENT.md`・`REPLACE_MODELS.md`
- [ ] 全部の依頼と共闘の試験、WORK_STATUS、公開

## 続ける時の注意
- まだ main に入れない。雑魚のモデルが無いステージは狩りが成り立たず、`mob.json` が 404 になる。版の表示も 0.129.0 のまま（次は 0.130.0。`ver.py` の正規表現も直す）。
- 実際の狩り・鍛冶処・村・共闘は、表へつなぎこんでから未試験。
