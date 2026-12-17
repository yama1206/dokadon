const PROTOCOL = 3; // 狩り場の形や送る中身を変えたら上げる（違う版どうしはつながらない）
// Low-latency state channel is enabled by default; netfast=0 selects reliable-only mode.
const fastEnabled=()=>new URLSearchParams(location.search).get('netfast')!=='0';
const PREFIX = 'dokadon3d-room-';
const PEER_LIBS = [
  'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js',
  'https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js',
];

export async function peerLibrary() {
  if(window.Peer)return window.Peer;
  for(const url of PEER_LIBS){
    await new Promise(resolve=>{
      const script=document.createElement('script');
      const timeout=setTimeout(()=>{script.remove();resolve()},8000);
      script.src=url;script.onload=script.onerror=()=>{clearTimeout(timeout);resolve()};
      document.head.append(script);
    });
    if(window.Peer)return window.Peer;
  }
  throw new Error('通信ライブラリを読み込めませんでした。');
}

export function opening(peer) {
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(new Error('接続の仲介サーバーに接続できません。')),12000);
    peer.once('open',()=>{clearTimeout(timeout);resolve()});
    peer.once('error',()=>{clearTimeout(timeout);reject(new Error('接続の仲介サーバーでエラーが発生しました。'))});
  });
}

// Routine position snapshots are disposable BEFORE enqueueing, but reliable
// control messages (attack phases, strikes, ready/departure) are never skipped.
const metrics=new WeakMap();
const now=()=>performance.now();
function linkMetrics(conn){
  let m=metrics.get(conn);
  if(!m){m={sent:0,received:0,skipped:0,rtt:null,jitter:null,lastRtt:null,lastPong:-Infinity,lastPing:-Infinity,pingId:0,pending:null,fast:null,remoteReady:false,fastSent:0,controlSequence:null,lastKeyframe:-Infinity};metrics.set(conn,m)}
  return m;
}
function queued(conn){return (conn.dataChannel?.bufferedAmount||0)}
function fastReady(m){return m.remoteReady&&m.fast?.readyState==='open'}
function installFast(conn,allowed,deliver){
  const m=linkMetrics(conn);
  try{
    const id=42;if(conn.dataChannel?.id===id||!conn.peerConnection?.createDataChannel)return false;
    const dc=conn.peerConnection.createDataChannel('dokadon-state-v1',{negotiated:true,id,ordered:false,maxRetransmits:0});
    m.fast=dc;
    const ready=()=>{if(conn.open)sendPeer(conn,{type:'net-fast-ready'})};
    dc.addEventListener('open',ready);
    dc.addEventListener('message',event=>{
      try{
        if(typeof event.data!=='string'||event.data.length>16384)return;
        const data=JSON.parse(event.data);
        if(data?.type!==allowed)return;
        if(!Number.isSafeInteger(data.sequence))return;
        m.received++;deliver({...data,fast:true});
      }catch{}
    });
    const close=()=>{m.remoteReady=false;if(m.fast===dc)m.fast=null;if(conn.open)sendPeer(conn,{type:'net-fast-close'})};
    dc.addEventListener('close',close);dc.addEventListener('error',close);
    if(dc.readyState==='open')ready();
    return true;
  }catch{return false}
}
function sendPeer(conn,message,options){
  if(!conn.open)return false;
  const m=linkMetrics(conn),snapshot=message.type==='snapshot';
  // New peers and each new authoritative phase need a reliable baseline.
  const baseline=snapshot&&(m.controlSequence!==message.controlSequence||now()-m.lastKeyframe>=1000);
  if(!baseline&&options?.fast&&options?.latestOnly&&fastReady(m)&&
     (snapshot||message.type==='player')){
    if(m.fast.bufferedAmount>16384){m.skipped++;return false}
    const payload=JSON.stringify(message);
    if(payload.length<=16384){
      try{m.fast.send(payload);m.sent++;m.fastSent++;return true}catch{m.remoteReady=false}
    }
  }
  if(!baseline&&options?.latestOnly&&((conn.bufferSize||0)>0||queued(conn)>16384)){m.skipped++;return false}
  conn.send(message);m.sent++;
  if(snapshot){m.controlSequence=message.controlSequence;m.lastKeyframe=now()}
  return true;
}
function readPeer(conn,message,deliver){
  const m=linkMetrics(conn);m.received++;
  if(message?.type==='net-fast-ready'){m.remoteReady=true;return}
  if(message?.type==='net-fast-close'){m.remoteReady=false;return}
  if(message?.type==='net-ping'){
    if(Number.isSafeInteger(message.id)&&conn.open)sendPeer(conn,{type:'net-pong',id:message.id},{latestOnly:true});
    return;
  }
  if(message?.type==='net-pong'){
    if(m.pending?.id===message.id){
      const rtt=Math.max(0,now()-m.pending.at);
      if(rtt<=10000){
        m.rtt=m.rtt===null?rtt:m.rtt*.8+rtt*.2;
        if(m.lastRtt!==null){const d=Math.abs(rtt-m.lastRtt);m.jitter=m.jitter===null?d:m.jitter*.8+d*.2}
        m.lastRtt=rtt;m.lastPong=now();
      }
      m.pending=null;
    }
    return;
  }
  deliver(message);
}
function sampleLinks(links){
  const t=now(),out=[];
  for(const [id,conn] of links){
    if(!conn.open)continue;
    const m=linkMetrics(conn);
    if(m.pending&&t-m.pending.at>5000)m.pending=null;
    if(!m.pending&&t-m.lastPing>=1000){
      m.lastPing=t;const pingId=++m.pingId;
      if(sendPeer(conn,{type:'net-ping',id:pingId},{latestOnly:true}))m.pending={id:pingId,at:t};
    }
    out.push({id,rtt:t-m.lastPong>5000?null:m.rtt,jitter:t-m.lastPong>5000?null:m.jitter,queuedBytes:queued(conn)+(m.fast?.bufferedAmount||0),queuedMessages:conn.bufferSize||0,sent:m.sent,received:m.received,skipped:m.skipped,fast:!!fastReady(m),fastSent:m.fastSent});
  }
  return out;
}

function endpoint(id,send,getNetworkStats=()=>[]) {
  const messages=new Set(), left=new Set(), disconnected=new Set();
  return {
    id,send,getNetworkStats,
    onMessage: fn=>{messages.add(fn);return ()=>messages.delete(fn)},
    onLeave: fn=>{left.add(fn);return ()=>left.delete(fn)},
    onDisconnect: fn=>{disconnected.add(fn);return ()=>disconnected.delete(fn)},
    message: (sender,value)=>{for(const fn of messages)fn(sender,value)},
    leave: sender=>{for(const fn of left)fn(sender)},
    disconnect: ()=>{for(const fn of disconnected)fn()},
  };
}

async function hostRoom(Peer,bossId,fixedCode) {
  const code=/^[0-9]{6}$/.test(fixedCode||'')?fixedCode:String(crypto.getRandomValues(new Uint32Array(1))[0]%1_000_000).padStart(6,'0');
  const peer=new Peer(PREFIX+code,{debug:0});
  try{await opening(peer)}catch(error){peer.destroy();throw error}
  const links=new Map();
  const transport=endpoint('p1',(message,options)=>{for(const conn of links.values())sendPeer(conn,message,options)},()=>sampleLinks(links));
  peer.on('connection',conn=>{
    conn.on('open',()=>{
      const id=['p2','p3','p4','p5'].find(candidate=>!links.has(candidate));
      if(conn.metadata?.version!==PROTOCOL||!id){
        conn.send({type:'rejected',reason:id?'ゲームのバージョンが異なります。':'部屋が満員です。'});
        setTimeout(()=>conn.close(),300);
        return;
      }
      links.set(id,conn);
      const remove=()=>{
        if(links.get(id)!==conn)return;
        links.delete(id);transport.leave(id);
      };
      conn.on('data',message=>readPeer(conn,message,value=>transport.message(id,value)));
      conn.on('close',remove);conn.on('error',remove);
      const fastState=fastEnabled()&&bossId!=='village'&&conn.metadata?.fastState===1;
      conn.send({type:'welcome',id,bossId,version:PROTOCOL,fastState:fastState?1:0});
      if(fastState)installFast(conn,'player',value=>transport.message(id,value));
    });
  });
  return {transport,bossId,code,close:()=>peer.destroy()};
}

async function guestRoom(Peer,code) {
  if(!/^[0-9]{6}$/.test(code))throw new Error('部屋コードは数字6桁です。');
  const peer=new Peer({debug:0});
  try{
    await opening(peer);
    const conn=peer.connect(PREFIX+code,{reliable:true,serialization:'json',metadata:{version:PROTOCOL,fastState:fastEnabled()?1:0}});
    return await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error('部屋に接続できません。コードとホストの状態を確認してください。')),15000);
      let transport;
      const fail=message=>{clearTimeout(timer);if(transport)transport.disconnect();else reject(new Error(message))};
      peer.on('error',()=>fail('部屋が見つからないか、通信が切断されました。'));
      conn.on('error',()=>fail('ホストに接続できませんでした。'));
      conn.on('close',()=>fail('ホストとの接続が切断されました。'));
      conn.on('data',message=>{
        if(transport){readPeer(conn,message,value=>transport.message('p1',value));return}
        if(message?.type==='rejected'){fail(message.reason);return}
        if(message?.type!=='welcome'||message.version!==PROTOCOL||!/^p[2-5]$/.test(message.id))return;
        clearTimeout(timer);
        transport=endpoint(message.id,(data,options)=>sendPeer(conn,data,options),()=>sampleLinks([['p1',conn]]));
        if(fastEnabled()&&message.fastState===1)installFast(conn,'snapshot',value=>transport.message('p1',value));
        resolve({transport,bossId:message.bossId,code,close:()=>peer.destroy()});
      });
    });
  }catch(error){peer.destroy();throw error}
}

export async function createPeerRoom(mode,code,bossId,{retry=0}={}) {
  if(mode==='lhost'||mode==='lguest')return localRoom(mode,code,bossId,retry);
  const Peer=await peerLibrary();
  // 村と狩り場を行き来するときは、相手の準備ができるまで少し待ってつなぎ直す
  const until=Date.now()+retry*1000;
  for(;;){
    try{return mode==='host'?await hostRoom(Peer,bossId,code):await guestRoom(Peer,code)}
    catch(error){if(Date.now()>until)throw error;await new Promise(r=>setTimeout(r,1500))}
  }
}

// 同じブラウザの別タブどうしで試すための部屋（BroadcastChannel）
function localRoom(mode,code,bossId,retry=0) {
  code=/^[0-9]{6}$/.test(code||'')?code:String(Math.floor(Math.random()*1e6)).padStart(6,'0');
  const ch=new BroadcastChannel(PREFIX+code);
  if(mode==='lhost'){
    const members=new Set(),welcomed=new Map();
    const transport=endpoint('p1',data=>ch.postMessage({from:'p1',data}));
    ch.onmessage=({data:m})=>{
      if(m.hello){if(welcomed.has(m.hello)){ch.postMessage({welcome:m.hello,id:welcomed.get(m.hello),bossId});return}const id=['p2','p3','p4','p5'].find(c=>!members.has(c));if(!id)return;members.add(id);welcomed.set(m.hello,id);ch.postMessage({welcome:m.hello,id,bossId});return}
      if(m.bye){members.delete(m.bye);transport.leave(m.bye);return}
      if(m.from&&m.from!=='p1'&&!m.to)transport.message(m.from,m.data);
    };
    addEventListener('pagehide',()=>ch.postMessage({hostgone:true}));
    return Promise.resolve({transport,bossId,code,close:()=>{ch.postMessage({hostgone:true});ch.close()}});
  }
  return new Promise((resolve,reject)=>{
    const nonce=Math.random().toString(36).slice(2);let transport;
    // ホストの読み込みが終わるまで、入れてもらえるよう言い直す
    const call=()=>ch.postMessage({hello:nonce}),again=setInterval(call,500);
    const timer=setTimeout(()=>{clearInterval(again);ch.close();reject(new Error('部屋に接続できません。'))},5000+retry*1000);
    ch.onmessage=({data:m})=>{
      if(m.welcome===nonce){if(transport)return;clearTimeout(timer);clearInterval(again);const id=m.id;transport=endpoint(id,data=>ch.postMessage({from:id,data}));
        addEventListener('pagehide',()=>ch.postMessage({bye:id}));
        resolve({transport,bossId:m.bossId,code,close:()=>{ch.postMessage({bye:id});ch.close()}});return}
      if(!transport)return;
      if(m.hostgone){transport.disconnect();return}
      if(m.from==='p1')transport.message('p1',m.data);
    };
    call();
  });
}
