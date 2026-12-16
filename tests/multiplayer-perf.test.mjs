// Run from the repository root: node tests/multiplayer-perf.test.mjs
import {readFile} from 'node:fs/promises';
const load=async(path,names,...args)=>{
 const src=(await readFile(new URL('../'+path,import.meta.url),'utf8')).replace(/^export /gm,'');
 return new Function(...(args.length?['performance']:[]),src+'\nreturn {'+names+'}')( ...args );
};
const {BossAuthority,LocalBattlePlayer}=await load('boss-battle.js','BossAuthority,LocalBattlePlayer');
const {VisualSnapshots,FrameQuality}=await load('multiplayer-perf.js','VisualSnapshots,FrameQuality');
const peerTools=await load('peer-battle.js','sendPeer,readPeer,installFast,sampleLinks',{now:()=>0});

function verify(BossAuthority,LocalBattlePlayer,VisualSnapshots,FrameQuality,peerTools){
 const check=(ok,label)=>{if(!ok)throw new Error(label)};
 const results=[];
 const frame=(sequence,sentAt,x,round=0)=>({type:'snapshot',sequence,sentAt,boss:{round,x,z:0,y:0,yaw:0,dead:false},players:[]});
 const v=new VisualSnapshots();
 v.push(frame(1,100,0),200);v.push(frame(2,150,1),250);v.push(frame(3,200,2),300);
 check(Math.abs(v.sample(325).boss.x-1.5)<.001,'interpolation midpoint');
 v.push(frame(2,150,100),305);check(v.sample(500).boss.x===2,'stale visual packet');
 v.push(frame(4,250,20,1),350);check(v.sample(350).boss.x===20,'round reset');
 results.push('visual interpolation, stale rejection, round reset');
 const q=new FrameQuality(1.5);for(let i=0;i<3;i++)q.sample(40,35);check(q.ratio===1.35,'scale down');
 for(let i=0;i<12;i++)q.sample(60,17);check(q.ratio===1.45,'recover slowly');
 for(let i=0;i<100;i++)q.sample(20,100);check(q.ratio===.7,'minimum render scale');
 results.push('resolution hysteresis and minimum');
 let hostReceive;const host=new BossAuthority({id:'p1',onMessage:f=>hostReceive=f,onLeave(){}},()=>true);
 const state=(sequence,x)=>({type:'player',sequence,player:{x,z:0,yaw:0,hp:100}});
 hostReceive('p2',state(5,5));hostReceive('p2',state(4,4));check(host.players.get('p2').x===5,'old movement rejected');
 let hp=100,sent=[];
 const sender=new LocalBattlePlayer({id:'p2',onMessage(){},send:(m,o)=>sent.push([m,o])},{state:()=>({x:0,z:0,yaw:0,hp}),hit:()=>true});
 sender.sendState({latestOnly:true,fast:true});sender.sendState({latestOnly:true,fast:true});hp=80;sender.sendState({latestOnly:true,fast:true});
 check(!sent[0][1]&&sent[1][1].fast&&!sent[2][1],'health state reliability');
 results.push('player sequence and HP priority');
 const pose=Array(62).fill(3);
 host.updatePlayer('p3',{x:1,z:1,yaw:0,hp:100,pose});check(host.players.get('p3').pose===pose,'pose shared');
 host.start({windup:1,active:1,recovery:1,areas:[]},host.players.get('p3'));check(!host.attack.target.pose,'pose not repeated in attacks');host.cancel();
 for(const bad of [pose.slice(1),[...pose.slice(1),NaN],[...pose.slice(1),1e9],'x']){host.updatePlayer('p3',{x:1,z:1,yaw:0,hp:100,pose:bad});check(!host.players.get('p3').pose,'bad pose dropped')}
 results.push('hunter poses validated and shared');
 // 3 guests + host, deterministic 50ms cadence, 100ms nominal RTT,
 // 0-80ms extra jitter, 3% loss on the disposable stream; reliable delivery ordered.
 const attack={id:1,windup:.5,active:.5,elapsed:.5,areas:[{kind:'circle',x:0,z:0,radius:2}]};
 let discarded=0;
 for(let n=0;n<3;n++){
  const queue=[];let ordered=0,epoch=0,lastPhase='',hits=0,accepted=[],seed=147+n*99;
  const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
  const lp=new LocalBattlePlayer({id:'p'+(n+2),onMessage(){},send(){}},{state:()=>({x:0,z:0,hp:100,yaw:0}),hit:()=>{hits++;return true},onSnapshot:f=>accepted.push(f)});
  for(let i=1;i<=90;i++){
   const phase=i<20?'idle':i<30?'telegraph':i<40?'attack':i<50?'recovery':'idle';
   const critical=phase!==lastPhase;if(critical){epoch=i;lastPhase=phase}
   const reliable=critical||phase==='attack'||i%20===0;
   const msg={...frame(i,i*50,i*.1),phase,controlSequence:epoch,attack:phase==='attack'?{...attack,elapsed:.5+(i-30)*.05}:null,fast:!reliable};
   if(!reliable&&random()<.03){discarded++;continue}
   let at=i*50+50+Math.floor(random()*80);
   if(reliable){at=Math.max(at,ordered+1);ordered=at}
   queue.push({at,msg});
  }
  queue.sort((a,b)=>a.at-b.at);for(const packet of queue)lp.receive(packet.msg);
  check(hits===1,'single hit guest '+n);
  check(accepted.every((f,i)=>i===0||f.sequence>accepted[i-1].sequence),'monotonic guest '+n);
  check([1,20,30,40,50].every(i=>accepted.some(f=>f.sequence===i)),'reliable phase boundaries guest '+n);
 }
 results.push('4-player synthetic jitter/loss/reordering, all phase changes and one hit per guest; disposable drops '+discarded);
 // New fast stream: fake channel verifies routing and fallback, not actual WebRTC.
 const {sendPeer,readPeer,installFast,sampleLinks}=peerTools;
 const reliable=[],fast=[],events={};const dc={readyState:'open',bufferedAmount:0,addEventListener:(name,handler)=>events[name]=handler,send:m=>fast.push(JSON.parse(m))};
 const conn={open:true,dataChannel:{id:0,bufferedAmount:0},peerConnection:{createDataChannel:(label,o)=>{check(o.negotiated&&!o.ordered&&o.maxRetransmits===0,'channel flags');return dc}},send:m=>reliable.push(m)};
 check(installFast(conn,'player',()=>{}),'install');
 readPeer(conn,{type:'net-fast-ready'},()=>{});
 const first={...frame(1,0,0),controlSequence:1};
 sendPeer(conn,first,{latestOnly:true,fast:true});check(reliable.at(-1)===first,'first baseline reliable');
 sendPeer(conn,{...first,sequence:2},{latestOnly:true,fast:true});check(fast.length===1,'fast movement');
 sendPeer(conn,{...first,sequence:3,controlSequence:3},{latestOnly:true,fast:true});check(reliable.at(-1).sequence===3,'new epoch reliable');
 dc.bufferedAmount=20000;check(!sendPeer(conn,{...first,sequence:4,controlSequence:3},{latestOnly:true,fast:true}),'congestion skip');
 check(sendPeer(conn,{type:'strike'}),'strike reliable');
 events.close();sendPeer(conn,{type:'player',sequence:5},{latestOnly:true,fast:true});check(reliable.at(-1).sequence===5,'fallback');
 check(sampleLinks([['p2',conn]])[0].skipped===1,'skip metric');
 results.push('fast channel handshake, baseline, congestion, critical send and fallback');
 return results;
}

for(const result of verify(BossAuthority,LocalBattlePlayer,VisualSnapshots,FrameQuality,peerTools))console.log('PASS '+result);
