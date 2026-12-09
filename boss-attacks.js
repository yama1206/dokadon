const LABELS={
  roar:'咆哮',stomp:'踏みつけ',butt:'振りかぶり攻撃',cprep:'突進',
  poison:'毒の沼',sporeCast:'毒胞子',capSlam:'飛び上がり踏みつけ',
  crocBite:'噛みつき',crocSweep:'尻尾なぎ払い',
};

export function isBossAttack(action){ return Object.hasOwn(LABELS,action); }

export function bossAttackPlan(action,id,boss,player,native,charge,slamRadius) {
  const dx=player.x-boss.x,dz=player.z-boss.z, distance=Math.hypot(dx,dz);
  const yaw=distance>.001?Math.atan2(dx,dz):boss.yaw;
  const x=Math.sin(yaw), z=Math.cos(yaw);
  const facing=action==='crocSweep'?boss.yaw:yaw;
  const speed=boss.rage?1.2:1;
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
    return {attackId:action,label:LABELS[action],yaw:facing,animationSpeed:speed,kind:'down',windup,active,recovery,damage,areas,...extra};
  };
  switch(action){
    case 'roar': return plan(native.roar.shout/speed,.23,0,[center(0,9.2)],{kind:'roar'});
    case 'stomp': return plan(native.stomp.slam/speed,.22,authored?32:35,[center(2.4,3.75)]);
    case 'butt': return plan(native.butt.hit[0]/speed,.22,authored?34:30,[center(3.6,2.35)]);
    case 'cprep':{
      const jump=charge?.pounce;
      const length=jump ? charge.dashSpeed*jump*.82 : Math.min(25,Math.max(9,distance+5));
      const duration=jump||Math.max(.82,length/((charge?.dashSpeed||14)*speed));
      const lane={kind:'lane',x:boss.x,z:boss.z,endX:boss.x+x*length,endZ:boss.z+z*length,radius:1.85};
      const damage=id==='stag_beetle'?36:id==='forest_rabbit'?32:charge?.damage||42;
      const label=id==='stag_beetle'?'飛行突進':jump?'飛びかかり':LABELS[action];
      return plan(native.cprep.dur*(charge?.windup||1)/speed,duration,damage,[lane],{label,recovery:native.brake.dur/speed});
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
