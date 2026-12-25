// Shared live-game and gallery rig: keep both views on the same bind pose.
export const HN=['hips','spine','chest','neck','head','uArmL','fArmL','handL','uArmR','fArmR','handR','thighL','shinL','footL','thighR','shinR','footR'];
export const SK={hips:[0,0.92,0],spine:[0,0.10,0],chest:[0,0.20,0],neck:[0,0.36,0],head:[0,0.07,0],uArm:[0.183,0.267,0],fArm:[0,-0.277,0],hand:[0,-0.295,0],thigh:[0.122,0,0],shin:[0,-0.388,0],foot:[0,-0.413,0],
 bind:{uArmL:[0,0,Math.PI/2],uArmR:[0,0,-Math.PI/2],thighL:[0,0,0.197],thighR:[0,0,-0.197],shinL:[0,0,-0.144],shinR:[0,0,0.144]}};

// Visual proportions only: preserve overall height and ankle ground clearance,
// move the waist higher, lengthen the legs and narrow the shoulders.
export const SLENDER_SK={...SK,hips:[0,1.04,0],spine:[0,.075,0],chest:[0,.15,0],neck:[0,.315,0],head:[0,.065,0],uArm:[.16,.233,0],fArm:[0,-.272,0],hand:[0,-.289,0],thigh:[.113,0,0],shin:[0,-.445,0],foot:[0,-.476,0]};
// The female undersuit's arm sections are centred at Y=1.550, Z=-.034 in the T pose.
// Leg joints sit on the measured centre line of each scan (hip, knee, ankle), so that an unrotated leg hangs straight
// and the knee bends inside the leg. The upper arm is .04 longer than the scan; wardrobe.js stretches the sleeves to match.
const legBind=(tx,tz,sx,sz)=>{
 const bind={...SK.bind};
 for(const [side,sign] of [['L',1],['R',-1]]){
  bind['thigh'+side]=[tx,0,tz*sign];bind['shin'+side]=[sx-tx,0,(sz-tz)*sign];bind['foot'+side]=[-sx,0,-sz*sign];
 }
 return bind;
};
export const ARM_STRETCH=.04;
// Where a point of the scanned sleeve lies on the longer arm. Eased from the shoulder to the elbow; everything past the elbow moves out whole.
export const stretchArm=(x,y)=>{
 const ease=(v,a,b)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t)};
 return x+Math.sign(x)*ARM_STRETCH*ease(Math.abs(x),.2,.41)*ease(y,1.2,1.36);
};
const FEMALE_SK={...SLENDER_SK,uArm:[.16,.285,-.034],fArm:[0,-.272-ARM_STRETCH,0],bind:legBind(.036,.032,.086,.109)};
const MALE_SK={...SLENDER_SK,uArm:[.16,.283,-.048],fArm:[0,-.272-ARM_STRETCH,0],bind:legBind(-.011,.070,.139,.148)};
export function makeHunterRig(T,slender=false,bones=false,sex){
 const spec=!slender?SK:!bones?SLENDER_SK:sex==='female'?FEMALE_SK:MALE_SK;
 const V=(...v)=>new T.Vector3(...v);
 const joint=(name,parent,x,y,z)=>{const j=bones&&HN.includes(name)?new T.Bone():new T.Group();j.name=name;j.position.set(x,y,z);parent.add(j);return j};
 // 骨組み
 const o=new T.Group(),pivot=joint('pivot',o,0,0.6,0),body=joint('body',pivot,0,-0.6,0),J={},jp=(nm,p,a,sx=1)=>J[nm]=joint(nm,p,a[0]*sx,a[1],a[2]);
 jp('hips',body,spec.hips);jp('spine',J.hips,spec.spine);jp('chest',J.spine,spec.chest);jp('neck',J.chest,spec.neck);jp('head',J.neck,spec.head);
 for(const [s,x] of [['L',1],['R',-1]]){jp('uArm'+s,J.chest,spec.uArm,x);jp('fArm'+s,J['uArm'+s],spec.fArm);jp('hand'+s,J['fArm'+s],spec.hand);jp('thigh'+s,J.hips,spec.thigh,x);jp('shin'+s,J['thigh'+s],spec.shin);jp('foot'+s,J['shin'+s],spec.foot)}
 for(const nm in spec.bind)J[nm].rotation.set(...spec.bind[nm]);
 // 腕を下ろしたとき手のひらが体の方を向くよう、腕のねじれも絵の形に含める
 for(const side of ['L','R']){
  const quarterTurn=(side==='L'?1:-1)*Math.PI/2;
  // Distribute palm rotation along the skinned arm so the upper arm keeps its profile.
  const twist=bones?quarterTurn/4:quarterTurn;
  J['uArm'+side].quaternion.setFromEuler(new T.Euler(0,twist,quarterTurn,'ZYX'));
  if(bones){
   J['fArm'+side].rotation.y=quarterTurn/2;
   J['hand'+side].rotation.y=quarterTurn/4;
  }
 }
 o.updateMatrixWorld(true);
 const W=nm=>J[nm].getWorldPosition(V()),seg={};
 seg.hips=[W('hips').add(V(0,-0.15,0)),W('spine')];seg.spine=[W('spine'),W('chest')];seg.chest=[W('chest'),W('neck')];seg.neck=[W('neck'),W('head')];seg.head=[W('head'),W('head').add(V(0,0.3,0))];
 for(const s of['L','R']){seg['uArm'+s]=[W('uArm'+s),W('fArm'+s)];seg['fArm'+s]=[W('fArm'+s),W('hand'+s)];const hd=W('hand'+s).sub(W('fArm'+s)).normalize();seg['hand'+s]=[W('hand'+s),W('hand'+s).addScaledVector(hd,0.2)];
  seg['thigh'+s]=[W('thigh'+s),W('shin'+s)];seg['shin'+s]=[W('shin'+s),W('foot'+s)];seg['foot'+s]=[W('foot'+s),W('foot'+s).add(V(0,-0.1,0.15))]}
 const skel=new T.Skeleton(HN.map(nm=>J[nm]));
 skel.kajutouSlender=slender;
 return {o,pivot,body,J,seg,skel};
}

export function gearColor(T,item){
 return {fire:0xbd614b,ice:0x9ccbd3,water:0x5f93bc,thunder:0xc2a250,mei:0x8e6aab}[item.element]
  ??new T.Color().setHSL([...item.id].reduce((hash,char)=>(hash*31+char.charCodeAt(0))%360,0)/360,.24,.53).getHex();
}
