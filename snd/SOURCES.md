# 音の出どころ

## BGM

すべて [PeriTune](https://peritune.com/) の曲。[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)（作者の名前を出せば、公開・再配布・加工ができる）。
変えた所：くり返し用のファイルを `tools/build-music.py` で、音の大きさをそろえ、前後を 0.1 秒ずつ重ね、mp3（32kHz・96kbps）にした。
2026年3月からの新しい曲は決まりが変わったので、足す時は[お知らせ](https://peritune.com/blog/2026/03/01/terms-update/)と曲のページを確かめる。ゲームの中の表示（「音楽：PeriTune」）は消さない。

| 使う所 | 曲 | ファイル |
| --- | --- | --- |
| タイトル・狩りの支度 | [Sakuya](https://peritune.com/blog/2015/11/21/sakuya/) | bgm/sakuya.mp3 |
| 猟火の里 | [Otogi4](https://peritune.com/blog/2020/04/01/otogi4/) | bgm/otogi4.mp3 |
| 狩場1 草原 | [Spirit_Steeds](https://peritune.com/blog/2025/11/02/spirit_steeds/) | bgm/spirit_steeds.mp3 |
| 狩場2 森林 | [Endless_Woods](https://peritune.com/blog/2021/06/16/endless_woods/) | bgm/endless_woods.mp3 |
| 狩場3 沼地 | [Misty_Hollow](https://peritune.com/blog/2024/10/23/misty_hollow/) | bgm/misty_hollow.mp3 |
| 狩場4 水辺 | [Limpid_Water](https://peritune.com/blog/2022/04/12/limpid_water/) | bgm/limpid_water.mp3 |
| 狩場5 大洞窟 | [Black_Crystal](https://peritune.com/blog/2023/11/23/black_crystal/) | bgm/black_crystal.mp3 |
| 狩場6 火山 | [OverWorld_Folk](https://peritune.com/blog/2021/02/22/overworld_folk/) | bgm/overworld_folk.mp3 |
| 狩場7 氷雪地帯 | [Morning_Snowfields](https://peritune.com/blog/2026/01/02/morning_snowfields/) | bgm/morning_snowfields.mp3 |
| 狩場8 地下墓地 | [Foreboding](https://peritune.com/blog/2022/11/15/foreboding/) | bgm/foreboding.mp3 |
| 狩場9 砂漠 | [Desert6](https://peritune.com/blog/2021/12/14/desert6/) | bgm/desert6.mp3 |
| 狩場10 遺跡 | [Legacy_Ruins](https://peritune.com/blog/2019/06/18/legacy_ruins/) | bgm/legacy_ruins.mp3 |
| 狩場11 嵐の孤島 | [Ancient_Gust](https://peritune.com/blog/2026/02/06/ancient_gust/) | bgm/ancient_gust.mp3 |
| 狩場12 瘴気の谷 | [Depthborn](https://peritune.com/blog/2025/12/17/depthborn/) | bgm/depthborn.mp3 |
| 大型獣との戦い（狩場1・5） | [Kengeki](https://peritune.com/blog/2021/08/17/kengeki/) | bgm/kengeki.mp3 |
| 大型獣との戦い（狩場2・10） | [Ametsuchi](https://peritune.com/blog/2018/10/01/ametsuchi/) | bgm/ametsuchi.mp3 |
| 大型獣との戦い（狩場3） | [Amenoshita2](https://peritune.com/blog/2016/10/13/amenoshita2/) | bgm/amenoshita2.mp3 |
| 大型獣との戦い（狩場4・7） | [Amenoshita3](https://peritune.com/blog/2020/08/13/amenoshita3/) | bgm/amenoshita3.mp3 |
| 大型獣との戦い（狩場6・11） | [EpicBattle_J](https://peritune.com/blog/2021/09/16/epicbattle_j/) | bgm/epicbattle_j.mp3 |
| 大型獣との戦い（狩場8） | [Thunderclap](https://peritune.com/blog/2021/06/30/thunderclap/) | bgm/thunderclap.mp3 |
| 大型獣との戦い（狩場9） | [Raid_Ethnic](https://peritune.com/blog/2019/06/12/raid_ethnic/) | bgm/raid_ethnic.mp3 |
| 大型獣との戦い（狩場12） | [EpicBattle_Deity](https://peritune.com/blog/2022/05/09/epicbattle_deity/) | bgm/epicbattle_deity.mp3 |

どの場面でどの曲を流すかは `listen.js` の `STAGE_SONGS`、くり返す長さは `sound.js` の `SONGS`。

## 効果音

すべて CC0（著作権の表記なしで自由に使える）の素材を、`tools/build-sounds.py` で重ねて作った。太鼓・風切り・鈴・蜂の羽音・蛙と鳥の声・風は計算で作っている。配布ページの表示は 2026-12-24 に確認した。

| 素材 | 作者 | 使った所 |
| --- | --- | --- |
| [50 RPG sound effects](https://opengameart.org/content/50-rpg-sound-effects) | Kenney | 足音・布・刃物 |
| [80 CC0 RPG SFX](https://opengameart.org/content/80-cc0-rpg-sfx)・[100 CC0 SFX](https://opengameart.org/content/100-cc0-sfx)・[#2](https://opengameart.org/content/100-cc0-sfx-2)・[metal and wood](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) | rubberduck | 打撃・木・金物・石・銅鑼・雷 |
| [80 CC0 creature SFX](https://opengameart.org/content/80-cc0-creature-sfx)・[#2](https://opengameart.org/content/80-cc0-creture-sfx-2) | rubberduck | 獣の声・古狼の遠吠え |
| [40 CC0 water / splash / slime SFX](https://opengameart.org/content/40-cc0-water-splash-slime-sfx) | rubberduck | スライム |
| [51 UI sound effects](https://opengameart.org/content/51-ui-sound-effects-buttons-switches-and-clicks) | Kenney | 画面の音 |
| [20 Sword Sound Effects](https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes) | StarNinjas | 刃のぶつかる音 |
| [Battle Sound Effects](https://opengameart.org/content/battle-sound-effects) | artisticdude | 風切り・弓（CC0 を選んで使用） |
| [Boar](https://opengameart.org/content/boar-0) | fvcalderan | 猪 |
| [Squeaky Rat](https://opengameart.org/content/squeaky-rat) | qubodup | ねずみ |
| [CC0 Deep Monster Roar](https://opengameart.org/content/cc0-deep-monster-roar)・[Gorilla Sounds](https://opengameart.org/content/gorilla-sounds) | trazzz123・AntumDeluge | 暴角獣 |
| [Fireplace Sound Loop](https://opengameart.org/content/fireplace-sound-loop) | PagDev | 篝火 |
| [Forest Ambience](https://opengameart.org/content/forest-ambience) | TinyWorlds | 森の環境音 |
