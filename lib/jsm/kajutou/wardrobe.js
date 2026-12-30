import {splitSleeves,SHOULDER,ELBOW,ORIGIN_X} from './wardrobe-sleeves.js?v=0.59.2';
import {mergeGeometries} from '../utils/BufferGeometryUtils.js';
import * as T from 'three';
import {GLTFLoader} from '../loaders/GLTFLoader.js';
import {HN, makeHunterRig,stretchArm} from './hunter-rig.js?v=0.170.0';
import {APPEARANCE,normalizeAppearance,resolveHairColor} from './appearance.js?v=0.122.0';
import {hairGeometry,hairMaterial,hairPhysics,hairEars} from './hair.js?v=0.122.3';
import {faceGeometry,faceMaterial,loadFace} from './face.js?v=0.122.3';

export const slots={head:'頭',body:'胴',arm:'腕',waist:'腰',leg:'脚'};
export const zones={hair:'髪',face:'顔',chest:'胸',belly:'腹',upperArm:'上腕',forearm:'前腕',hand:'手',hips:'腰',thigh:'太もも',shin:'すね',foot:'足'};
export const root=new URL('../../../img/3d/wardrobe/',import.meta.url);
export async function catalog(){
 const r=await fetch(new URL('catalog.json?v=0.170.0',root));
 if(!r.ok)throw Error('装着設定を読み込めません');
 return (await r.json()).sets;
}
const pool=new Map(), loader=new GLTFLoader();
// The sheets paint only the outside of the cloth. Around the face its inner side shows as shadow.
const darkInside=shader=>{
 shader.vertexShader='varying vec2 vBind;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vBind=position.xy;');
 shader.fragmentShader='varying vec2 vBind;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
 if(!gl_FrontFacing)diffuseColor.rgb*=1.-.85*smoothstep(1.665,1.685,vBind.y)*(1.-smoothstep(.07,.085,abs(vBind.x)));`);
};
// These split leg meshes still carry warm pixels from the waist's overlapping flap.
// Mute only that patch in bind space, so it follows the leg through any pose.
function neutralInnerThigh(shader){
 darkInside(shader);
 shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
 float inside=(1.-smoothstep(.105,.157,abs(vBind.x)))*smoothstep(.686,.791,vBind.y);
 float warm=smoothstep(.013,.065,diffuseColor.r-max(diffuseColor.g*1.25,diffuseColor.b*1.18));
 float shade=.017+.026*dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(shade,shade*1.03,shade*1.18),inside*warm);`);
}
// Cut the face aperture in bind space for both the visible surface and the shadow.
const headWindows={
 'cloth-band':`
  float bandY=mix(1.823,1.854,smoothstep(-.08,.055,headDepth))-.028*smoothstep(.038,.102,abs(vBind.x));
  if(vBind.y<bandY&&headDepth>-.109)discard;`,
 'cloth-cap':`
  float x=abs(vBind.x);
  float rim=mix(1.865,1.895,smoothstep(-.11,.06,headDepth))-.015*smoothstep(.050,.113,x);
  if(vBind.y<rim&&x<.116&&headDepth>-.112)discard;`,
 'leather-female':`
  float x=abs(vBind.x);
  float rim=1.846-.023*smoothstep(.043,.073,x);
  if(vBind.y<rim&&vBind.y>1.701&&x<.073&&headDepth>.026)discard;`,
 'leather-male':`
  float x=abs(vBind.x);
  float rim=1.841-.018*smoothstep(.038,.073,x);
  if(vBind.y<rim&&vBind.y>1.701&&x<.073&&headDepth>.031)discard;`,
 'rhino-female':`
  float x=abs(vBind.x-.006);
  if(vBind.y>1.721&&vBind.y<1.776&&x>.018&&x<.060&&headDepth>.056&&headDepth<.111)discard;`,
 // The scan fuses the brass circlet, fins and cables with the old hair.
 'turtle-female':`
  float x=vBind.x,y=vBind.y,z=headDepth;
  float rim=mix(1.818,1.888,smoothstep(-.194,.105,z));
  bool shell=y>rim;
  float center=abs(x+.002);
  bool jewel=center<.014&&y>1.832&&y<1.871&&z>.090;
  bool charm=x>.084&&y>1.715&&y<1.924&&z>-.052&&z<.035;
  if(!(shell||jewel||charm))discard;`,
 'sea-dragon-female':`
  float x=abs(vBind.x),y=vBind.y,z=headDepth;
  float rim=1.866+.030*smoothstep(.009,.054,x)-.024*smoothstep(.061,.109,x);
  float top=1.921+.019*smoothstep(.020,.060,x)-.047*smoothstep(.066,.119,x);
  bool circlet=z>mix(.025,-.027,smoothstep(.066,.112,x))&&y>rim&&y<top;
  bool antler=x>.045&&x<.082&&y>1.927&&z>mix(.070,.027,smoothstep(1.941,1.981,y))&&z<.148;
  float finFloor=1.819-.025*smoothstep(.031,.092,-z)+.029*smoothstep(.092,.149,-z);
  bool fin=x>mix(.109,.124,smoothstep(1.85,1.99,y))&&y>finFloor&&z>-.148&&z<mix(-.034,.021,smoothstep(1.803,1.908,y));
  float drop=max(0.,1.762-y);
  bool cord=y<1.753&&x>.056+.15*drop&&x<.134+.43*drop&&-z>.132+.57*drop&&-z<.158+1.13*drop;
  if(!(circlet||antler||fin||cord))discard;`,
 'thunder-female':`
  float x=abs(vBind.x),y=vBind.y,z=headDepth;
  float rim=1.879+.021*smoothstep(.004,.046,x)-.054*smoothstep(.049,.134,x);
  float top=1.941-.017*smoothstep(.004,.029,x)+.012*smoothstep(.032,.051,x)-.061*smoothstep(.068,.134,x);
  bool circlet=z>mix(.030,-.024,smoothstep(.091,.137,x))&&y>rim&&y<top;
  bool ear=x>mix(.115,.101,smoothstep(1.77,1.797,y))&&(y>1.775||z<.012)&&length(vec2((z+.043)/.063,(y-1.814)/.057))<1.;
  float finX=mix(.110,.146,smoothstep(1.817,1.985,y));
  bool fin=x>finX&&z<.005&&y>1.817&&z>-.145;
  float lead=-.090-1.15*max(0.,1.743-y);
  bool cord=y<1.751&&x>.069&&abs(z-lead)<.032;
  if(!(circlet||ear||fin||cord))discard;`,
 'croc-male':`
  float x=abs(vBind.x);
  if(vBind.y>1.698&&vBind.y<1.770&&x<.054+.006*smoothstep(1.713,1.747,vBind.y)&&headDepth>.052&&headDepth<.114)discard;`
};
// The scans keep their original locks. Local fields follow the armour's bind pose
// on both LODs; the paint filter protects highlights on bone, metal and skin.
const bakedHairProfiles={
 'rhino-female':`
  float edge=.131+.087*(1.-smoothstep(1.858,1.946,y));
  float tail=smoothstep(edge-.018,edge+.009,-z)*(1.-smoothstep(.074,.094,x));
  float lock=smoothstep(.035,.058,x)*(1.-smoothstep(.093,.109,x))*
     smoothstep(1.719,1.744,y)*(1.-smoothstep(1.798,1.826,y))*smoothstep(.014,.037,z)*
     (1.-smoothstep(.074,.101,z))*warm*paint;
  mask=max(tail,lock);`,
 'rhino-male':`
  float lock=smoothstep(.045,.061,x)*(1.-smoothstep(.091,.109,x))*
     smoothstep(1.704,1.730,y)*(1.-smoothstep(1.790,1.812,y))*smoothstep(-.013,.042,z)*
     (1.-smoothstep(.078,.102,z));
  float rear=smoothstep(.084,.115,-z)*(1.-smoothstep(.072,.090,x))*
     smoothstep(1.704,1.729,y)*(1.-smoothstep(1.761,1.788,y));
  mask=max(lock,rear)*warm*(1.-smoothstep(.097,.185,luma));`,
 'bull-female':`
  float edge=.116+.070*(1.-smoothstep(1.875,1.939,y));
  float tail=smoothstep(edge-.018,edge+.012,-z)*(1.-smoothstep(.073,.096,x));
  float lock=smoothstep(.032,.051,x)*(1.-smoothstep(.082,.103,x))*
     smoothstep(1.705,1.730,y)*(1.-smoothstep(1.797,1.823,y))*smoothstep(-.015,.038,z);
  mask=max(tail,lock*paint);`,
 'bull-male':`
  float lock=smoothstep(.033,.053,x)*(1.-smoothstep(.082,.110,x))*
     smoothstep(1.693,1.724,y)*(1.-smoothstep(1.785,1.807,y))*smoothstep(-.020,.036,z);
  mask=lock*warm*(1.-smoothstep(.108,.196,luma));`,
 'boar-female':`
  float crown=smoothstep(1.720,1.771,y);
  float tail=smoothstep(.105,.163,-z)*(1.-smoothstep(.035,.093,p.x));
  float tie=smoothstep(.125,.235,luma)*(.58+.42*smoothstep(.30,.50,albedo.b/max(albedo.r,.001)));
  float ear=smoothstep(.054,.078,x)*(1.-smoothstep(.093,.118,x))*
    smoothstep(1.741,1.757,y)*(1.-smoothstep(1.784,1.806,y))*smoothstep(-.036,.007,z)*smoothstep(.044,.101,luma);
  mask=max(crown,tail)*(1.-max(tie,ear));`,
 'boar-male':`
  float crown=smoothstep(1.729,1.773,y);
  float ear=smoothstep(.050,.071,x)*(1.-smoothstep(.088,.114,x))*
    smoothstep(1.746,1.763,y)*(1.-smoothstep(1.787,1.808,y))*smoothstep(-.018,.024,z)*smoothstep(.069,.116,luma);
  mask=crown*(1.-ear)*(1.-.86*smoothstep(.146,.239,luma));`
};
function tintBakedHair(shader,id,color){
 shader.uniforms.bakedHairColor={value:new T.Color(color)};
 shader.vertexShader='varying vec3 vBakedHair;\n'+shader.vertexShader.replace('#include <begin_vertex>',
  '#include <begin_vertex>\n vBakedHair=position;');
 shader.fragmentShader='uniform vec3 bakedHairColor; varying vec3 vBakedHair;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 {
  vec3 p=vBakedHair,albedo=diffuseColor.rgb;
  float x=abs(p.x),y=p.y,z=p.z;
  float luma=dot(albedo,vec3(.2126,.7152,.0722));
  float warm=smoothstep(.007,.034,albedo.r-albedo.b);
  float paint=1.-smoothstep(.123,.234,luma);
  float mask=0.;
  ${bakedHairProfiles[id]}
  float shade=.23+1.95*smoothstep(.007,.352,luma);
  vec3 dyed=bakedHairColor*shade+vec3(.025*smoothstep(.195,.52,luma));
  diffuseColor.rgb=mix(albedo,dyed,clamp(mask,0.,1.));
 }
 `);
}
const hairFits=new Set(['cloth-cap','cloth-band','leather-brim','thunder-circlet','turtle-cap','sea-dragon-circlet']);
const fittedCirclets={
 'thunder-female':{halfWidth:.112,crown:1.913},
 'sea-dragon-female':{halfWidth:.109,crown:1.908}
};
function clipHeadWindow(shader,chunk,id,seatY){
 const opening=headWindows[id],fitted=Object.hasOwn(fittedCirclets,id);
 const source=fitted?'circletBind':'position';
 const anchor='#include <'+chunk+'>';
 // Read the opening in the shell's original bind coordinates, even when it sits lower.
 shader.uniforms.headSeatY={value:seatY};
 const vary='varying float headDepth; varying float headHeight;\n';
 shader.vertexShader=(fitted?'attribute vec3 circletBind; ':'')+'uniform float headSeatY; '+vary+
  shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 headDepth=${source}.z; headHeight=${source}.y-headSeatY;`);
 if(fitted)shader.vertexShader=shader.vertexShader.replace('vBind=position.xy','vBind=circletBind.xy');
 shader.fragmentShader=vary+shader.fragmentShader.replace(anchor,anchor+opening.replaceAll('vBind.y','headHeight'));
}
const headDepthMaterials=new Map();
function headDepthMaterial(id,seatY){
 const key=JSON.stringify([id,seatY]);
 if(!headDepthMaterials.has(key)){
  const mat=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
  mat.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec2 vBind;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vBind=position.xy;');
   shader.fragmentShader='varying vec2 vBind;\n'+shader.fragmentShader;
   clipHeadWindow(shader,'alphatest_fragment',id,seatY);
  };
  mat.customProgramCacheKey=()=>key;
  headDepthMaterials.set(key,mat);
 }
 return headDepthMaterials.get(key);
}
// Wardrobe textures share skin and clothing. Restrict tint to exposed skin
// at the neckline and hands, not the fabric, leather or armor parts.
function toneBareSkin(shader,skin){
 darkInside(shader);
 const base=new T.Color(APPEARANCE.skin[0].faceColor),target=new T.Color(APPEARANCE.skin[skin].faceColor);
 shader.uniforms.bareSkinTone={value:new T.Vector3(target.r/base.r,target.g/base.g,target.b/base.b)};
 shader.fragmentShader='uniform vec3 bareSkinTone;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  vec3 skinPixel=diffuseColor.rgb;
  float skinHue=smoothstep(.025,.105,skinPixel.r-skinPixel.b)*smoothstep(.12,.28,skinPixel.r);
  float aX=abs(vBind.x);
  float wrists=smoothstep(.685,.738,aX)*smoothstep(1.28,1.36,vBind.y);
  float throat=(1.-smoothstep(.078,.106,aX))*smoothstep(1.565,1.615,vBind.y)*(1.-smoothstep(1.669,1.694,vBind.y));
  diffuseColor.rgb*=mix(vec3(1.),bareSkinTone,skinHue*max(wrists,throat));`);
}
export const cacheSize=()=>pool.size;
function release(key){
 const ref=pool.get(key);
 if(!ref||--ref.count)return;
 pool.delete(key);
 ref.promise.then(scene=>{
  const textures=new Set();
  scene.traverse(o=>{if(o.isMesh){o.geometry.dispose();textures.add(o.material.map);o.material.dispose()}});
  for(const t of textures){t?.dispose();t?.image?.close?.()}
 },()=>{});
}
async function acquire(key){
 if(!pool.has(key))pool.set(key,{count:0,promise:loader.loadAsync(key).then(({scene})=>{
  scene.updateMatrixWorld(true);
  scene.traverse(o=>{if(o.isMesh){
   if(!o.geometry.attributes.position||Array.isArray(o.material))throw Error('単一マテリアルのメッシュが必要です');
   o.geometry=o.geometry.clone().applyMatrix4(o.matrixWorld);
   o.material.side=T.DoubleSide;
   o.material.onBeforeCompile=darkInside;
  }});
  splitSleeves(scene);
  return scene;
 })});
 const ref=pool.get(key);ref.count++;
 try{return await ref.promise}catch(e){release(key);throw e}
}
// Share immutable, already weighted buffers, including the final batch, between players.
const buffers=new Map();
function geometry(key,create,assets){
 let item=buffers.get(key);
 if(!item){
  const g=create();
  if(!g)return null;
  item={g,count:0};buffers.set(key,item);
 }
 item.count++;
 assets.push({dispose(){if(--item.count===0){item.g.dispose();buffers.delete(key)}}});
 return item.g;
}
const sat=x=>Math.max(0,Math.min(1,x));
const ramp=(x,a,b)=>sat((x-a)/(b-a));
const extra=['skirtL','skirtR','ribbon','fur','cape','hairTail','tasselL','tasselR','trailTip'];
const collarbones=['collarL','collarR'];
// How far the shoulders sink when the arms hang (metres). The scans have them level with the base of the neck, as in the T pose.
const SHOULDER_DROP={female:.045,male:.055};
const shoulders=['shoulderInnerL','shoulderOuterL','shoulderInnerR','shoulderOuterR'];
const elbows=['elbowInnerL','elbowOuterL','elbowInnerR','elbowOuterR'];
// The scans have no finger joints. These helpers close the hand into a fist; like the
// elbow helpers they are derived locally and never enter HN or network poses.
const fingers=['knuckleL','fingerL','thumbL','knuckleR','fingerR','thumbR'];
// Distance from the hips to the joint in the back of a long skirt.
const TRAIL=.70;
// Joints that turn half as far as the joint they belong to. They keep the thickness of a bent knee, waist or wrist.
const halves={chest:'chestHalf',spine:'spineHalf'};
for(const side of ['L','R'])for(const [joint,name] of [['thigh','hipHalf'],['shin','kneeHalf'],['foot','ankleHalf'],['hand','wristHalf']])halves[joint+side]=name+side;
const toes=['toeL','toeR'],TOE=[.025,.055]; // height and depth of the toe joint in the bind pose
// The front of a skirt or of hanging plates rests on the raised thigh.
const fronts=['skirtFrontL','skirtFrontR'];
const bones=[...HN,...extra,...fingers,...shoulders,...elbows,...collarbones,...Object.values(halves),...toes,...fronts];
export const springDefaults={strength:.8,damping:10,limit:.28,clearance:.06};
// close: a woman's narrow skirt leaves room for the arms to hang beside it instead of being held out in front.
function restingPose(wideWaist,female=false,close=false){
 // The scans hold the neck upright under a level head. A standing person leans the neck forwards from a chest
 // that opens a little, which keeps the ear above the shoulder.
 const open=.08,lean=.29,rotations={chest:[-open,0,0],neck:[lean,0,0],head:[open-lean+.01,0,0]};
 const arms=[];
 for(const [side,sign] of [['L',1],['R',-1]]){
  const upper='uArm'+side, forearm='fArm'+side;
  rotations[upper]=close?[-.02,.11*sign,.15*sign]:wideWaist?[-.145,.11*sign,.20*sign]:[.045,.11*sign,.112*sign];
  // The forearm hangs in line with the upper arm; an elbow does not bend outwards.
  rotations[forearm]=close?[-.17,.4*sign,0]:wideWaist?[-.26,.4*sign,-.01*sign]:[-.15,.4*sign,.02*sign];
  rotations['hand'+side]=close?[.06,.73*sign,-.24*sign]:wideWaist?[.17,.73*sign,-.24*sign]:[.055,.73*sign,-.285*sign];
  rotations[upper][0]+=open; // the arms keep hanging straight down
  rotations['thigh'+side]=[0,0,(female?-.02:.03)*sign];
  arms.push({
   side, x:sign*(female ? (wideWaist ? .175 : .16) : (wideWaist ? .165 : .15)),
   upper:new T.Quaternion().setFromEuler(new T.Euler(...rotations[upper])),
   forearm:new T.Quaternion().setFromEuler(new T.Euler(...rotations[forearm]))
  });
 }
 return {rotations,arms};
}
const relaxed=restingPose(false), overSkirt=restingPose(true);

const femaleRelaxed=restingPose(false,true), femaleOverSkirt=restingPose(true,true), femaleBesideSkirt=restingPose(true,true,true);

// Joint angles of a loosely closed fist, in radians.
const FIST={knuckle:1.15,finger:1.35,thumb:[-.35,1.6,0],drop:.24};
// Find the finger joints of one hand in the fitted T pose (palm down, thumb forward).
// The fingers of most scans are about as long as the palm is wide; clawed gauntlets give their own reach.
export function handJoints(p,used,reach){
 const hands={};
 for(const [side,sign] of [['L',1],['R',-1]]){
  const list=[];
  for(const i of used){
   const x=p.getX(i)*sign,y=p.getY(i);
   if(x>.70&&y>1.46&&y<1.64&&Math.abs(p.getZ(i)+.03)<.13)list.push([x,y,p.getZ(i)]);
  }
  if(list.length<40)continue;
  const at=(rows,k,f)=>{const s=rows.map(v=>v[k]).sort((a,b)=>a-b);return s[Math.min(s.length-1,Math.floor(s.length*f))]};
  const tip=at(list,0,.995);
  if(tip<.79)continue;
  const ends=list.filter(v=>v[0]>tip-.045);
  const back=at(ends,2,.02),front=at(ends,2,.98),width=T.MathUtils.clamp(front-back,.055,.10);
  const knuckle=Math.max(.778,tip-(reach||width)),length=tip-knuckle;
  const row=list.filter(v=>Math.abs(v[0]-knuckle)<.015&&v[2]<front),middle=list.filter(v=>Math.abs(v[0]-knuckle-length*.48)<.015&&v[2]<front);
  const mid=rows=>rows.length?(at(rows,1,.05)+at(rows,1,.95))/2:1.535;
  hands[side]={knuckle:[knuckle*sign,mid(row)-.004,0],finger:[(knuckle+length*.48)*sign,mid(middle)-.003,0],
   thumb:[(knuckle-width*.42)*sign,mid(row)-.004,front-.012],front,length,width};
 }
 return hands;
}
// Hand over part of the hand bone's weight to the finger helpers.
function fingerWeights(i,x,y,z,ids,ws,hands){
 const side=x>=0?'L':'R',h=hands[side],a=Math.abs(x);
 if(!h||a<.72||y<1.45||y>1.65)return;
 const hand=bones.indexOf('hand'+side);
 let k=0;while(k<2&&ids[i*4+k]!==hand)k++;
 if(k===2||!ws[i*4+k])return;
 const own=ws[i*4+k],first=Math.abs(h.knuckle[0]),second=Math.abs(h.finger[0]),soft=h.length*.17;
 const put=(name,w,j)=>{ids[i*4+j]=bones.indexOf(name+side);ws[i*4+j]=w};
 // Past the knuckles the thumb stands clear of the index finger, so ask for a wider gap there.
 const gap=.002+.55*Math.max(0,a-first+.008);
 const thumb=T.MathUtils.smoothstep(z,h.front+gap,h.front+gap+.010)*T.MathUtils.smoothstep(a,Math.abs(h.thumb[0])-.012,Math.abs(h.thumb[0])+.012);
 const t=T.MathUtils.smoothstep(a,first-soft,first+soft),u=T.MathUtils.smoothstep(a,second-soft,second+soft);
 const rest=own*(1-thumb);
 ws[i*4+k]=rest*(1-t);
 // The forearm no longer reaches the knuckles, which leaves its slot for the thumb there.
 if(t){put('knuckle',rest*t*(1-u),2);put('finger',rest*t*u,3);if(thumb)put('thumb',own*thumb,1-k)}
 else if(thumb)put('thumb',own*thumb,2);
}
function wardrobeSkeleton(rig,female){
 const joints=extra.map(name=>{
  const b=new T.Bone();b.name=name;
  const parent=name==='trailTip'?'hips':name==='hairTail'?'head':/tassel/.test(name)?'hand'+name.slice(-1):['fur','cape'].includes(name)?'chest':'hips';
  rig.J[parent].add(b);
  if(name.startsWith('skirt'))b.position.x=name.endsWith('L')?.12:-.12;
  if(name==='ribbon')b.position.z=-.14;
  if(parent==='chest')b.position.y=.19;
  return b;
 });
 // The lower end of a long skirt's back hangs from its upper part.
 const ribbon=joints[extra.indexOf('ribbon')],trailTip=joints[extra.indexOf('trailTip')];
 ribbon.add(trailTip);trailTip.position.set(0,-TRAIL,0);
 const footPoint=new T.Vector3(),footTurn=new T.Quaternion();
 // How far the back of a skirt has to swing out so that it rests on a raised calf and heel. rest = its own slant in the bind pose, which fades out towards the sides.
 function trailAngle(rest){
  let most=0;
  for(const side of ['L','R']){
   const thigh=rig.J['thigh'+side],shin=rig.J['shin'+side],foot=rig.J['foot'+side];
   for(const [k,y,z,room] of [[.55,0,0,.075],[1,0,0,.075],[1,-.05,-.075,.075],[1,-.07,.06,.075]]){
    footPoint.set(0,y,z).applyQuaternion(foot.quaternion);
    footPoint.addScaledVector(foot.position,k).applyQuaternion(shin.quaternion).add(shin.position).applyQuaternion(thigh.quaternion).add(thigh.position);
    const down=ribbon.position.y-footPoint.y,back=ribbon.position.z-footPoint.z;
    if(back>-.1)most=Math.max(most,Math.atan2(back,Math.max(.05,down))+room/Math.max(.3,Math.hypot(down,back))-rest*(1-T.MathUtils.smoothstep(Math.abs(footPoint.x),.1,.3)));
   }
  }
  return Math.min(1.25,most);
 }
 // Distribute the combined swing and palm twist over short arcs at the shoulder.
 const shoulderJoints=shoulders.map((name,index)=>{
  const arm=rig.J['uArm'+name.slice(-1)];
  const bone=new T.Bone();
  bone.name=name;
  bone.position.copy(arm.position);
  bone.quaternion.copy(arm.quaternion);
  rig.J.chest.add(bone);
  const fraction=(index%2+1)/3;
  // Keep the scanned arm centerline on its blended path as the cross-section turns.
  const offset=new T.Vector3(Math.sign(arm.position.x)*.15*fraction,0,0);
  const local=offset.clone().applyQuaternion(arm.quaternion.clone().invert());
  return {bone,arm,bind:arm.quaternion.clone(),fraction,offset,local};
 });
 rig.o.updateMatrixWorld(true);
 const fists=['L','R'].map(side=>{
  const hand=rig.J['hand'+side],toHand=rig.o.matrixWorld.clone().invert().multiply(hand.matrixWorld).invert();
  const turn=new T.Quaternion().setFromRotationMatrix(toHand);
  const joints=['knuckle','finger','thumb'].map(name=>{
   const bone=new T.Bone();bone.name=name+side;hand.add(bone);return bone;
  });
  return {side,sign:side==='L'?1:-1,toHand,turn,back:turn.clone().invert(),joints};
 });
 // Share the elbow pivot, but rotate in thirds to limit cross-section loss on deep bends.
 // These helpers are derived locally after animation and never enter HN or network poses.
 const elbowJoints=elbows.map((name,index)=>{
  const arm=rig.J['fArm'+name.slice(-1)],bone=new T.Bone();
  bone.name=name;
  bone.position.copy(arm.position);
  bone.quaternion.copy(arm.quaternion);
  arm.parent.add(bone);
  return {bone,arm,bind:arm.quaternion.clone(),fraction:(index%2+1)/3};
 });
 const halfJoints=Object.entries(halves).map(([name,half])=>{
  const joint=rig.J[name],bone=new T.Bone();bone.name=half;bone.position.copy(joint.position);bone.quaternion.copy(joint.quaternion);joint.parent.add(bone);
  return {bone,joint,bind:joint.quaternion.clone()};
 });
 const toeJoints=['L','R'].map(side=>{
  const foot=rig.J['foot'+side],at=rig.o.worldToLocal(foot.getWorldPosition(new T.Vector3())),bone=new T.Bone();
  bone.name='toe'+side;bone.position.set(0,TOE[0]-at.y,TOE[1]-at.z);foot.add(bone);return {bone,foot};
 });
 // Slope from the neck to the shoulder; moves straight down with the shoulder joint.
 const collars=collarbones.map(name=>{const b=new T.Bone();b.name=name;rig.J.chest.add(b);return b});
 rig.o.updateMatrixWorld(true);
 const frontJoints=['L','R'].map(side=>{
  const bone=new T.Bone(),thigh=rig.J['thigh'+side];
  bone.name='skirtFront'+side;bone.position.copy(thigh.position);rig.J.hips.add(bone);bone.updateMatrixWorld(true);
  return {bone,thigh,unbind:thigh.quaternion.clone().invert(),turn:new T.Quaternion(),angles:new T.Euler()};
 });
 const skel=new T.Skeleton([...HN.map(n=>rig.J[n]),...joints,...fists.flatMap(f=>f.joints),...shoulderJoints.map(j=>j.bone),...elbowJoints.map(j=>j.bone),...collars,...halfJoints.map(j=>j.bone),...toeJoints.map(j=>j.bone),...frontJoints.map(j=>j.bone)]);
 skel.kajutouSlender=true;
 let lastYaw=0,lastSpeed=0,lastY=0,grip=0;
 const curl=new T.Matrix4(),step=new T.Matrix4(),euler=new T.Euler();
 // Rotate by the given bind-space angles about a bind-space point, after the parent curl.
 function bend(out,[x,y,z],rx,ry,rz){
  step.makeRotationFromEuler(euler.set(rx,ry,rz));
  const p=new T.Vector3(x,y,z),q=p.clone().applyMatrix4(step);
  return out.multiply(step.setPosition(p.sub(q)));
 }
 function clench(amount,hands){
  for(const {side,sign,toHand,joints} of fists){
   const h=hands?.[side];
   const set=(bone,m)=>{
    // Bones rest on the hand joint itself, so conjugate the bind-space motion into its frame.
    const local=toHand.clone().multiply(m).multiply(toHand.clone().invert());
    local.decompose(bone.position,bone.quaternion,bone.scale);
   };
   if(!h||amount<.001){for(const b of joints){b.position.set(0,0,0);b.quaternion.identity()}continue}
   bend(curl.identity(),h.knuckle,0,0,-FIST.knuckle*amount*sign);set(joints[0],curl);
   bend(curl,h.finger,0,0,-FIST.finger*amount*sign);set(joints[1],curl);
   bend(curl.identity(),h.thumb,FIST.thumb[0]*amount,FIST.thumb[1]*amount*sign,FIST.thumb[2]*amount*sign);
   curl.premultiply(step.makeTranslation(0,-FIST.drop*h.width*amount,0));set(joints[2],curl);
  }
 }
 const state=joints.map(()=>({x:0,v:0}));
 const center=new T.Vector3(),toePoint=new T.Vector3();
 const neckTurn=()=>rig.J.neck.quaternion.clone().multiply(rig.J.head.quaternion);
 const bindNeck=neckTurn();
 const bindY=rig.J.uArmL.position.y,upperArm=new T.Vector3();
 const bindX={L:rig.J.uArmL.position.x,R:rig.J.uArmR.position.x};
 function update(dt,input,config,rest,hands){
  // Retract the shoulders as the arms settle. Remote rigs receive the same rotations.
  for(const {side,x,upper,forearm,raised} of rest.arms){
   const arm=rig.J['uArm'+side];
   const angle=Math.max(arm.quaternion.angleTo(upper),rig.J['fArm'+side].quaternion.angleTo(forearm));
   arm.position.x=T.MathUtils.lerp(x,raised??bindX[side],T.MathUtils.smoothstep(angle,0,.35));
   // 0 with the arm level or raised, 1 with it hanging.
   const hang=T.MathUtils.smoothstep(-upperArm.set(0,-1,0).applyQuaternion(arm.quaternion).y,0,.85);
   const drop=SHOULDER_DROP[female?'female':'male']*hang;
   arm.position.y=bindY-drop;collars[side==='L'?0:1].position.y=-drop;
  }
  for(const {bone,arm,bind,fraction,offset,local} of shoulderJoints){
   bone.quaternion.slerpQuaternions(bind,arm.quaternion,fraction);
   center.copy(local).applyQuaternion(arm.quaternion);
   // When lowering the arm, bring the shoulder round the joint instead of
   // leaving a horizontal ledge over the armpit. The T pose is unchanged.
   const drop=T.MathUtils.smoothstep(-center.y/offset.length(),0,1);
   center.lerp(offset,(1-fraction)*(1-.64*drop));
   bone.position.copy(local).applyQuaternion(bone.quaternion).negate().add(center).add(arm.position);
  }
  for(const {bone,arm,bind,fraction} of elbowJoints){
   bone.quaternion.slerpQuaternions(bind,arm.quaternion,fraction);
  }
  for(const {bone,joint,bind} of halfJoints){bone.position.copy(joint.position);bone.quaternion.slerpQuaternions(bind,joint.quaternion,.5)}
  for(const {bone,thigh,unbind,turn,angles} of frontJoints){
   angles.setFromQuaternion(turn.copy(thigh.quaternion).multiply(unbind));
   const raised=Math.max(0,-angles.x);
   bone.rotation.set(-raised-.05*T.MathUtils.smoothstep(raised,0,.3),0,angles.z*T.MathUtils.smoothstep(raised,0,.3));
  }
  // The toes stay flat while the heel lifts off, as long as the ball of the foot is near the ground.
  for(const {bone,foot} of toeJoints){
   foot.updateWorldMatrix(true,false);
   const ball=rig.o.worldToLocal(foot.localToWorld(toePoint.copy(bone.position))).y;
   const ahead=rig.o.worldToLocal(foot.localToWorld(toePoint.set(bone.position.x,bone.position.y,bone.position.z+1))).y;
   const pitch=Math.asin(T.MathUtils.clamp(ball-ahead,-1,1));
   bone.rotation.x=-.8*T.MathUtils.clamp(pitch,0,.8)*(1-T.MathUtils.smoothstep(ball,.05,.20));
  }
  const {speed=0,yaw=0,lift=0,attack=0}=input;
  // Only the run is this fast; walking and moving with a drawn weapon keep open hands.
  grip+=((input.run??speed>3.8?1:0)-grip)*(1-Math.exp(-14*dt));
  clench(grip,hands);
  const turn=T.MathUtils.euclideanModulo(yaw-lastYaw+Math.PI,2*Math.PI)-Math.PI;
  const impulse=T.MathUtils.clamp((speed-lastSpeed)*.06+turn*2+(lift-lastY)*3,-1,1);
  lastSpeed=speed;lastYaw=yaw;lastY=lift;
  joints.forEach((b,i)=>{
   const c=config[b.name]||springDefaults,s=state[i];
   const sign=i%2?-1:1;
   const leg=rig.J[i?'thighR':'thighL'].rotation.x;
   const target=(i<2?Math.min(0,leg)*.52:0)+c.strength*(attack*.11+speed*.014)*sign;
   s.v+=impulse*c.strength*sign;
   for(let t=Math.min(.1,dt);t>0;t-=1/90){
    const h=Math.min(t,1/90);
    s.v+=((target-s.x)*54-c.damping*s.v)*h;
    s.x=T.MathUtils.clamp(s.x+s.v*h,-c.limit,c.limit);
   }
   // Approximate the front panel as a constrained pendulum against the thigh.
   // Keep the trailing ribbon independent from the two skirt bones.
   const frontLimit=Math.min(0,leg+c.clearance)*.52;
   if(i<2&&s.x>frontLimit){s.x=Math.max(-c.limit,frontLimit);s.v=Math.min(0,s.v)}
   if(b===ribbon&&c.trail){const need=trailAngle(c.trail);if(s.x<need){s.x=need;s.v=0}}
   b.rotation.x=s.x;
   b.rotation.z=i<2?sign*Math.min(c.limit,Math.abs(leg)*c.clearance):0;
   // Long hair lies along the back, so its lower part keeps the chest's direction when the head turns.
   if(b.name==='hairTail'&&c.followChest){
    const turn=neckTurn().invert().multiply(bindNeck);
    b.rotation.set(Math.min(.12,Math.abs(s.x))+Math.min(.08,.12*turn.angleTo(new T.Quaternion())),0,0);  // sway away from the back only
    b.quaternion.premultiply(turn);
   }
  });
  trailTip.rotation.set(-.4*Math.max(0,ribbon.rotation.x),0,0);
 }
 return {skel,update};
}
// Coordinates are in the common Y-up T pose, with the floor at zero.
function region(x,y,z){
 const a=Math.abs(x);
 // The scanned lower face gives way to the selectable one. The eyes are already cut out of the base model.
 if(y>1.66&&y<1.765&&z>0&&a<.066)return 'face';
 if(y>1.63&&y<=1.66&&z>.03&&a>.035&&a<.10)return 'face'; // ends of locks cut off above
 if(y>1.682)return 'hair';
 if(y>1.34&&a>SHOULDER)return a>.70?'hand':a>ELBOW?'forearm':'upperArm';
 if(y>1.332)return 'chest';
 if(y>1.12)return 'belly';
 if(y>.92)return 'hips';
 return y>.61?'thigh':y>.15?'shin':'foot';
}
function weights(x,y,z,slot,opts,plate){
 // crest [height, distance]: what stands up from a shoulder plate moves as one stiff piece, like the plate at that distance from the middle.
 const a=plate&&opts.crest?T.MathUtils.lerp(Math.abs(x),opts.crest[1],T.MathUtils.smoothstep(y,opts.crest[0],opts.crest[0]+.03)):Math.abs(x),s=x>=0?'L':'R';
 const mix=(a,b,t)=>{
  const w=sat(t+(opts.bias||0)*4*t*(1-t)),half=halves[b];
  if(half)return w<.5?[a,half,1-2*w,2*w]:[half,b,2-2*w,2*w-1];
  return [a,b,1-w,w];
 };
 const single=n=>[n,n,1,0];
 if(HN.includes(opts.rigid)&&opts.spring!=='hairTail')return single(opts.rigid);
 if(slot==='head'&&opts.spring==='hairTail'){
  const [from,to]=opts.springRange||[.08,.19];
  if(opts.springDrop){
   const [top,bottom]=opts.springDrop;
   const t=Math.max(ramp(-z,from,to),ramp(-z,.03,.08)*ramp(-y,-top,-bottom));
   return mix('head','hairTail',t);
  }
  if(z<-from)return mix('head','hairTail',ramp(-z,from,to));
 }
 if(slot==='head'&&opts.rigid)return single(opts.rigid);
 if((y>1.68&&!opts.fixedSleeve&&!opts.closedShoulders&&!opts.shoulderPlates)||slot==='head'){
  return mix('neck','head',ramp(y,1.67,1.74));
 }
 if(slot==='waist'&&y<1.19){
  if(opts.spring==='skirt'){
   const ribbon=z<-.11&&a<.16;
   return mix('hips',ribbon?'ribbon':'skirt'+s,ramp(1.13-y,0,.33));
  }
  return single('hips');
 }
 if(slot==='body'&&opts.spring==='cape'&&z<-(opts.capeBack||.12))return mix('chest','cape',ramp(1.52-y,0,.4));
 if(y>(opts.armpit?1.30:1.36)&&a>.15){
  if(a<.355||plate){
   // Hard shoulder plates tip only part of the way as the arm inside them drops.
   // armpit: wide trunk armour starts to follow the arm gradually above the armpit, and shoulder plates hanging below it follow too, so it is not torn at one height.
   // sideWall: below this height the side of a wide coat stays with the chest, so that an arm swinging back does not pull it through the back.
   const t=Math.min(T.MathUtils.smoothstep(a,.155,.31)*3,plate?opts.shoulderPlates:3)*(opts.armpit?Math.max(ramp(y,1.36,1.46),ramp(a,.20,.24)):1)*(opts.sideWall&&!plate?ramp(y,opts.sideWall,opts.sideWall+.04):1);;
   if(t<1)return mix('chest','shoulderInner'+s,t);
   if(t<2)return mix('shoulderInner'+s,'shoulderOuter'+s,t-1);
   return mix('shoulderOuter'+s,'uArm'+s,t-2);
  }
  if(a<.59){
   // Apply the workshop bias once across the whole transition, not once per helper.
   const t=ramp(a,ELBOW-opts.blend,ELBOW+opts.blend);
   const u=3*sat(t+(opts.bias||0)*4*t*(1-t));
   if(u<1)return ['uArm'+s,'elbowInner'+s,1-u,u];
   if(u<2)return ['elbowInner'+s,'elbowOuter'+s,2-u,u-1];
   return ['elbowOuter'+s,'fArm'+s,3-u,u-2];
  }
  if(a>.55&&y<1.48&&opts.spring==='tassel')return mix('hand'+s,'tassel'+s,ramp(1.48-y,0,.06));
  return mix('fArm'+s,'hand'+s,ramp(a,.66,.755));
 }
 if(opts.spring==='fur'&&y>1.51)return mix('chest','fur',ramp(y,1.51,1.62)*.6);
 if(y>1.54)return mix('chest','neck',ramp(y,1.54,1.68));
 if(y>1.12){
  return mix('spine','chest',ramp(y,1.12,1.30));
 }
 if(y>1.035)return mix('hips','spine',ramp(y,1.035,1.13));
 if(y>.80){
  // The fold at the front of the hip is softer than the seat behind it.
  const front=T.MathUtils.smoothstep(z,-.04,.07);
  return mix('hips','thigh'+s,T.MathUtils.lerp(ramp(1.035-y,0,.19),T.MathUtils.smoothstep(1.035-y,0,.20),front));
 }
 if(y>.32)return mix('thigh'+s,'shin'+s,ramp(.595-y,-opts.blend,opts.blend));
 return mix('shin'+s,'foot'+s,ramp(.193-y,0,.11));
}
// Hair follows the head; the part that sways (hair.js) goes over to the hairTail bone.
function hairWeights(geometry){
 const sway=geometry.userData.sway,count=sway.length,ids=new Uint16Array(count*4),ws=new Float32Array(count*4);
 const head=bones.indexOf('head'),tail=bones.indexOf('hairTail');
 for(let i=0;i<count;i++){ids[i*4]=head;ids[i*4+1]=tail;ws[i*4]=1-sway[i];ws[i*4+1]=sway[i]}
 geometry.setAttribute('skinIndex',new T.BufferAttribute(ids,4));
 geometry.setAttribute('skinWeight',new T.BufferAttribute(ws,4));
 geometry.computeBoundingBox();geometry.computeBoundingSphere();
 return geometry;
}
// How far the body armour reaches behind the back at a height, so that long hair lies outside it.
function backOf(list){
 const rows=new Float32Array(24),from=1.30,step=.02;
 for(const g of list){
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
   const j=Math.floor((p.getY(i)-from)/step);
   if(j>=0&&j<24&&Math.abs(p.getX(i))<.10)rows[j]=Math.min(rows[j],p.getZ(i));
  }
 }
 const even=rows.map((v,i)=>Math.min(v,rows[i-1]??0,rows[i+1]??0));
 // Hair slopes out gently from the neck; anything standing further out (a mantle) simply covers it.
 for(let i=22;i>=0;i--)even[i]=Math.max(even[i],Math.min(even[i+1],-.12)-.012,-.215);
 return (x,y)=>{const t=T.MathUtils.clamp((y-from)/step-.5,0,22.99),i=Math.floor(t);return T.MathUtils.lerp(even[i],even[i+1],t-i)};
}
// With the hunter's own hair the undersuit ends here in a clean edge.
const COLLAR=1.658;
function headWeights(geometry){
 const count=geometry.attributes.position.count,ids=new Uint16Array(count*4),ws=new Float32Array(count*4);
 for(let i=0;i<count;i++){
  const head=ramp(geometry.attributes.position.getY(i),1.62,1.675);
  ids[i*4]=HN.indexOf('neck');ids[i*4+1]=HN.indexOf('head');ws[i*4]=1-head;ws[i*4+1]=head;
 }
 geometry.setAttribute('skinIndex',new T.BufferAttribute(ids,4));
 geometry.setAttribute('skinWeight',new T.BufferAttribute(ws,4));
 geometry.computeBoundingBox();geometry.computeBoundingSphere();
 return geometry;
}
// Make a bulky set thinner without moving its joints. trunk rows: [height, width factor, depth factor, depth centre].
function slim(v,slot,{trunk,arm,leg,head,plate:plateScale},isPlate){
 if(slot==='head'){
  const [k,y,dy=0,dz=0]=head;
  v.x*=k;v.y=y+(v.y-y)*k+dy;v.z=v.z*k+dz;return;
 }
 if(isPlate&&plateScale){
  const x=Math.sign(v.x)*.255;
  v.x=x+(v.x-x)*plateScale;
  v.y=1.57+(v.y-1.57)*plateScale;
  v.z=-.04+(v.z+.04)*plateScale;
 }
 const at=i=>{
  let j=1;while(j<trunk.length-1&&v.y>trunk[j][0])j++;
  const [a,b]=[trunk[j-1],trunk[j]];
  return T.MathUtils.lerp(a[i],b[i],T.MathUtils.clamp((v.y-a[0])/(b[0]-a[0]),0,1));
 };
 const x=Math.abs(v.x),side=Math.sign(v.x),outer=v.y>1.36?T.MathUtils.smoothstep(x,.17,.34):0;
 const kx=at(1),kz=at(2),cz=at(3);
 if(slot==='leg'){
  // Around each leg's own axis.
  const axis=T.MathUtils.lerp(.205,.10,T.MathUtils.smoothstep(v.y,.25,.95));
  v.x=side*(axis+(x-axis)*leg);
 }else v.x*=T.MathUtils.lerp(kx,1,v.y>1.36?T.MathUtils.smoothstep(x,.12,.2):0);
 v.y=T.MathUtils.lerp(v.y,1.55+(v.y-1.55)*arm,outer);
 v.z=T.MathUtils.lerp(cz+(v.z-cz)*kz,-.04+(v.z+.04)*arm,outer);
}
// Sample the same fit on both sides of the shoulder and elbow cuts.
function fitArm(v,rows){
 const x=Math.abs(v.x);
 if(x<rows[0][0]||x>rows[rows.length-1][0])return;
 let j=1;
 while(x>rows[j][0])j++;
 const a=rows[j-1],b=rows[j],t=T.MathUtils.smoothstep(x,a[0],b[0]);
 const at=i=>T.MathUtils.lerp(a[i],b[i],t);
 v.y=1.55+(v.y-1.55)*at(1)+at(3);
 v.z=-.034+(v.z+.034)*at(2)+at(4);
}
function prepare(source,slot,opt,hide,debug){
 const g=source.clone(),p=g.attributes.position;
 const original=g.index?.array||Uint32Array.from({length:p.count},(_,i)=>i);
 const ids=new Uint16Array(p.count*4),ws=new Float32Array(p.count*4);
 const v=new T.Vector3(),pivot=new T.Vector3();
 g.computeBoundingBox();g.boundingBox.getCenter(pivot);
 const rotation=new T.Euler(...(opt.rotation||[0,0,0]).map(T.MathUtils.degToRad));
 const scale=new T.Vector3().fromArray(opt.scale||[1,1,1]);
 const shift=new T.Vector3().fromArray(opt.position||[0,0,0]);
 const colors=debug?new Float32Array(3*p.count):null;
 const color=new T.Color();
 for(let i=0;i<p.count;i++){
  v.fromBufferAttribute(p,i).sub(pivot).multiply(scale).applyEuler(rotation).add(pivot).add(shift);
  v.x-=ORIGIN_X;v.y+=.98;
  if(opt.slim)slim(v,slot,opt.slim,opt.plate);
  if(slot==='head'&&opt.seatY)v.y+=opt.seatY;
  if(!slot&&opt.female&&v.y>1.4&&v.y<1.56){
   // Blend the underside of the deltoid into the chest instead of a sharp notch.
   const a=Math.abs(v.x);
   const under=T.MathUtils.smoothstep(v.y,1.4,1.48)*(1-T.MathUtils.smoothstep(v.y,1.49,1.56));
   v.y-=.018*under*T.MathUtils.smoothstep(a,.12,.18)*(1-T.MathUtils.smoothstep(a,.205,.285));
  }
  // Keep the neckline fixed while moving the 6.8-head scan towards 7.5 heads.
  if(!slot&&v.y>1.67){
   const shrink=1-.11*ramp(v.y,1.67,1.74);
   v.x*=shrink;v.z*=shrink;v.y=1.67+(v.y-1.67)*.89;
  }
  // Fold the cut rim under the neckline when its matching helmet is removed.
  if(opt.foldCollar&&v.y>1.63){
   const t=T.MathUtils.smoothstep(v.y,1.63,1.696)*(1-T.MathUtils.smoothstep(Math.abs(v.x),.12,.24));
   v.x*=1-.85*t;
   v.z*=1-.8*t;
   const crown=1-T.MathUtils.smoothstep(Math.hypot(v.x,v.z),.09,.255);
   v.y+=(.011+.029*crown-.014*T.MathUtils.smoothstep(v.z,0,.09))*Math.sin(t*Math.PI)-t*.054;
  }
  if(opt.closedShoulders&&v.y>1.555){
   // Round the shoulder line without moving the armpit seam.
   const outer=T.MathUtils.smoothstep(Math.abs(v.x),.115,.285)*(1-T.MathUtils.smoothstep(Math.abs(v.x),SHOULDER,.34));
   const top=T.MathUtils.smoothstep(v.y,1.555,1.69);
   v.y-=.065*outer*top;
   v.x*=1-.085*outer*top*top*(1-T.MathUtils.smoothstep(Math.abs(v.x),.21,SHOULDER));
  }
  // Taper across the upper-arm / elbow split using the same cross-section on both meshes.
  if(opt.upperArmProfile){
   const [start,peak,end,cy,cz,gain]=opt.upperArmProfile,x=Math.abs(v.x);
   const t=gain*T.MathUtils.smoothstep(x,start,peak)*(1-T.MathUtils.smoothstep(x,peak,end));
   // Keep projecting trim outside the sleeve unchanged.
   const sleeve=t*(1-T.MathUtils.smoothstep(Math.hypot(v.y-cy,v.z-cz),.045,.125));
   v.y+=(v.y-cy)*sleeve;
   v.z+=(v.z-cz)*sleeve*.65;
  }
  // Blend radial scales along the bind-pose arm, keeping length and joint pivots fixed.
  if(opt.armContour){
   const x=Math.abs(v.x),profile=opt.armContour;
   for(let j=1;j<profile.length;j++){
    const [lo,a]=profile[j-1],[hi,b]=profile[j];
    if(x<lo||x>hi)continue;
    const scale=T.MathUtils.lerp(a,b,T.MathUtils.smoothstep(x,lo,hi));
    const cy=1.55,cz=opt.upperArmProfile?.[4]??0;
    v.y=cy+(v.y-cy)*scale;
    v.z=cz+(v.z-cz)*scale;
    break;
   }
  }
  // Thicken a thin arm towards the body. Rows: [distance from the middle, factor, height of the outer line that stays].
  if(opt.armInner&&v.y>1.36){
   const x=Math.abs(v.x),rows=opt.armInner;
   for(let j=1;j<rows.length;j++){
    const [lo,a,ya]=rows[j-1],[hi,b,yb]=rows[j];
    if(x<lo||x>hi)continue;
    const t=T.MathUtils.smoothstep(x,lo,hi),k=T.MathUtils.lerp(a,b,t),top=T.MathUtils.lerp(ya,yb,t);
    if(v.y<top)v.y=top+(v.y-top)*k;
    v.z=-.035+(v.z+.035)*(1+(k-1)*.5);
    break;
   }
  }
  if(opt.armFit&&v.y>1.36)fitArm(v,opt.armFit);
  // Turn the two rims in over a short section of the undersuit when mixing
  // different sleeve diameters. Matching parts meet exactly on the plane.
  if(opt.turnRim){
   const t=1-T.MathUtils.smoothstep(Math.abs(Math.abs(v.x)-SHOULDER),0,.022);
   v.x+=Math.sign(v.x)*opt.turnRim*.012*t;
   v.y+=(1.55-v.y)*.32*t;
   v.z+=(-.034-v.z)*.32*t;
  }
  // A few scans hold the hand on edge (thumb up). Turn it palm down like the others, spread along the forearm.
  if(opt.handRoll&&v.y>1.36){
   const angle=T.MathUtils.degToRad(opt.handRoll)*T.MathUtils.smoothstep(Math.abs(v.x),.54,.71);
   if(angle){
    const y=v.y-1.55,z=v.z+.034,c=Math.cos(angle),n=Math.sin(angle),normal=g.attributes.normal;
    v.y=1.55+y*c-z*n;v.z=-.034+y*n+z*c;
    if(normal){const ny=normal.getY(i),nz=normal.getZ(i);normal.setY(i,ny*c-nz*n);normal.setZ(i,ny*n+nz*c)}
   }
  }
  // Match the bind shoulder, keep the same hand and ankle pivots for both bodies.
  if(v.y>1.33&&v.y<1.66&&Math.abs(v.x)>.19)v.y+=(1.538-v.y)*.05;
  if(opt.ownHair&&v.y>COLLAR&&Math.abs(v.x)<.14)v.y=COLLAR;
  p.setXYZ(i,v.x,v.y,v.z);
  const [a,b,u,w]=weights(v.x,v.y,v.z,slot,opt,opt.plate);
  ids[i*4]=bones.indexOf(a);ids[i*4+1]=bones.indexOf(b);
  ws[i*4]=u;ws[i*4+1]=w;
  if(slot!=='waist'&&slot!=='head'&&slot!=='leg'&&v.y>1.36){
   const slope=ramp(Math.abs(v.x),.05,.16)*T.MathUtils.smoothstep(v.y,1.36,1.52);let moved=0;
   for(let k=0;k<2;k++)if(['chest','neck'].includes(bones[ids[i*4+k]])){moved+=ws[i*4+k]*slope;ws[i*4+k]*=1-slope}
   if(moved){ids[i*4+2]=bones.indexOf('collar'+(v.x>=0?'L':'R'));ws[i*4+2]=moved}
  }
  if((!slot||slot==='leg')&&v.y<.12){
   const t=ramp(v.z,TOE[1]-.02,TOE[1]+.02);
   for(let k=0;k<2;k++)if(t&&bones[ids[i*4+k]]==='foot'+(v.x>=0?'L':'R')){ids[i*4+2]=bones.indexOf('toe'+(v.x>=0?'L':'R'));ws[i*4+2]=ws[i*4+k]*t;ws[i*4+k]*=1-t}
  }
  if(slot==='waist'&&opt.spring==='skirt'&&!opt.physics?.trail&&v.y<1.06){
   const share=ramp(1.06-v.y,0,.16)*T.MathUtils.smoothstep(v.z,-.05,.05)*T.MathUtils.smoothstep(Math.abs(v.x),0,.06);
   ws[i*4]*=1-share;ws[i*4+1]*=1-share;
   ids[i*4+2]=bones.indexOf('skirtFront'+(v.x>=0?'L':'R'));ws[i*4+2]=share;
  }
  if(slot==='waist'&&opt.physics?.trail&&v.y<1.13){
   // hips, side panel, back panel and its lower end
   const cloth=ramp(1.13-v.y,0,.33),back=1-T.MathUtils.smoothstep(Math.atan2(Math.abs(v.x),-v.z-.02),1.15,1.65),tip=ramp(1.04-TRAIL+.09-v.y,0,.18);
   ['hips','skirt'+(v.x>=0?'L':'R'),'ribbon','trailTip'].forEach((n,k)=>{ids[i*4+k]=bones.indexOf(n);ws[i*4+k]=[1-cloth,cloth*(1-back),cloth*back*(1-tip),cloth*back*tip][k]});
  }
  if(debug)color.setHSL(ids[i*4]*.13%1,.85,.35+w*.3).toArray(colors,3*i);
 }
 if((!slot||slot==='arm')&&!opt.plate){
  const hands=handJoints(p,new Set(original),opt.fingerReach);
  for(let i=0;i<p.count;i++)fingerWeights(i,p.getX(i),p.getY(i),p.getZ(i),ids,ws,hands);
  g.userData={...g.userData,hands};
 }
 if(opt.trim){
  // Leftovers of the generated chin: [half width, lowest y, highest y, lowest z] in the bind pose.
  const [w,lo,hi,front]=opt.trim,kept=[],mean=(f,i)=>(f(original[i])+f(original[i+1])+f(original[i+2]))/3;
  for(let i=0;i<original.length;i+=3){
   const y=mean(k=>p.getY(k),i);
   if(Math.abs(mean(k=>p.getX(k),i))>w||y<lo||y>hi||mean(k=>p.getZ(k),i)<front)kept.push(original[i],original[i+1],original[i+2]);
  }
  g.setIndex(kept);
 }
 if(!slot){
  const indices=[];
  for(let i=0;i<original.length;i+=3){
   const a=original[i],b=original[i+1],c=original[i+2];
   const x=(p.getX(a)+p.getX(b)+p.getX(c))/3,y=(p.getY(a)+p.getY(b)+p.getY(c))/3,z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3;
   const area=region(x,y,z);
   // The underside of the body's own chin goes with its face.
   if(hide.has('face')&&z>.045&&y>1.64&&y<1.70)continue;
   // Ends of the baked hair beside the neck, and everything above the collar.
   if(opt.ownHair&&Math.abs(x)<.14&&(y>COLLAR-.001||y>(opt.female?1.640:1.652)&&Math.hypot(x,z+.028)>(opt.female?.066:.080)))continue;
   const masked=zone=>hide.has(zone)||hide.has(zone+(x>0?'L':'R'));
   const border=(Math.abs(y-1.329)<.037&&masked('chest')!==masked('belly'))||
    (Math.abs(y-.922)<.045&&masked('hips')!==masked('thigh'))||
    (y>.53&&y<=.62&&masked('shin')&&!masked('thigh'))||
    (Math.abs(Math.abs(x)-SHOULDER)<.065&&y>1.38&&(opt.sleeveLining||masked('upperArm')!==masked('chest')))||
    (z<.03&&Math.abs(y-1.68)<.029&&masked('hair')!==masked('chest'));
   if(!masked(area)||border||(opt.keepNeck&&y>1.612&&y<1.682&&z<.032&&Math.hypot(x,z)<.083))indices.push(a,b,c);
  }
  if(!indices.length){g.dispose();return null}
  g.setIndex(indices);
 }
 if(opt.circletFit){
  // Keep the aperture and skin weights in the scanned shell's coordinates.
  if(!debug)g.setAttribute('circletBind',p.clone());
  const [width,height]=opt.circletFit;
  for(let i=0;i<p.count;i++){
   const y=p.getY(i),follow=ramp(y,1.66,1.78);
   p.setXYZ(i,p.getX(i)*(1+(width-1)*follow),y+height*follow,p.getZ(i));
  }
  g.computeVertexNormals();
 }
 if(debug)g.setAttribute('color',new T.BufferAttribute(colors,3));
 g.setAttribute('skinIndex',new T.BufferAttribute(ids,4));
 g.setAttribute('skinWeight',new T.BufferAttribute(ws,4));
 if(slot!=='waist'&&slot!=='head'&&slot!=='leg'){
  // The scans' upper arms are short for their height.
  for(let i=0;i<p.count;i++)p.setX(i,stretchArm(p.getX(i),p.getY(i)));
  if(g.userData.hands)g.userData.hands=Object.fromEntries(Object.entries(g.userData.hands).map(([k,h])=>[k,{...h,...Object.fromEntries(['knuckle','finger','thumb'].map(n=>[n,[stretchArm(h[n][0],1.5),h[n][1],h[n][2]]]))}]));
  p.needsUpdate=true;
 }
 if((!slot&&opt.female)||opt.armFit||opt.armInner||opt.armContour||opt.upperArmProfile||opt.closedShoulders||opt.foldCollar||opt.rotation||opt.scale||opt.slim?.plate)g.computeVertexNormals();
 if(opt.female)uprightTorso(g);
 g.computeBoundingBox();g.computeBoundingSphere();
 return g;
}


// The woman's scan stands with a deeply arched back: the small of the back lies 11 cm in front of the seat (7 cm on the man).
// Body and armour go through the same shift, height -> metres backwards, so that what fits stays fitted.
const upright=[[1.0,0],[1.12,-.012],[1.24,-.036],[1.32,-.046],[1.40,-.036],[1.48,-.017],[1.57,0]];
function uprightTorso(g){
 const p=g.attributes.position,n=g.attributes.normal;
 for(let i=0;i<p.count;i++){
  const y=p.getY(i);if(y<=.7||y>=1.57)continue;
  // The seat comes in a little as well; a skirt follows it down to the thighs.
  const z=p.getZ(i),seat=.2*T.MathUtils.smoothstep(y,.7,1)*(1-T.MathUtils.smoothstep(y,1.08,1.22));
  if(z<-.05)p.setZ(i,-.05+(z+.05)*(1-seat));
  if(y<=1)continue;
  let k=1;while(upright[k][0]<y)k++;
  const [y0,a]=upright[k-1],[y1,b]=upright[k],t=(y-y0)/(y1-y0),e=t*t*(3-2*t);
  // The arms leave the trunk at the shoulders and stay where their joints are.
  const arm=y>1.36?1-T.MathUtils.smoothstep(Math.abs(p.getX(i)),.15,.24):1;
  p.setZ(i,p.getZ(i)+(a+(b-a)*e)*arm);
  if(n){
   const slope=(b-a)*6*t*(1-t)/(y1-y0)*arm,ny=n.getY(i)-slope*n.getZ(i),l=Math.hypot(n.getX(i),ny,n.getZ(i))||1;
   n.setXYZ(i,n.getX(i)/l,ny/l,n.getZ(i)/l);
  }
 }
}

// A load is committed as a unit. A stale asynchronous selection never replaces a newer one.
export function wardrobe(rig,sets,sex='female'){
 const female=sex==='female';
 const physics=wardrobeSkeleton(rig,female);
 const idle=female?femaleRelaxed:relaxed,skirtIdle=female?femaleOverSkirt:overSkirt;
 let inFlight=0,retryAfter=0;
 let current=null,revision=0,disposed=false,detail='near',wanted='near',last=null;
 async function dress(outfit,settings={},lod=wanted){
  if(disposed)return false;
  const rev=++revision;
  wanted=lod;inFlight++;
  const look=normalizeAppearance(settings.appearance);
  if(look.helm)outfit={...outfit,head:'none'};
  let keepNeck=false,narrow=0,rest=idle,faceFit={};
  const sleeveLining=!!(sets[outfit.body]?.[sex]?.slots.body&&sets[outfit.arm]?.[sex]?.slots.arm&&outfit.body!==outfit.arm);
  const batches=new Map(),innerMaterials=new Map(),skinMaterials=new Map();
  const stage=new T.Group(),assets=[],keys=[],hide=new Set(settings.hide||[]),spring={};
  const dispose=()=>{stage.removeFromParent();for(const a of assets)a.dispose();keys.forEach(release)};
  const torso=[];let hands={},ownHair=false,hairFit=null,headWindow=null,headSeatY=0,closedHead=false;
  const mesh=(src,name,slot,opt)=>{
   const keyData=JSON.stringify([src.geometry.uuid,slot,female,opt,slot?null:[...hide].sort(),!!settings.weights]);
   const g=geometry(keyData,()=>prepare(src.geometry,slot,{blend:.065,...opt,female},hide,settings.weights),assets);
   if(!g)return;
   if(slot==='body')torso.push(g);
   // A glove covers the bare hand, so its joints win.
   if(g.userData.hands)hands=slot?{...hands,...g.userData.hands}:{...g.userData.hands,...hands};
   let mat=settings.weights?new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}):src.material;
   if(!settings.weights&&opt.neutralInnerThigh){
    if(!innerMaterials.has(mat)){
     const original=mat,variant=mat.clone();
     variant.onBeforeCompile=neutralInnerThigh;
     assets.push({dispose:()=>variant.dispose()});
     innerMaterials.set(original,variant);
    }
    mat=innerMaterials.get(mat);
   }
   const dye=Object.hasOwn(bakedHairProfiles,opt.bakedHair)&&!settings.weights;
   if(!settings.weights&&(opt.headWindow||dye)){
    mat=mat.clone();
    mat.onBeforeCompile=shader=>{
     if(opt.headWindow){darkInside(shader);clipHeadWindow(shader,'map_fragment',opt.headWindow,opt.seatY||0);}
     if(dye)tintBakedHair(shader,opt.bakedHair,resolveHairColor(look));
    };
    mat.customProgramCacheKey=()=>JSON.stringify(['head',opt.headWindow,opt.bakedHair,opt.seatY||0]);
    const variant=mat;assets.push({dispose:()=>variant.dispose()});
   }
   if(!settings.weights&&look.skin>0&&(!slot||opt.starterSkin)){
    if(!skinMaterials.has(mat)){
     const variant=mat.clone();
     variant.onBeforeCompile=shader=>toneBareSkin(shader,look.skin);
     variant.customProgramCacheKey=()=>'bare-skin';
     assets.push({dispose:()=>variant.dispose()});
     skinMaterials.set(mat,variant);
    }
    mat=skinMaterials.get(mat);
   }
   // Batch only after applying independent part transforms and visibility.
   const key=settings.weights||opt.neutralInnerThigh||opt.headWindow||dye||(look.skin>0&&(!slot||opt.starterSkin))?mat:(mat.map||mat);
   if(!batches.has(key))batches.set(key,{mat,list:[],names:[]});
   const batch=batches.get(key);batch.list.push(g);batch.names.push(name);
   if(settings.weights)assets.push({dispose:()=>mat.dispose()});
  };
  let pendingCirclet=null;
  const sources=new Map();
  async function load(path){
   const resource=new URL(path,root);
   if(resource.href.startsWith(root.href)&&!resource.search)resource.search=new URL(import.meta.url).search;
   const url=resource.href;
   if(!sources.has(url)){
    const src=await acquire(url);keys.push(url);sources.set(url,src);
   }
   return sources.get(url);
  }
  try{
   for(const slot of Object.keys(slots)){
    const id=outfit[slot];if(!id||id==='none')continue;
    const model=sets[id]?.[sex],spec=model?.slots?.[slot];
    // No 3D model for this armor yet: the undersuit stays visible there.
    if(!spec)continue;
    const src=await load(spec[lod]||spec.near||model[lod]||model.near);
    const shown=spec.parts.filter(n=>spec.adjust?.[n]?.visible!==false);
    if(!shown.length)continue;
    if(slot==='waist'&&spec.spring==='skirt')rest=female&&spec.armsClose?femaleBesideSkirt:skirtIdle;
    if(slot==='body')narrow=spec.shoulderX||0;
    if(slot==='head'&&spec.face)faceFit=spec.face;
    if(slot==='head'&&shown.length){
     closedHead=spec.hide?.includes('face')===true;
     headSeatY=Number.isFinite(spec.seatY)?spec.seatY:0;
     const requested=spec.adjust?.head?.hairFit??spec.hairFit??null;
     // A sealed helmet may never grow the player's own hair, even if a profile is set.
     if(!closedHead&&shown.includes('head')){
      if(hairFits.has(requested))hairFit=requested;
      const window=spec.faceOpening??hairFit;
      if(Object.hasOwn(headWindows,window))headWindow=window;
     }
    }
    for(const zone of spec.hide||[]){
     // A zone shared by two slots stays visible unless both wear the same set.
     const partner=spec.hideWith?.[zone];
     if(partner&&outfit[partner]!==id)continue;
     if(slot==='arm'||slot==='leg'){
      for(const side of ['L','R']){
       const visible=shown.some(n=>(!/[LR]$/.test(n)||n.endsWith(side))&&
        (slot==='leg'||!spec.parts.some(p=>p.startsWith('upperArm'))||n.startsWith('upperArm')===(zone==='upperArm')));
       if(visible)hide.add(zone+side);
      }
     }else hide.add(zone);
    }
    for(const name of spec.parts){
     const part=src.getObjectByName(name);
     if(!part?.isMesh)throw Error('メッシュが見つかりません '+name);
     const opt={...spec,...spec.adjust?.[name],plate:name.startsWith('plate'),slim:model.slim};
     if(opt.visible===false)continue;
     if(id==='cloth'&&(slot==='body'||slot==='arm'))opt.starterSkin=true;
     opt.seatY=slot==='head'?headSeatY:0;
      opt.headWindow=slot==='head'&&name==='head'&&!closedHead?headWindow:null;
     opt.bakedHair=slot==='head'&&name==='head'&&!closedHead?spec.bakedHair:null;
     opt.neutralInnerThigh=!!opt.neutralInnerThigh&&slot==='leg'&&outfit.waist!==id;
     if(slot==='arm'||(slot==='body'&&!opt.plate))opt.armFit=model.armFit;
     if(part.geometry.userData.fixedSleeve){
      opt.fixedSleeve=true;
      opt.turnRim=outfit.body===outfit.arm?0:slot==='body'?1:-1;
      // A fitted surface must use identical deformations on both sides of the cut.
      if(slot==='body'){
       opt.upperArmProfile=model.slots.arm?.upperArmProfile;
       opt.armContour=model.slots.arm?.armContour;
      }else opt.closedShoulders=model.slots.body?.closedShoulders;
     }
     if(opt.openCollar)opt.foldCollar=outfit.head!==id||!hide.has('face');
     if(slot==='body'&&(opt.closedShoulders||opt.shoulderPlates||opt.foldCollar))keepNeck=true;
     if(Object.hasOwn(fittedCirclets,opt.headWindow))pendingCirclet={part,name,slot,opt};
     else mesh(part,name,slot,opt);
    }
    for(const b of extra)if(spec.physics&&(
      b===spec.spring||spec.spring==='skirt'&&/skirt|ribbon|trail/.test(b)||slot==='arm'&&b.startsWith('tassel')))spring[b]={...springDefaults,...spec.physics};
   }
   // Show the chosen hair when the cap explicitly allows a fitted style or no hair is hidden.
   if(!closedHead&&!hide.has('hair')){
    const color=resolveHairColor(look),far=lod==='far';
    const fringeFit=[faceFit.x??0,faceFit.y??0,faceFit.z??0,faceFit.scale??1];
    const {hairHeight,hairWidth,hairVertical}=look,frontAdjust=look.hairFrontAdjust,backAdjust=hairFit==='leather-brim'?null:look.hairBackAdjust;
    // Use the intact preset; legacy mix-and-match values are not rendered.
    const g=geometry(JSON.stringify(['hair',sex,look.hair,far,color,hairFit,fringeFit,frontAdjust,backAdjust,hairHeight,hairWidth,hairVertical,torso.length?[outfit.body,sex]:0]),
     ()=>hairWeights(hairGeometry(look.hair,{sex,far,color,headgear:hairFit,fringeFit,frontAdjust,backAdjust,hairHeight,hairWidth,hairVertical,back:torso.length?backOf(torso):null})),assets);
    const o=new T.SkinnedMesh(g,hairMaterial(0xffffff,look.hair));
    o.name='hair';o.frustumCulled=false;o.castShadow=lod==='near';
    o.bind(physics.skel,new T.Matrix4());stage.add(o);
    const moves=hairFit==='leather-brim'?null:hairPhysics(look.hair,0,sex);if(moves)spring.hairTail={...springDefaults,...moves};
    hide.add('hair');ownHair=true;faceFit={...faceFit,skull:hairEars(look.hair,0,sex)?'ears':'plain'};
   }
   if(!hide.has('face')||pendingCirclet){
    const g=geometry(JSON.stringify(['face',sex,look.face,faceFit,look.faceAdjust,lod]),()=>headWeights(faceGeometry(sex,look.face,faceFit,look.faceAdjust,lod==='far')),assets);
    if(pendingCirclet){
     const profile=fittedCirclets[pendingCirclet.opt.headWindow],bounds=g.boundingBox;
     const halfWidth=(bounds.max.x-bounds.min.x)*.5;
     // Leave clearance for the fitted hair at the temples and above the brows.
     const width=T.MathUtils.clamp((halfWidth+.012)/profile.halfWidth,.83,1);
     const height=T.MathUtils.clamp(bounds.max.y-profile.crown,-.014,0);
     const {part,name,slot,opt}=pendingCirclet;
     mesh(part,name,slot,{...opt,circletFit:[width,height]});
    }
    if(!hide.has('face')){
     await loadFace(sex,look.face);
     const o=new T.SkinnedMesh(g,faceMaterial(sex,look));
     o.name='face';o.frustumCulled=false;o.castShadow=lod==='near';
     o.bind(physics.skel,new T.Matrix4());stage.add(o);
     hide.add('face');
    }
   }
   const fullyCovered=Object.keys(zones).every(z=>hide.has(z)||(hide.has(z+'L')&&hide.has(z+'R')));
   if(!fullyCovered||sleeveLining){
    const body=await load(sex+'-'+lod+'.glb');
    body.traverse(o=>{if(o.isMesh)mesh(o,'undersuit','',{keepNeck,sleeveLining,ownHair})});
   }
   for(const {mat,list,names} of batches.values()){
    const merged=list.length>1?geometry(list.map(g=>g.uuid).join('/'),()=>mergeGeometries(list),assets):null;
    for(const [i,g] of (merged?[merged]:list).entries()){
     const o=new T.SkinnedMesh(g,mat);
     o.name=merged?names.join('+'):names[i];o.frustumCulled=false;o.castShadow=lod==='near';
     if(o.name==='head'&&headWindow&&!settings.weights)o.customDepthMaterial=headDepthMaterial(headWindow,headSeatY);
     o.bind(physics.skel,new T.Matrix4());stage.add(o);
    }
   }
   if(disposed||revision!==rev){dispose();return false}
   if(narrow)rest={...rest,arms:rest.arms.map(a=>({...a,x:Math.sign(a.x)*narrow,raised:Math.sign(a.x)*(narrow+.015)}))};
   // three.js は同じ骨組みを1コマに1回しか更新しない。影ありから影なしへ替わったコマは、前のコマで更新済みとみなされて
   // 体だけ前の姿勢のまま描かれるので、替えた最初のコマだけ、描く直前に更新する。
   for(const o of stage.children)if(o.isSkinnedMesh)o.onBeforeRender=()=>{physics.skel.update();o.onBeforeRender=()=>{}};
   rig.o.add(stage);current?.dispose();current={stage,dispose,spring,rest,hands};detail=lod;last=[{...outfit},settings];
   return true;
  }catch(e){dispose();if(rev===revision){wanted=detail;retryAfter=performance.now()+5000}throw e}finally{inFlight--}
 }
 return {dress,get idlePose(){return (current?.rest||idle).rotations},get stage(){return current?.stage},get level(){return detail},skeleton:physics.skel,
  update(dt,input={},distance=0){
   if(!current||disposed)return;
   physics.update(dt,input,current.spring,current.rest,current.hands);
   const next=distance>8?'far':distance<6?'near':wanted;
   if(!inFlight&&next!==wanted&&last&&performance.now()>=retryAfter)dress(...last,next).catch(console.error);
  },
  dispose(){disposed=true;revision++;current?.dispose();current=null;physics.skel.bones.slice(HN.length).forEach(b=>b.removeFromParent());physics.skel.dispose()}
 };
}
export function newCharacter(sets,sex='female'){
 const rig=makeHunterRig(T,true,true,sex);
 return {...rig,clothes:wardrobe(rig,sets,sex)};
}
