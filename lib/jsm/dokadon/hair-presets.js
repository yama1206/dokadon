// Original game cuts based on familiar silhouettes. Append, never reorder (appearance IDs are saved).
const mirror=(xs)=>[-1,1].flatMap(s=>xs.map(([a,b,y,w,o])=>[s*a,s*b,y,w,o]));
const row=(ear,nape,extra={})=>({from:88,to:272,n:16,tip:[ear,nape],width:.038,...extra});
const side=(y,w=.026,o={})=>mirror([[68,72,y,w,o],[81,81,y-.007,w,o]]);
const loose=(angles,y,w=.031,o={})=>angles.map((a,i)=>[a,a+(i%2?7:-6),y+(i%3)*.008,w,o]);
const longSway={range:[1.70,1.40],physics:{limit:.27,strength:.61,followChest:true}};
const crown=(angles,spread,up,width,sweep=0)=>angles.map((a,i)=>[a,spread*(.78+(i%3)*.13),up+(i%4)*.015,width,sweep]);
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
 {id:'bluecurtain',name:'片目を隠す丸ボブ',sex:'female',tone:'淡空色',rgb:0x75b5dd,part:-32,
  front:[[-55,-61,1.755,.032],[-39,-53,1.771,.037,{lift:.014}],[-30,-20,1.763,.042,{lift:.015}],[-19,5,1.748,.046,{lift:.017}],[-12,27,1.712,.048,{lift:.023}],[-3,42,1.718,.047,{lift:.020}],[9,56,1.726,.047,{flare:.009}],[31,67,1.728,.040],...side(1.666,.033,{flare:-.017})],
  back:[row(1.655,1.654,{n:18,width:.043,flare:-.019,jag:.004}),row(1.672,1.662,{n:12,width:.040,lift:.015,flare:-.013,jag:.005})]},
 {id:'copperbraid',name:'中分けのひとつ三つ編み',sex:'female',tone:'銅朱',rgb:0xb96857,part:0,
  front:[...mirror([[58,67,1.693,.024,{flare:.004}],[74,78,1.743,.023,{}]])],
  swept:[-1,1].map(q=>({count:5,width:q<0?.047:.052,
    path:[[q*.013,1.933,.016],[q*.031,1.918,.057],[q*.052,1.881,.084],[q*.072,1.825,.073],[q*.080,1.771,.054],[q*.070,1.704,.057]]})),
  pull:{knot:[0,1.733,-.128],from:66,to:294,n:25,low:1.715},
  braids:[{path:[[0,1.744,-.132],[0,1.686,-.155],[.014,1.599,-.174],[.019,1.502,-.189],[.014,1.378,-.192]],width:.019,turns:5.6}],sway:longSway},
 {id:'autumnsweep',name:'斜め流しの肩下ミディアム',sex:'female',tone:'赤み栗',rgb:0x865041,part:28,
  front:[[29,17,1.773,.043,{lift:.014}],[19,0,1.764,.042,{lift:.012}],[13,-13,1.739,.048,{lift:.016}],[6,-31,1.725,.045,{lift:.017}],[-1,-48,1.738,.041,{lift:.013}],[32,56,1.772,.039],...side(1.552,.033,{flare:.014})],
  back:[row(1.520,1.503,{n:18,width:.046,hang:true,jag:.011}),row(1.588,1.561,{n:12,width:.040,lift:.013,hang:true,jag:.014})],sway:longSway},
 {id:'frostsheer',name:'薄い前髪の清楚ロング',sex:'female',tone:'淡雪銀',rgb:0xd9dfeb,part:-8,
  front:[...loose([-47,-36,-25,-13,-2,9,21,33,45],1.771,.022,{lift:.006}),...mirror([[48,61,1.671,.030,{flare:.006}],[59,72,1.556,.035,{flare:.008}]]),...side(1.475,.033)],
  back:[row(1.43,1.300,{n:20,width:.045,hang:true,jag:.010,flare:.009}),row(1.54,1.400,{n:12,width:.040,lift:.013,hang:true,jag:.015})],spikes:[[-23,.013,.038,.011,-18]],sway:longSway},
 {id:'peachflip',name:'外はね桃色ボブ',sex:'female',tone:'花桃',rgb:0xd682a7,part:6,
  front:[...loose([-55,-42,-30,-18,-5,8,20,34,48,59],1.769,.031,{lift:.013,flare:.012,wave:.05}),...side(1.655,.032,{lift:.011,flare:.041,wave:.11})],
  back:[row(1.639,1.663,{n:17,width:.040,flare:.045,lift:.012,wave:.08,jag:.012}),row(1.674,1.696,{n:12,width:.038,flare:.030,jag:.012})]},
 {id:'deepteal',name:'透け束の落ち着いた長髪',sex:'female',tone:'深い青緑墨',rgb:0x293f43,part:-7,
  // Curved wisps converge low at the centre, then the side pieces turn away
  // from the temples and back towards the cheeks. Keep the two eyes open.
  front:[],
  swept:[
   {width:.035,count:4,path:[[-.009,1.947,.018],[-.034,1.914,.061],[-.032,1.865,.093],[-.020,1.823,.105],[-.002,1.799,.104]]},
   {width:.033,count:4,path:[[.008,1.946,.025],[.019,1.911,.070],[.015,1.862,.104],[.014,1.828,.113],[.002,1.807,.109]]},
   {width:.019,count:4,path:[[.021,1.942,.019],[.036,1.906,.069],[.038,1.853,.095],[.025,1.829,.106],[.013,1.810,.110]]},
   {width:.024,count:4,path:[[-.027,1.943,.015],[-.055,1.907,.062],[-.062,1.861,.080],[-.061,1.849,.089],[-.053,1.831,.091]]},
   {width:.023,count:4,path:[[.033,1.940,.014],[.060,1.897,.057],[.067,1.853,.080],[.065,1.840,.085],[.054,1.827,.088]]},
   ...[-1,1].flatMap((q,i)=>[
    {width:.026,count:4,path:[[q*.045,1.933,.025],[q*.075,1.891,.054],[q*.094,1.811,.071],[q*.087,1.767,.081],[q*.053,1.713+i*.007,.085]]},
    {width:.021,count:3,path:[[q*.048,1.928,.009],[q*.087,1.870,.039],[q*.109,1.805,.040],[q*.119,1.770+i*.010,.016],[q*.141,1.769+i*.017,.003]]},
    {width:.014,count:3,path:[[q*.058,1.921,-.005],[q*.092,1.853,.023],[q*.113,1.793,.020],[q*.139,1.749+i*.010,-.014],[q*.155,1.754+i*.012,-.027]]},
    {width:.024,count:4,path:[[q*.071,1.910,-.008],[q*.101,1.834,.021],[q*.113,1.747,.022],[q*.096,1.676,.052],[q*.104,1.589+i*.032,.065],[q*.131,1.542+i*.041,.047]]},
   ])
  ],
  flyaways:[
   {width:.005,path:[[-.028,1.938,.028],[-.025,1.966,.019],[-.012,1.972,.000],[.012,1.965,-.018],[.030,1.940,-.033]]},
   {width:.0038,path:[[-.020,1.940,.018],[-.038,1.960,.005],[-.046,1.964,-.012],[-.053,1.951,-.031]]},
  ],
  back:[row(1.466,1.349,{n:19,width:.046,hang:true,jag:.019,lift:.009,flare:.021,wave:.16,tipFlow:.024}),
    row(1.575,1.493,{n:12,width:.044,hang:true,jag:.018,lift:.017,flare:.033,wave:-.15,tipFlow:.037}),
    row(1.750,1.687,{from:83,to:277,n:11,width:.038,jag:.019,lift:.010,flare:.034,wave:.09,tipFlow:.018})],
  sway:longSway},
 {id:'shadowknot',name:'かき上げの小さな高結い',sex:'female',tone:'影墨',rgb:0x222229,ears:true,part:11,cap:[1.826,1.784],
  hairline:true,compact:true,front:[],
  swept:[
   {path:[[.024,1.927,.022],[.011,1.893,.069],[-.031,1.849,.088],[-.063,1.787,.070],[-.067,1.734,.062]],width:.033,count:5},
   {path:[[.024,1.923,.028],[.046,1.884,.071],[.072,1.839,.065],[.079,1.780,.053],[.074,1.734,.052]],width:.018,count:4}
  ],
  pull:{knot:[0,1.947,-.077],from:64,to:296,n:25,low:1.824,forehead:1.881,tight:true},
  bun:[0,1.962,-.086,.032,1.10,.96]},
 {id:'goldenfold',name:'斜め前髪の耳かけボブ',sex:'female',tone:'蜂蜜金',rgb:0xe5c382,ears:true,part:29,cap:[1.750,1.665],
  front:[[31,42,1.815,.033,{lift:.014}],[26,7,1.796,.042,{lift:.017}],[19,-15,1.785,.041,{lift:.019}],
   [10,-38,1.768,.045,{lift:.016}],[1,-53,1.750,.041,{lift:.014}],[-16,-62,1.762,.037,{lift:.012}],
   [-43,-72,1.737,.030,{flare:.006}],[52,82,1.800,.028,{lift:.012}],[63,88,1.766,.025,{}]],
  back:[row(1.741,1.672,{n:18,width:.043,jag:.009,flare:-.010}),row(1.772,1.705,{n:12,width:.036,flare:-.006,lift:.012})]}
];
export const EXTRA_HAIR_OPTIONS=ADDED_STYLES.map(({name,sex,rgb})=>({name,sex,rgb}));
export const EXTRA_HAIR_COLORS=ADDED_STYLES.map(({tone,rgb})=>({name:tone,color:rgb}));
