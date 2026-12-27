# 狩人の動きの出どころ

どれも公開リポジトリに置ける無料の素材。前に使っていた Mixamo の動きは v0.156.0 で全部外した（素材として配り直せないため、戻さない）。

| 出どころ | 使っている動き（`img/3d/hunter/motions/`） | 条件 |
| --- | --- | --- |
| [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu/)（本物の人の動きを測ったデータ）。BVH は [cmu-mocap](https://github.com/una-dinosauria/cmu-mocap)（Bruce Hahne の変換） | 歩きと走り、走って止まる、大剣・槌の多く、弓、背中からの抜刀・納刀、走りながらの前転、鬼人化、飲む | 写し・手直し・配布・商用とも自由。データそのものを売るのは不可 |
| [NVIDIA Kimodo](https://github.com/nv-tlabs/kimodo)（[Kimodo-SOMA-RP-v1.2](https://huggingface.co/nvidia/Kimodo-SOMA-RP-v1.2)。約700時間の本物の人の動きから学び、決めた形の間をつなぐ動きを作る AI の道具） | 太刀の技と構えの8つ（`tachi-*`）、大剣を前に構えた立ち姿と歩き（`great-ready`・`great-walk`） | [NVIDIA Open Model License](https://www.nvidia.com/en-us/agreements/enterprise-software/nvidia-open-model-license/)：商用も可。作った物に NVIDIA は権利を主張しない。道具そのものはリポジトリに入れていない |
| [Universal Animation Library 1](https://quaternius.itch.io/universal-animation-library)・[2](https://quaternius.itch.io/universal-animation-library-2)（Quaternius。手で作った動き） | 片手剣、双剣、槍、盾、その場の前転、すべり込み、ひるみ、吹き飛び、気絶、手当て、戦闘不能 | CC0（自由） |

動きごとの元の番号と切り出した時間は、`tools/motions-from-free.py` の `CLIPS` と `tools/gait-from-mocap.py` の `GAITS`。

CMU のデータの謝辞：The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

## 作り直す・差し替える
- 歩きと走り：`python tools/gait-from-mocap.py BVHのフォルダー`。
- それ以外：`python tools/motions-from-free.py 素材のフォルダー [出力先] [名前 ...]`。置くファイルの名前は道具の先頭に書いてある。
- 太刀と、大剣の構え・歩き：刀の通り道と足の位置は `tools/tachi-from-kimodo.py` に数字で書いてある。それを Kimodo に渡して案を作り、選んだ物を `tools/motions-tachi.npz` に入れる（使い方は道具の先頭）。狩人の骨への書き出しは上の `motions-from-free.py`。
- 書き出したら `hunter-motions.js` の `.glb?v=` も上げる（上げないと古い動きが残る）。
- どの技がどの動きを使うかは `hunter-moves.js` の `motion`。抜刀・構え・防御は `hunter-motions.js` の `profiles`。武器目録と防具目録に出す動きは `wardrobe-motion.js` の `weaponActions` と `actions`。

## しくみ
- 動きのファイルの `extras.hits` は、武器が正面を通る時刻。ゲームはこの時刻を、技の当たる時間の真ん中に合わせる（`attackTime`）。動きを替えても、当たる時間・威力・次の技へつながる時間は変わらない。
- `hunter-moves.js` の `lead` は、技の速さを前の版と同じに保つための値。動きを替えても変えない。
- **大剣だけは刃の通り道で当たりを決める**。大剣の動きを替えたら、背の高い獣（剛猿）と低い獣（古狼）で、距離ごとに当たる回数を前と比べる。
- 腕や足が1コマで大きく回る所（隣のコマとの差が60度より大きい所）を残さない。ひじ・ひざがほぼ伸びている時や、左手が柄に届かない時に起きやすい（`bake` の中でならしている）。
- ひざの軸はひじと逆（`bake` の `np.cross(upper, lower)`）。v0.156.0〜0.161.0 は逆で、ももとすねが前後裏返しに付いていた。書き出したら、ひざ当てが前を向くことを見る。
- `extras.cycle` のある動き（`great-walk`）は、足と同じ位相でくり返す。構えて歩く時だけの上半身は `profiles` の `walk`。
- `extras.grip` は武器の持ち方。`fist`＝こぶしの向き、`front`・`up`＝槍を正面・少し上へ向け続ける。
- 歩きの1周期の中で、左足が着くのは 1/4、右足は 3/4 の所にそろえてある。位相は進んだ距離から決まり（`hunt3d.html` の `hLoco`、歩幅は `gaitStride`）、足音（`listen.js`）も同じ位相で鳴る。
- 速さごとの混ぜ方は `hunter-motions.js` の `GAITS`。武器を抜いている時は、足だけこの動きにして、上半身は武器の構えのまま。

## まだ手で作った動きのままの物
合う素材が見つからなかった：武器をしまって立つ姿、咆哮で耳をふさぐ、麻痺、眠る、槍のステップ、後ろ歩き、しゃがみ、ジャンプ。

## ほかに調べた無料の素材（2026-12-27）
- samurai・katana・kendo・iaido などの名前で配られている刀の動き：Mixamo から作り直した物、商用か配り直しができない物、出どころの分からない物ばかりで、使える物がなかった。
- [100STYLE](https://zenodo.org/record/8127870)（CC BY 4.0。測った歩きと走り。作者名の表示が要る）：公開リポジトリに置けるが、普通の走りは遅めの小走り（毎秒約1.5m）だった。
