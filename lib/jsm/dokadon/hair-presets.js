// Original game cuts based on familiar silhouettes. Append, never reorder (appearance IDs are saved).
const mirror=(xs)=>[-1,1].flatMap(s=>xs.map(([a,b,y,w,o])=>[s*a,s*b,y,w,o]));
const row=(ear,nape,extra={})=>({from:88,to:272,n:16,tip:[ear,nape],width:.038,...extra});
const side=(y,w=.026,o={})=>mirror([[68,72,y,w,o],[81,81,y-.007,w,o]]);
const loose=(angles,y,w=.031,o={})=>angles.map((a,i)=>[a,a+(i%2?7:-6),y+(i%3)*.008,w,o]);
const longSway={range:[1.70,1.40],physics:{limit:.27,strength:.61,followChest:true}};
const crown=(angles,spread,up,width,sweep=0)=>angles.map((a,i)=>[a,spread*(.78+(i%3)*.13),up+(i%4)*.015,width,sweep]);
// These complete cuts use their own crown and guide curves in hair-portraits.js.
const drape={range:[1.705,1.44],physics:{limit:.22,strength:.58,followChest:true}};
export const PORTRAIT_CUTS=[
 {id:'skyBob',name:'空色の片目ボブ',tone:'水空色',rgb:0x93c4ed,face:49},
 {id:'plait',name:'顔周りの長い一つ編み',tone:'珊瑚朱',rgb:0xd77868,face:50,ears:true,sway:drape},
 {id:'sweep',name:'斜め流しの栗色ミディアム',tone:'紅栗',rgb:0x96564f,face:51,sway:drape},
 {id:'halfUp',name:'リボンのハーフアップ',tone:'真珠銀',rgb:0xeee7ec,face:52,ears:true,sway:drape},
 {id:'raven',name:'長い斜め前髪の黒ボブ',tone:'濡羽色',rgb:0x303038,face:53,ears:true},
 {id:'petal',name:'花飾りの外はねボブ',tone:'桜桃',rgb:0xf1a7ba,face:56},
 {id:'indigo',name:'青墨の外はねロング',tone:'青墨',rgb:0x455765,face:57,sway:drape},
 {id:'coil',name:'後れ毛の高いお団子',tone:'黒檀',rgb:0x2b2931,face:58,ears:true},
 {id:'wave',name:'波打つショートボブ',tone:'亜麻金',rgb:0xd0a569,face:59},
 {id:'violetBun',name:'斜め前髪の低めお団子',tone:'黒紫',rgb:0x493d56,face:60,ears:true},
].map(cut=>({...cut,sex:'female',portrait:true}));
export const ADDED_STYLES=[
 {id:'updraft',name:'跳ね上げショート',sex:'male',tone:'青み墨',rgb:0x252a33,ears:true,cap:[1.802,1.733],
  front:loose([-59,-40,-20,3,24,46,59],1.812,.032,{lift:.014,flare:.015}),
  back:[row(1.776,1.727,{jag:.014,width:.031})],spikes:crown([-80,-44,-17,15,47,75,119,158,205,244],.049,.025,.023,33)},
 {id:'scruff',name:'無造作な金の束髪',sex:'male',tone:'麦わら金',rgb:0xd9af58,ears:true,part:-13,cap:[1.771,1.701],
  front:[...loose([-58,-47,-35,-22,-9,4,16,30,43,59],1.754,.035,{lift:.023,flare:.012,wave:.055}),...side(1.734,.021)],
  back:[row(1.733,1.681,{jag:.017,lift:.013,flare:.024}),row(1.813,1.774,{jag:.021,lift:.020,flare:.023,n:9})],
  spikes:crown([-74,-35,3,29,62,104,216],.026,.018,.019,-13)},
 {id:'sunspike',name:'放射跳ねショート',sex:'male',tone:'柿橙',rgb:0xe48231,ears:true,cap:[1.795,1.734],
  front:[...loose([-59,-41,-26,-11,7,24,43,58],1.799,.030,{lift:.020,flare:.022}),...side(1.751,.023,{flare:.025})],
  back:[row(1.778,1.727,{jag:.017,width:.030,flare:.021})],
  spikes:crown([-150,-121,-96,-67,-30,-8,25,50,71,105,140,170],.085,.027,.024,9)},
 {id:'silverfall',name:'分け前髪の長い直髪',sex:'male',tone:'月白銀',rgb:0xc9d1dd,part:0,
  front:[...mirror([[4,38,1.775,.035,{lift:.019}],[13,57,1.716,.043,{lift:.021,flare:.008}],[36,66,1.575,.039,{lift:.018}],[60,78,1.495,.039,{flare:.011}]]),...side(1.505,.035)],
  back:[row(1.44,1.265,{n:20,width:.049,hang:true,jag:.012}),row(1.54,1.34,{n:12,width:.044,hang:true,lift:.012,jag:.018})],sway:longSway},
 {id:'scout',name:'後ろ流しの長い襟足',sex:'male',tone:'焦げ栗',rgb:0x523a2d,ears:true,part:19,cap:[1.775,1.686],
  front:[...mirror([[15,47,1.845,.043,{lift:.016}],[39,65,1.814,.040,{lift:.012}],[65,91,1.767,.028,{flare:.015}]]),[25,-18,1.797,.038,{lift:.020}],[-46,-54,1.762,.027]],
  back:[row(1.704,1.610,{jag:.017,flare:.022,hang:true}),row(1.775,1.690,{jag:.014,lift:.013,flare:.018})],
  spikes:crown([-123,-94,-65,63,93,121,150,188],.049,-.015,.023,35)},
 {id:'ridgeknot',name:'刈り上げ高結い',sex:'male',tone:'濃墨',rgb:0x242124,ears:true,cap:[1.871,1.756],
  front:[...mirror([[16,65,1.862,.028,{lift:.010}],[43,71,1.862,.025,{lift:.006}]])],
  pull:{knot:[0,1.928,-.101],from:78,to:282,n:13,low:1.829},
  bun:[0,1.969,-.100,.045]},
 // Retired preset IDs 17–24. Keep the independent palette and saved
 // indices stable. Like retired faces, these slots never match either sex.
 {sex:'retired',tone:'淡空色',rgb:0x75b5dd},
 {sex:'retired',tone:'銅朱',rgb:0xb96857},
 {sex:'retired',tone:'赤み栗',rgb:0x865041},
 {sex:'retired',tone:'淡雪銀',rgb:0xd9dfeb},
 {sex:'retired',tone:'花桃',rgb:0xd682a7},
 {sex:'retired',tone:'深い青緑墨',rgb:0x293f43},
 {sex:'retired',tone:'影墨',rgb:0x222229},
 {sex:'retired',tone:'蜂蜜金',rgb:0xe5c382},
 ...PORTRAIT_CUTS,
];
export const EXTRA_HAIR_OPTIONS=ADDED_STYLES.map(({id,name,sex,rgb})=>({id,name,sex,rgb}));
export const EXTRA_HAIR_PARTS=EXTRA_HAIR_OPTIONS.filter((_,i)=>!ADDED_STYLES[i].portrait);
export const EXTRA_HAIR_COLORS=ADDED_STYLES.map(({tone,rgb})=>({name:tone,color:rgb}));
