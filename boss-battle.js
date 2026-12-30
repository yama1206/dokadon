const HOST = 'p1';
const HUNTER_RADIUS = .4;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

// 仲間の姿勢（party-look.js）。決まった長さの整数の列だけを通す
export const POSE_LENGTH=62;
export const validPose=pose=>Array.isArray(pose)&&pose.length===POSE_LENGTH&&pose.every(n=>Number.isInteger(n)&&Math.abs(n)<=10000);

export function activeAttackArea(area,elapsed){
  return elapsed>=(area.from??0)&&elapsed<(area.until??Infinity);
}

// 当たりが動く攻撃（直線・広がる輪）が、どこまで進んだか。from と until があれば、その間だけで進む
export function areaProgress(area,elapsed,active){
  const timed=area.until!==undefined;
  const start=timed?area.from??0:0, length=timed?area.until-start:active;
  return clamp((elapsed-start)/length,0,1);
}

export function attackAreaContains(area, x, z, progress, hunterRadius = HUNTER_RADIUS) {
  if(area.kind==='ring'){
    const front=area.inner+(area.radius-area.inner)*progress;
    return Math.abs(Math.hypot(x-area.x,z-area.z)-front)<=area.width+hunterRadius;
  }
  const traveling = area.kind === 'lane';
  const cx = traveling ? area.x + (area.endX-area.x)*progress : area.x;
  const cz = traveling ? area.z + (area.endZ-area.z)*progress : area.z;
  return Math.hypot(x-cx,z-cz) <= area.radius+hunterRadius;
}

export class MockBattleBus {
  constructor() { this.endpoints = new Map(); }

  connect(id) {
    const listeners = new Set();
    this.endpoints.set(id,listeners);
    return {
      id,
      onMessage: fn => { listeners.add(fn); return () => listeners.delete(fn); },
      send: message => {
        for (const [peer, handlers] of this.endpoints) {
          if (peer===id) continue;
          for (const handler of handlers) handler(id,structuredClone(message));
        }
      },
      onLeave: () => {},
      onDisconnect: () => {},
    };
  }
}

export class BossAuthority {
  constructor(transport, onStrike) {
    if (transport.id!==HOST) throw new Error('Only the room host can run the boss authority');
    this.transport=transport;
    this.players=new Map();
    this.playerSequences=new Map();
    this.strikeTimes=new Map();
    this.limit=49; // 中心からどこまで動けるか（広いマップでは大きくする）
    this.clock=0;
    this.serial=0;
    this.sequence=0;
    this.phase='idle';
    this.attack=null;
    transport.onMessage((from,message)=>{
      if(message?.type==='player'){
        const p=message.player,seq=message.sequence;
        if(!p||![p.x,p.z,p.hp,p.yaw].every(Number.isFinite))return;
        if(Number.isSafeInteger(seq)){
          if(seq<=(this.playerSequences.get(from)??0))return;
          this.playerSequences.set(from,seq);
        }else if(this.playerSequences.has(from))return;
        this.updatePlayer(from,p);
      }
      if(message?.type==='strike'){
        if(!this.players.has(from) || !Number.isFinite(message.damage) || message.damage<=0 || message.damage>2500) return;
        if(this.clock-(this.strikeTimes.get(from)??-Infinity)<.16)return;
        if(onStrike(from,message))this.strikeTimes.set(from,this.clock);
      }
    });
    transport.onLeave(id=>{this.players.delete(id);this.strikeTimes.delete(id);this.playerSequences.delete(id)});
  }

  updatePlayer(id,player) {
    if(!player||![player.x,player.z,player.hp,player.yaw].every(Number.isFinite))return;
    this.players.set(id,{id,x:clamp(player.x,-this.limit,this.limit),z:clamp(player.z,-this.limit,this.limit),hp:clamp(player.hp,0,150),
      yaw:player.yaw,dead:player.hp<=0,...(Number.isInteger(player.ail)&&player.ail>0&&player.ail<1024?{ail:player.ail}:{}),
      ...(/^p[1-5]$/.test(player.aid)&&player.aid!==id?{aid:player.aid}:{}), // 助け起こしている相手
      ...(validPose(player.pose)?{pose:player.pose}:{})});
  }

  target(x,z,locked=true) {
    if(locked&&this.attack)return this.attack.target;
    const live=[...this.players.values()].filter(player=>!player.dead);
    return live.sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z)||a.id.localeCompare(b.id))[0];
  }

  start(attack,target) {
    if(this.attack||!target)return false;
    const {pose,...spot}=target;
    this.attack={...attack,id:++this.serial,targetPlayerId:target.id,target:spot,at:this.clock};
    this.phase='telegraph';
    return true;
  }

  cancel() { this.attack=null;this.phase='idle'; }

  step(dt) {
    this.clock+=dt;
    const attack=this.attack;
    if(!attack)return;
    const time=this.clock-attack.at;
    if(time>=attack.windup+attack.active+attack.recovery){this.cancel();return;}
    this.phase=time<attack.windup?'telegraph':time<attack.windup+attack.active?'attack':'recovery';
  }

  snapshot(boss) {
    const attack=this.attack && {...this.attack, elapsed:this.clock-this.attack.at};
    return {type:'snapshot',sequence:++this.sequence,phase:this.phase,attack,boss,players:[...this.players.values()]};
  }
}

export class LocalBattlePlayer {
  constructor(transport,{state,hit,escaping=()=>null,escaped,pose=()=>null,onSnapshot=()=>{}}) {
    this.transport=transport;
    this.state=state;
    this.pose=pose;
    this.hit=hit;
    this.escaping=escaping;this.escaped=escaped; // ぎりぎり回避：回避を始めた場所（なければ null）と、そこに攻撃が来た時の知らせ
    this.onSnapshot=onSnapshot;
    this.lastSequence=0;
    this.controlSequence=null;
    this.stateSequence=0;this.lastReliableState=0;this.lastHp=null;
    this.lastHit=null;
    this.snapshot=null;
    transport.onMessage((from,message)=>{if(from===HOST&&message?.type==='snapshot')this.receive(message)});
  }

  sendState(options) {
    const pose=this.pose(),player={...this.state(),...(pose?{pose}:{})},sequence=++this.stateSequence;
    // Keep initial, health-changing and periodic recovery states reliable.
    if(!options?.latestOnly||player.hp!==this.lastHp||sequence-this.lastReliableState>=20){
      options=undefined;this.lastReliableState=sequence;this.lastHp=player.hp;
    }
    this.transport.send({type:'player',sequence,player},options);
  }

  receive(snapshot) {
    if(!Number.isSafeInteger(snapshot.sequence)||snapshot.sequence<=this.lastSequence)return;
    if(snapshot.fast){
      if(!Number.isSafeInteger(snapshot.controlSequence)||snapshot.controlSequence!==this.controlSequence)return;
    }else if(Number.isSafeInteger(snapshot.controlSequence)){
      if(this.controlSequence!==null&&snapshot.controlSequence<this.controlSequence)return;
      this.controlSequence=snapshot.controlSequence;
    }
    this.lastSequence=snapshot.sequence;
    this.snapshot=snapshot;
    this.onSnapshot(snapshot);
    const attack=snapshot.attack;
    if(!attack||snapshot.phase!=='attack')return;
    const elapsed=attack.elapsed-attack.windup;
    const key=attack.id+':'+(attack.interval?Math.floor(elapsed/attack.interval):0);
    if(key===this.lastHit)return;
    const {x,z,hp}=this.state();
    const area=attack.areas.find(part=>activeAttackArea(part,elapsed)&&attackAreaContains(part,x,z,areaProgress(part,elapsed,attack.active)));
    const spot=attack.damage>0&&attack.kind!=='poison'?this.escaping():null;
    if(spot&&!area&&attack.areas.some(part=>activeAttackArea(part,elapsed)&&attackAreaContains(part,spot.x,spot.z,areaProgress(part,elapsed,attack.active))))this.escaped(attack);
    if(hp>0&&area&&this.hit(attack,area,areaProgress(area,elapsed,attack.active))){
      this.lastHit=key;
      if(this.transport.id!==HOST)this.sendState();
    }
  }
}
