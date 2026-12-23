import {cleanFaceAdjust} from './face-adjust.js?v=face-edit-1';
import {HAIR_PARTS,cleanHairAdjust,WHOLE_HAIR,cleanWholeHair} from './hair-adjust.js?v=0.119.11';
import {EXTRA_HAIR_OPTIONS,EXTRA_HAIR_PARTS,EXTRA_HAIR_COLORS} from './hair-presets.js?v=0.122.0';
// Cosmetic selections are intentionally independent of equipment/progression saves.
export const APPEARANCE={
 face:[{name:'凛々しい',width:1,eye:.023,tilt:.008,jaw:1,sex:'retired'},{name:'優しい',width:.98,eye:.029,tilt:-.003,jaw:.91,sex:'retired'},{name:'クール',width:.94,eye:.019,tilt:.012,jaw:.86,sex:'retired'},{name:'精悍',width:1.07,eye:.021,tilt:.007,jaw:1.15,sex:'retired'},{name:'中性的',width:.94,eye:.032,tilt:0,jaw:.80,sex:'retired'},
  // The five above are no longer offered. From here on the faces come from pictures (face-pictures.js). New ones go at the end: saves and online play store the position.
  // The player sees numbers (1, 2, 3… for each sex); these names are only notes for us.
  {name:'涼しげ',width:1,eye:.021,tilt:.008,jaw:1,sex:'male'},{name:'歴戦',width:1,eye:.018,tilt:.005,jaw:1,sex:'male'},{name:'熱血',width:1,eye:.019,tilt:.008,jaw:1,sex:'male'},
  {name:'鋭い眼',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'素朴',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'豪傑',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'妖しげ',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'長老',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'赤い戦化粧',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'物静か',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'やんちゃ',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'穏やか',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'白い紋様',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'朗らか',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'気品',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'可憐',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'素直',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'妖艶',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'おっとり',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'冷静',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'白い戦化粧',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'元気',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'憂い',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'赤い戦化粧',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'優しげ',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'目の傷',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  // The girl drawn on the armor sheets (tools/face-sheet.py).
  {name:'つぶらな瞳',width:1,eye:.03,tilt:0,jaw:1,sex:'female'},
  {name:'すみれの瞳',width:1,eye:.03,tilt:0,jaw:1,sex:'female'},
  {name:'りりしい瞳',width:1,eye:.03,tilt:0,jaw:1,sex:'female'},
  {name:'精悍',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'爽やか',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'無精ひげ',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'若武者',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'誠実',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'清楚',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'愛嬌',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'涼やか',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'にこやか',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'華やか',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'意志の強い目',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'気だるげ',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'険しい目',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'氷色の瞳',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'渋いまなざし',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'青い丸目',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'琥珀の瞳',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'すみれ色の瞳',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'銀灰の瞳と微笑み',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'灰色の瞳と頬の傷',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'歴戦の傷跡',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'堂々とした髭面',width:1,eye:.02,tilt:0,jaw:1,sex:'male'},
  {name:'紫の瞳の微笑み',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'切れ長の黄緑の瞳',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'白い瞳と古傷',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'青い瞳と稲妻の痕',width:1,eye:.025,tilt:0,jaw:1,sex:'female'},
  {name:'緑の瞳と黒チョーカー',width:1,eye:.025,tilt:0,jaw:1,sex:'female'}],
 hair:[{name:'束感ショート'},{name:'流し前髪'},{name:'後ろ結び'},{name:'ロング'},{name:'短髪'},{name:'ボブ'},{name:'ツインテール'},{name:'三つ編み'},{name:'姫カット',sex:'female'},{name:'横流し三つ編み',sex:'female'},{name:'高めのお団子',sex:'female'},...EXTRA_HAIR_OPTIONS], // same order as STYLES in hair.js; new ones go at the end
 // 0 follows the preset. Entries 1–11 reuse the original style data; the remaining IDs are part-only.
 hairFront:[{name:'セットのまま'},{name:'束感前髪'},{name:'斜め流し'},{name:'長めの無造作'},{name:'センター分け'},{name:'短い束感'},{name:'丸いぱっつん'},{name:'両脇長め'},{name:'細い束の前髪'},{name:'姫カット',sex:'female'},{name:'幅広の斜め流し',sex:'female'},{name:'七三流し',sex:'female'},
  {name:'おでこ出し'},{name:'かき上げ'},{name:'片目隠し'},{name:'短めぱっつん'},{name:'波打つ前髪'},{name:'逆向きの斜め流し'},...EXTRA_HAIR_PARTS],
 hairBack:[{name:'セットのまま'},{name:'すっきりショート'},{name:'襟足長め'},{name:'ポニーテール'},{name:'ロング'},{name:'刈り上げ風'},{name:'丸いボブ'},{name:'高いツインテール'},{name:'後ろ三つ編み'},{name:'ストレートロング',sex:'female'},{name:'横流し三つ編み',sex:'female'},{name:'高めのお団子',sex:'female'},
  {name:'外はねミディアム'},{name:'低いひとつ結び'},{name:'低いツインテール'},{name:'ウェーブロング'},{name:'低めのお団子'},...EXTRA_HAIR_PARTS],
 hairColor:[{name:'黒',color:0x29252c},{name:'茶',color:0x65432f},{name:'銀',color:0xbfc8d4},{name:'金',color:0xd2ac64},{name:'赤',color:0x8c3d43},{name:'青',color:0x344b75},{name:'白',color:0xe5e0dc},{name:'栗色',color:0x9a6a45},{name:'桃',color:0xd9919f},{name:'緑',color:0x4f7a5c},{name:'紫',color:0x6d568c},...EXTRA_HAIR_COLORS],
 eyes:[{name:'茶',color:0x715039},{name:'青',color:0x4384b0},{name:'緑',color:0x548b68},{name:'金',color:0xb58b39},{name:'紫',color:0x8663a5},{name:'赤',color:0xa54b4c}],
 skin:[{name:'標準',color:0xe1b18a,faceColor:0xf6cba8},{name:'明るい',color:0xf1cbb1,faceColor:0xfbdcc5},
  {name:'小麦',color:0xb97d55,faceColor:0xcf9468},{name:'褐色',color:0x88593f,faceColor:0x9a6746},
  {name:'自然・赤み控えめ',color:0xccaa91,faceColor:0xdfb79d},{name:'陽に焼けた色',color:0xaf8465,faceColor:0xc09373}],
 // Only the look: the armor keeps protecting.
 helm:[{name:'見せる'},{name:'隠して髪を見せる'}]
};
export const NEW_HUNTER_SKIN=4;
export const APPEARANCE_KEY='kajutou3d_appearance_v1';
export const validHairRgb=n=>Number.isInteger(n)&&n>=0&&n<=0xffffff;
export const resolveHairColor=a=>validHairRgb(a?.hairColorRgb)?a.hairColorRgb:(APPEARANCE.hairColor[a?.hairColor]?.color??APPEARANCE.hairColor[0].color);
export const hairColorHex=a=>'#'+resolveHairColor(a).toString(16).padStart(6,'0');
export const parseHairColor=s=>/^#?[0-9a-f]{6}$/i.test(s)?Number.parseInt(s.replace('#',''),16):null;
export function recommendedHairColor(hair){
 const rgb=APPEARANCE.hair[hair]?.rgb;
 return rgb===undefined?-1:APPEARANCE.hairColor.findIndex(c=>c.color===rgb);
}
export function normalizeAppearance(value){
 const result={};for(const k of Object.keys(APPEARANCE)){const n=value?.[k];result[k]=Number.isInteger(n)&&n>=0&&n<APPEARANCE[k].length?n:0}
 // Looks saved before v0.66.0 have no body choice of their own: follow the chosen face.
 result.sex=['male','female'].includes(value?.sex)?value.sex:APPEARANCE.face[result.face].sex==='male'?'male':'female';
 for(const k of ['hair','hairFront','hairBack'])if(APPEARANCE[k][result[k]].sex&&APPEARANCE[k][result[k]].sex!==result.sex)result[k]=0;
 const faceAdjust=cleanFaceAdjust(value?.faceAdjust);if(faceAdjust)result.faceAdjust=faceAdjust;
 if(validHairRgb(value?.hairColorRgb))result.hairColorRgb=value.hairColorRgb;
 for(const {key} of WHOLE_HAIR){const n=cleanWholeHair(key,value?.[key]);if(n!==undefined)result[key]=n;}
 for(const key of HAIR_PARTS){const tweak=cleanHairAdjust(value?.[key]);if(tweak)result[key]=tweak;}
 return result;
}
export function readAppearance(){try{return normalizeAppearance(JSON.parse(localStorage.getItem(APPEARANCE_KEY)))}catch{return normalizeAppearance()}}
export function saveAppearance(value){const a=normalizeAppearance(value);localStorage.setItem(APPEARANCE_KEY,JSON.stringify(a));return a}
