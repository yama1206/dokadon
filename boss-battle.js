const HOST = 'p1';
const HUNTER_RADIUS = .4;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export function activeAttackArea(area,elapsed){
  return elapsed>=(area.from??0)&&elapsed<(area.until??Infinity);
}

export function attackAreaContains(area, x, z, progress, hunterRadius = HUNTER_RADIUS) {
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
  constructor(transport, onStrike, {playerLimit=49,targetLimit=Infinity}={}) {
    if (transport.id!==HOST) throw new Error('Only the room host can run the boss authority');
    this.transport=transport;
    this.players=new Map();
    this.playerLimit=playerLimit;
    this.targetLimit=targetLimit;
    this.strikeTimes=new Map();
    this.clock=0;
    this.serial=0;
    this.sequence=0;
    this.phase='idle';
    this.attack=null;
    transport.onMessage((from,message)=>{
      if(message?.type==='player') this.updatePlayer(from,message.player);
      if(message?.type==='strike'){
        if(!this.players.has(from) || !Number.isFinite(message.damage) || message.damage<=0 || message.damage>1200) return;
        if(this.clock-(this.strikeTimes.get(from)??-Infinity)<.16)return;
        if(onStrike(from,message))this.strikeTimes.set(from,this.clock);
      }
    });
    transport.onLeave(id=>{this.players.delete(id);this.strikeTimes.delete(id)});
  }

  updatePlayer(id,player) {
    if(!player||![player.x,player.z,player.hp,player.yaw].every(Number.isFinite))return;
    this.players.set(id,{id,x:clamp(player.x,-this.playerLimit,this.playerLimit),z:clamp(player.z,-this.playerLimit,this.playerLimit),hp:clamp(player.hp,0,150),
      yaw:player.yaw,dead:player.hp<=0});
  }

  target(x,z,locked=true) {
    if(locked&&this.attack)return this.attack.target;
    const live=[...this.players.values()].filter(player=>!player.dead&&Math.hypot(player.x,player.z)<=this.targetLimit);
    return live.sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z)||a.id.localeCompare(b.id))[0];
  }

  start(attack,target) {
    if(this.attack||!target)return false;
    this.attack={...attack,id:++this.serial,targetPlayerId:target.id,target:{...target},at:this.clock};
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
  constructor(transport,{state,hit,onSnapshot=()=>{}}) {
    this.transport=transport;
    this.state=state;
    this.hit=hit;
    this.onSnapshot=onSnapshot;
    this.lastSequence=0;
    this.lastHit=null;
    this.snapshot=null;
    transport.onMessage((from,message)=>{if(from===HOST&&message?.type==='snapshot')this.receive(message)});
  }

  sendState() { this.transport.send({type:'player',player:this.state()}); }

  receive(snapshot) {
    if(snapshot.sequence<=this.lastSequence)return;
    this.lastSequence=snapshot.sequence;
    this.snapshot=snapshot;
    this.onSnapshot(snapshot);
    const attack=snapshot.attack;
    if(!attack||snapshot.phase!=='attack')return;
    const elapsed=attack.elapsed-attack.windup;
    const key=attack.id+':'+(attack.interval?Math.floor(elapsed/attack.interval):0);
    if(key===this.lastHit)return;
    const {x,z,hp}=this.state();
    const progress=clamp(elapsed/attack.active,0,1);
    const area=attack.areas.find(part=>activeAttackArea(part,elapsed)&&attackAreaContains(part,x,z,progress));
    if(hp>0&&area&&this.hit(attack,area,progress)){
      this.lastHit=key;
      if(this.transport.id!==HOST)this.sendState();
    }
  }
}
