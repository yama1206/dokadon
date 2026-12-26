# 狩人の動きの出どころ

| 動き（`img/3d/hunter/motions/`） | 出どころ | 条件 |
| --- | --- | --- |
| walk・jog・run・sprint | [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu/)（本物の人の動きを測ったデータ）の 35_01・16_35・16_46。BVH は [cmu-mocap](https://github.com/una-dinosauria/cmu-mocap)（Bruce Hahne の変換） | 写し・手直し・配布・商用とも自由。データそのものを売るのは不可 |
| それ以外（攻撃・回避・抜刀・納刀・防御・立ち止まり・戦闘不能） | りょうさんのPCの Mixamo の FBX | ゲームに入れて使うのは自由。素材として配り直すのは不可 |

CMU のデータの謝辞：The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

## 作り直す・差し替える
- `python tools/gait-from-mocap.py BVHのフォルダー`。元にする番号、歩幅の倍率、前傾は `GAITS` で変える。書き出したら `hunter-motions.js` の `.glb?v=` も上げる（上げないと古い動きが残る）。
- 1周期の中で、左足が着くのは 1/4、右足は 3/4 の所にそろえてある。位相は進んだ距離から決まり（`hunt3d.html` の `hLoco`、歩幅は `gaitStride`）、足音（`listen.js`）も同じ位相で鳴る。
- 速さごとの混ぜ方は `hunter-motions.js` の `GAITS`。武器を抜いている時は、足だけこの動きにして、上半身は武器の構えのまま。

## ほかに調べた無料の素材（2026-12-27）
- [Universal Animation Library 1・2](https://quaternius.itch.io/universal-animation-library)（CC0。剣・盾・回避・採取など約90個。手で作った動き）：公開リポジトリに置ける。攻撃や回避を替える時の候補。
- [100STYLE](https://zenodo.org/record/8127870)（CC BY 4.0。測った歩きと走り。作者名の表示が要る）：公開リポジトリに置けるが、普通の走りは遅めの小走り（毎秒約1.5m）だった。
