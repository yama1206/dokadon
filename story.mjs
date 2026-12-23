// 第一章の物語データ。既存の討伐記録から導出し、新規セーブキーを作らない。
export const CHAPTER_ONE={
  "title": "第一章　異変の始まり",
  "steps": [
    {
      "id": "mix_1",
      "kind": "mob",
      "title": "第一節　狩人の初仕事",
      "speaker": "玄斎",
      "dialogue": "近頃、草原の獣どもが妙に荒れておる。街道を通れず困っている者も多い。まずは小型獣を討伐して、道の安全を確かめてきてくれ。",
      "after": "街道に人の往来が戻り始めた。だが、大きな獣の足跡が見つかった。",
      "goal": "草原の小型獣を10体討伐"
    },
    {
      "id": "boar",
      "kind": "boss",
      "title": "第二節　荒ぶる猪",
      "speaker": "小春",
      "dialogue": "街道近くで大きな猪が荷車を襲ったそうです。狩人さん、気をつけてくださいね。帰ったら鉄心さんにも素材を見せてみましょう。",
      "after": "大猪の討伐に成功。鉄心の鍛冶処で、獣の素材を武具に生かせる。",
      "goal": "大猪を狩猟"
    },
    {
      "id": "rhino",
      "kind": "boss",
      "title": "第三節　乱れた縄張り",
      "speaker": "紫苑",
      "dialogue": "鎧犀が普段の縄張りを離れているようです。なぜ草原の獣が揃って移動しているのでしょう。まずは里への道を守りましょう。",
      "after": "紫苑は獣たちが何かから逃げていた可能性に気づく。",
      "goal": "鎧犀を狩猟"
    },
    {
      "id": "meadow_bull",
      "kind": "boss",
      "urgent": true,
      "title": "第四節　草原を揺るがす暴角",
      "speaker": "玄斎",
      "dialogue": "暴角牛が里へ向かっているとの知らせだ。人々を守るため、今こそ討伐せねばならん。無理はするな。必ず生きて帰れ。",
      "after": "草原の脅威は去った。だが、森林でも獣が荒れているという知らせが届く。",
      "goal": "暴角牛を狩猟"
    }
  ],
  "ending": {
    "speaker": "紫苑",
    "dialogue": "獣たちは、何かを恐れていたのかもしれません。森でも同じ異変が起きているそうです。次は緑風の森林を調べましょう。",
    "next": "第二章　森が告げる警鐘"
  }
};
export function storyProgress(cleared={}) {
 const marks=cleared||{};
 const steps=CHAPTER_ONE.steps;
 const index=steps.findIndex(step=>!(marks[step.id]>0));
 return {index:index<0?steps.length:index,complete:index<0,current:index<0?null:steps[index],done:steps.filter(step=>marks[step.id]>0).length};
}
