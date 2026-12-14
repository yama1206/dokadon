// Visual-only interpolation buffer. Gameplay always consumes the newest authoritative frame.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const mix=(a,b,t)=>a+(b-a)*t;
const angle=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
function blend(a,b,t){return {...b,x:mix(a.x,b.x,t),z:mix(a.z,b.z,t),yaw:angle(a.yaw,b.yaw,t),...(Number.isFinite(a.y)&&Number.isFinite(b.y)?{y:mix(a.y,b.y,t)}:{})}}
export class VisualSnapshots {
 constructor(){this.frames=[];this.round=null;this.offset=null;this.last=null;this.jitter=0;this.interval=50}
 clear(){this.frames=[];this.round=null;this.offset=null;this.last=null;this.jitter=0;this.interval=50}
 push(frame,arrival){
  if(!Number.isFinite(arrival)||!frame?.boss)return;
  if(frame.boss.round!==this.round){this.clear();this.round=frame.boss.round}
  if(this.last&&frame.sequence<=this.last.sequence)return;
  const remote=Number.isFinite(frame.sentAt)?frame.sentAt:arrival;
  const offset=arrival-remote;
  if(this.last){
   const gap=remote-this.last.remote;
   if(gap>=10&&gap<=250){
    this.interval=this.interval*.85+gap*.15;
    this.jitter=this.jitter*.85+Math.abs(arrival-this.last.arrival-gap)*.15;
   }
  }
  // Slowly follow clock drift, quickly adopt a lower observed transit delay.
  this.offset=this.offset===null?offset:Math.min(offset,this.offset+1);
  const time=Math.max(remote+this.offset,this.last?this.last.time+.01:-Infinity);
  const entry={frame,arrival,remote,time,sequence:frame.sequence};
  this.frames.push(entry);this.last=entry;
  while(this.frames.length>12||this.frames.length>2&&arrival-this.frames[0].arrival>700)this.frames.shift();
 }
 get delay(){return clamp(this.interval+this.jitter*1.5,40,100)}
 sample(now){
  const frames=this.frames;if(!frames.length)return null;
  const at=now-this.delay;
  let i=frames.findIndex(f=>f.time>=at);
  if(i===-1)return frames.at(-1).frame;
  if(i===0)return frames[0].frame;
  const a=frames[i-1],b=frames[i],t=clamp((at-a.time)/(b.time-a.time),0,1);
  const previous=new Map(a.frame.players.map(p=>[p.id,p]));
  const players=b.frame.players.map(p=>{const q=previous.get(p.id);return q&&q.dead===p.dead&&Math.hypot(q.x-p.x,q.z-p.z)<=3?blend(q,p,t):p});
  const x=a.frame.boss,y=b.frame.boss;
  const boss=x.dead===y.dead&&Math.hypot(x.x-y.x,x.z-y.z)<=3?blend(x,y,t):y;
  return {...b.frame,boss,players};
 }
}
export class FrameQuality {
 constructor(initial,min=.7){this.max=initial;this.min=Math.min(initial,min);this.ratio=initial;this.bad=0;this.good=0}
 sample(fps,frame95){
  if(fps<48||frame95>30){this.bad++;this.good=0}
  else if(fps>=57&&frame95<=22){this.good++;this.bad=0}
  else{this.bad=0;this.good=0}
  if(this.bad>=3){this.bad=0;this.ratio=Math.max(this.min,Math.round((this.ratio-.15)*100)/100)}
  if(this.good>=12){this.good=0;this.ratio=Math.min(this.max,Math.round((this.ratio+.1)*100)/100)}
  return this.ratio;
 }
}
