export const LABELS={
  roar:'咆哮',stomp:'踏みつけ',butt:'振りかぶり攻撃',cprep:'突進',
  poison:'毒の沼',sporeCast:'毒胞子',capSlam:'飛び上がり踏みつけ',
  crocBite:'噛みつき',crocSweep:'尻尾なぎ払い',
  headLift:'突き上げ',rearKick:'後ろ蹴り',leapSlam:'跳び踏み',
  shockFan:'連続衝撃波',sideCheck:'横体当たり',airDive:'急降下',
};

export function isBossAttack(action){ return Object.hasOwn(LABELS,action); }

export const grassland={
  meadow_bull:{tempo:1,damage:1,reach:1,favorites:{headLift:1.55,shockFan:1.35}},
  boar:{tempo:.84,damage:.92,reach:.90,favorites:{sideCheck:1.7,leapSlam:1.6,cprep:1.5}},
  rhino:{tempo:1.16,damage:1.16,reach:1.10,favorites:{stomp:1.6,rearKick:1.6,shockFan:1.5}},
};

export function grasslandAttack(id,distance,angle,last,random=Math.random){
  const turn=Math.abs(angle), config=grassland[id];
  if(distance>26)return random()<.46&&turn<.7?'cprep':'walk';
  let choices;
  if(turn>2.16&&distance<7.2*config.reach)choices=[['rearKick',6],['leapSlam',2],['sideCheck',1]];
  else if(turn>.72&&distance<6.5*config.reach)choices=[['sideCheck',5],['leapSlam',2],['rearKick',turn>1.75?2:0]];
  else if(turn>.55)return 'turn';
  else if(distance<5.6*config.reach)choices=[['stomp',3],['butt',3],['headLift',3],['leapSlam',2],['shockFan',1]];
  else if(distance<12*config.reach)choices=[['cprep',4],['shockFan',4],['headLift',distance<8.4*config.reach?3:0],['walk',1]];
  else choices=[['cprep',3],['walk',2]];
  const options=choices.filter(([action,weight])=>weight>0&&action!==last);
  const pool=options.length?options:choices;
  const weighted=pool.map(([action,weight])=>[action,weight*(config.favorites[action]||1)]);
  let roll=random()*weighted.reduce((total,[,weight])=>total+weight,0);
  for(const [action,weight] of weighted){if((roll-=weight)<0)return action}
  return weighted.at(-1)[0];
}

export function bossAttackPlan(action,id,boss,player,native,charge,slamRadius) {
  const dx=player.x-boss.x,dz=player.z-boss.z, distance=Math.hypot(dx,dz);
  const yaw=distance>.001?Math.atan2(dx,dz):boss.yaw;
  const x=Math.sin(yaw), z=Math.cos(yaw);
  const fixedFacing=['crocSweep','rearKick','sideCheck'];
  const facing=fixedFacing.includes(action)?boss.yaw:yaw;
  const speed=boss.rage?1.2:1;
  const tune=grassland[id], reach=tune?.reach||1;
  const attackSide=dx*Math.cos(facing)-dz*Math.sin(facing)>=0?1:-1;
  const center=(forward,radius,lateral=0)=>({
    kind:'circle',
    x:boss.x+Math.sin(facing)*forward+Math.cos(facing)*lateral,
    z:boss.z+Math.cos(facing)*forward-Math.sin(facing)*lateral,
    radius,
  });
  const atPlayer=(radius,lateral=0)=>({kind:'circle',x:player.x+z*lateral,z:player.z-x*lateral,radius});
  const authored=id==='stag_beetle'||id==='forest_rabbit';
  const plan=(windup,active,damage,areas,extra={})=>{
    const recovery=Math.max(.30,(native[action]?.dur||1.65)/speed-windup-active);
    return {attackId:action,label:LABELS[action],yaw:facing,animationSpeed:speed,kind:'down',windup,active,recovery,
      damage:Math.round(damage*(tune?.damage||1)),areas,...extra};
  };
  switch(action){
    case 'roar': return plan(native.roar.shout/speed,.23,0,[center(0,9.2)],{kind:'roar'});
    case 'stomp': return plan(native.stomp.slam/speed,.22,authored?32:35,[center(2.4,3.75*reach)]);
    case 'butt': return plan(native.butt.hit[0]/speed,.22,authored?34:30,
      tune?[-2.1,0,2.1].map(offset=>center((offset?2.55:3.55)*reach,1.65*reach,offset*reach)):[center(3.6,2.35)],
      tune?{label:'頭のなぎ払い'}:{});
    case 'headLift':{
      const start=center(2.15*reach,1.12*reach), end=center(6.25*reach,1.12*reach);
      const lane={...start,kind:'lane',endX:end.x,endZ:end.z};
      return plan(native.headLift.impact/speed,.26/speed,43,[lane]);
    }
    case 'rearKick': return plan(native.rearKick.impact/speed,.24/speed,35,
      [center(-2.6*reach,1.40*reach,-.74*reach),center(-2.6*reach,1.40*reach,.74*reach)]);
    case 'leapSlam': return plan(native.leapSlam.impact/speed,.25/speed,48,[center(0,4.45*reach)]);
    case 'shockFan':{
      const beat=native.shockFan.beat/speed;
      const pulse=beat*.88;
      const areas=[4.65,7.75,10.85].map((line,i)=>({...center(line*reach,(1.76+i*.21)*reach),
        from:beat*i,until:beat*i+pulse}));
      return plan(native.shockFan.impact/speed,beat*2+pulse,37,areas);
    }
    case 'sideCheck': return plan(native.sideCheck.impact/speed,.26/speed,34,
      [center(.55,1.86*reach,2.42*reach*attackSide)],{side:attackSide});
    case 'cprep':{
      const jump=charge?.pounce;
      const desired=jump ? charge.dashSpeed*jump*.82 : Math.min(25,Math.max(9,distance+5));
      // Stop the warning lane and the actual charge at the same arena boundary.
      const dot=boss.x*x+boss.z*z;
      const boundary=-dot+Math.sqrt(Math.max(0,dot*dot+47*47-boss.x*boss.x-boss.z*boss.z));
      const length=Math.max(0,Math.min(desired,boundary));
      const duration=jump||Math.max(.82,length/((charge?.dashSpeed||14)*speed));
      const lane={kind:'lane',x:boss.x,z:boss.z,endX:boss.x+x*length,endZ:boss.z+z*length,radius:1.85};
      const damage=id==='stag_beetle'?36:id==='forest_rabbit'?32:charge?.damage||42;
      const label=id==='stag_beetle'?'飛行突進':jump?'飛びかかり':LABELS[action];
      return plan(native.cprep.dur*(charge?.windup||1)/speed,duration,damage,[lane],{label,recovery:native.brake.dur/speed});
    }
    case 'airDive':{
      // 始めた時にハンターがいた場所へ落ちる。頭が円の真ん中に来る所へ降りる
      const spot=atPlayer(3.1), edge=Math.hypot(spot.x,spot.z);
      if(edge>44){spot.x*=44/edge;spot.z*=44/edge}
      return plan(native.airDive.slam/speed,.22,44,[spot],
        {fromX:boss.x,fromZ:boss.z,landX:spot.x-x*1.9,landZ:spot.z-z*1.9});
    }
    case 'poison': return plan(.87,3.38,6,[atPlayer(2.8)],{kind:'poison',interval:.68});
    case 'sporeCast': return plan(.87,3.38,6,[-4,0,4].map(offset=>atPlayer(1.88,offset)),{kind:'poison',interval:.68});
    case 'capSlam': return plan(native.capSlam.slam/speed,.25,47,[center(0,slamRadius)]);
    case 'crocBite': return plan(native.crocBite.hit[0]/speed,.20,43,[center(4.7,1.48)]);
    case 'crocSweep': return plan(native.crocSweep.hit[0]/speed,.32,35,
      [center(-2.25,1.35,-1.65),center(-2.9,1.48),center(-2.25,1.35,1.65)]);
    default: throw new Error('Unknown boss attack: '+action);
  }
}
