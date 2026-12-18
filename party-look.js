import {HAIR_PARTS,cleanHairAdjust,WHOLE_HAIR,cleanWholeHair} from './lib/jsm/dokadon/hair-adjust.js?v=0.119.11';
// 一緒に狩る仲間の見た目：装備・武器・性別と顔を知らせ合い、動き（姿勢）を小さな整数の列で送る。
// 見た目だけに使う。体力・当たり・ダメージの計算には使わない。
const SLOTS=['head','body','arm','waist','leg'];
const text=value=>typeof value==='string'&&value.length<=64?value:'none';

export function cleanLook(look){
 const a=look?.appearance||{},appearance={};
 for(const key of ['face','hair','hairFront','hairBack','hairColor','eyes','skin','helm'])appearance[key]=Number.isInteger(a[key])?a[key]:0;
 if(Number.isInteger(a.hairColorRgb)&&a.hairColorRgb>=0&&a.hairColorRgb<=0xffffff)appearance.hairColorRgb=a.hairColorRgb;
 for(const {key} of WHOLE_HAIR){const n=cleanWholeHair(key,a[key]);if(n!==undefined)appearance[key]=n;}
 for(const key of HAIR_PARTS){const tweak=cleanHairAdjust(a[key]);if(tweak)appearance[key]=tweak;}
 appearance.sex=a.sex==='male'?'male':'female';
 return {...Object.fromEntries(SLOTS.map(slot=>[slot,text(look?.[slot])])),weapon:text(look?.weapon),appearance};
}

// ホストが全員分をまとめて配る。読み込みの速さが違っても届くよう、ゲストは自分の分が返ってくるまで送り直す。
export class PartyLooks{
 constructor(transport,current){
  this.transport=transport;this.current=current;this.host=transport.id==='p1';
  this.looks={};this.sent='';this.wait=0;
  transport.onMessage((from,message)=>{
   if(this.host&&message?.type==='look'){
    this.looks[from]=cleanLook(message.look);this.share();
   }else if(!this.host&&from==='p1'&&message?.type==='looks'&&message.looks&&typeof message.looks==='object'){
    this.looks=Object.fromEntries(Object.entries(message.looks).filter(([id])=>/^p[1-5]$/.test(id)).map(([id,look])=>[id,cleanLook(look)]));
   }
  });
  transport.onLeave(id=>{delete this.looks[id]});
 }
 share(){this.transport.send({type:'looks',looks:this.looks})}
 update(dt){
  this.wait-=dt;if(this.wait>0)return;this.wait=.5;
  const look=cleanLook(this.current()),key=JSON.stringify(look);
  if(this.host){
   if(key!==this.sent){this.sent=key;this.looks.p1=look;this.share()}
  }else if(JSON.stringify(this.looks[this.transport.id])!==key){
   this.transport.send({type:'look',look});this.wait=1.5;
  }
 }
}

// 長さは 11＋関節の数×3。boss-battle.js の POSE_LENGTH と合わせる。
// 並び：体の高さなど3、体の回転3、全体の回転1、武器を持っているか1、武器の向き3、残りは関節ごとに3
const packQuat=(out,q)=>{const s=q.w<0?-200:200;out.push(Math.round(q.x*s),Math.round(q.y*s),Math.round(q.z*s))};
const readQuat=(q,list,at)=>{
 const x=list[at]/200,y=list[at+1]/200,z=list[at+2]/200;
 return q.set(x,y,z,Math.sqrt(Math.max(0,1-x*x-y*y-z*z))).normalize();
};
export function packPose(hunter,joints){
 const p=hunter.body.position,out=[p.x,p.y,p.z].map(v=>Math.round(v*1000));
 packQuat(out,hunter.body.quaternion);
 const turn=hunter.pivot.rotation.x;
 out.push(Math.round(Math.atan2(Math.sin(turn),Math.cos(turn))*1000),hunter.inHand?1:0);
 packQuat(out,hunter.sword.quaternion);
 for(const name of joints)packQuat(out,hunter.J[name].quaternion);
 return out;
}
// 戻り値：武器を手に持っているか
export function showPose(hunter,joints,pose,k,scratch){
 const p=hunter.body.position;
 p.x+=(pose[0]/1000-p.x)*k;p.y+=(pose[1]/1000-p.y)*k;p.z+=(pose[2]/1000-p.z)*k;
 hunter.body.quaternion.slerp(readQuat(scratch,pose,3),k);
 // 前転は一周するので、近い方へ回す
 const turn=hunter.pivot.rotation,gap=pose[6]/1000-turn.x;
 turn.x+=Math.atan2(Math.sin(gap),Math.cos(gap))*k;
 for(const [i,name] of joints.entries())hunter.J[name].quaternion.slerp(readQuat(scratch,pose,11+i*3),k);
 if(pose[7])hunter.sword.quaternion.slerp(readQuat(scratch,pose,8),k);
 return !!pose[7];
}
