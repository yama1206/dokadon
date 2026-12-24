// ===== 村の共闘（村がそのまま討伐所） =====
// ホスト(p1)が部屋の状態（受注中の討伐依頼・準備完了）と全員の位置をまとめて配る。
// 全員が準備完了になったら、ホストが出発の合図を出して狩場へ。
import {createPeerRoom} from './peer-battle.js?v=0.138.0';

export function createVillageNet({capture,buildRemote,onChange,toast}){
 let room=null,role=null,me=null,code=null,status='none',sendT=0,error='';
 const state={quest:null,ready:{},players:{}};   // ホストが持つ正本（ゲストは受け取った写し）
 const remotes=new Map();                         // id -> {model,target,loading}
 let myReady=false,departing=false,lastControl=null;

 function url(extra){const q=new URLSearchParams({v:new URL(import.meta.url).searchParams.get('v')||'',...extra});const current=new URLSearchParams(location.search);for(const key of ['netfast','netdebug','quality','sex'])if(current.has(key))q.set(key,current.get(key));return 'hunt3d.html?'+q}
 function remember(){const q=new URLSearchParams(location.search);if(room){q.set('room',role);q.set('code',code)}else{q.delete('room');q.delete('code')}history.replaceState(null,'','?'+q)}

 async function open(r,c){if(room)leave();status='connecting';error='';onChange();
  try{room=await createPeerRoom(r,c,'village',{retry:r==='host'||r==='lhost'?12:25})}
  catch(e){status='none';error=e.message;onChange();toast(e.message);return false}
  role=r;code=room.code;me=room.transport.id;status='in';myReady=false;departing=false;sendT=0;lastControl=null;state.quest=null;state.ready={};state.players={};
  room.transport.onMessage(receive);
  room.transport.onLeave(id=>{delete state.players[id];delete state.ready[id];dropRemote(id);onChange()});
  room.transport.onDisconnect(()=>{if(departing)return;toast('ホストとの接続が切れました。ひとりで続けます。');reset()});
  remember();onChange();toast(isHost()?`部屋を作りました（コード ${code}）`:`部屋 ${code} に入りました`);return true}
 const isHost=()=>role==='host'||role==='lhost';
 function reset(){try{room?.close()}catch{}room=null;role=null;me=null;code=null;status='none';for(const id of [...remotes.keys()])dropRemote(id);state.quest=null;state.ready={};state.players={};remember();onChange()}
 function leave(){reset();toast('部屋を出ました')}
 function dropRemote(id){const r=remotes.get(id);if(r?.model)r.model.dispose();remotes.delete(id)}

 function receive(from,m){if(!m||typeof m!=='object')return;
  if(isHost()){
   if(m.t==='st'&&m.s){const fresh=!state.players[from];state.players[from]=m.s;if(fresh)onChange()}
   else if(m.t==='quest'&&typeof m.enemy==='string'){setQuest(m.enemy,from)}
   else if(m.t==='ready'){state.ready[from]=Boolean(m.on);checkGo();onChange()}
  }else{
   if(m.t==='all'){const before=JSON.stringify([state.quest,state.ready,Object.keys(state.players).sort()]);state.quest=m.quest;state.ready=m.ready||{};state.players=m.players||{};
    myReady=Boolean(state.ready[me]);if(before!==JSON.stringify([state.quest,state.ready,Object.keys(state.players).sort()]))onChange()}
   else if(m.t==='go'&&!departing){departing=true;toast('全員そろいました。出発！');const nextURL=url({mode:role==='lguest'?'lguest':'guest',code,from:'village',enemy:m.enemy});
    setTimeout(()=>{location.href=nextURL},2200)}
   else if(m.t==='toast')toast(m.text)}}

 function setQuest(enemy,by){state.quest=enemy;state.ready={};myReady=false;
  if(isHost())room.transport.send({t:'toast',text:`${by==='p1'||!by?'P1':by.toUpperCase()} が討伐依頼を受注しました`});onChange()}
 function checkGo(){if(!isHost()||departing||!state.quest)return;const ids=[me,...Object.keys(state.players).filter(id=>id!==me)];
  if(ids.every(id=>state.ready[id])){departing=true;room.transport.send({t:'go',enemy:state.quest});toast('全員そろいました。出発！');
   const nextURL=url({mode:role==='lhost'?'lhost':'host',code,from:'village',enemy:state.quest});setTimeout(()=>{location.href=nextURL},900)}}

 function update(dt){if(status!=='in')return;sendT+=dt;
  if(sendT>=0.066-1e-6){sendT=Math.max(0,sendT-0.066);
   const mine=capture();
   if(isHost())state.players[me]=mine;
   const control=isHost()?JSON.stringify([state.quest,state.ready,Object.entries(state.players).map(([id,p])=>[id,p.eq])]):JSON.stringify(mine.eq);
   const options=control===lastControl?{latestOnly:true}:undefined;lastControl=control;
   if(isHost())room.transport.send({t:'all',quest:state.quest,ready:state.ready,players:state.players},options);
   else room.transport.send({t:'st',s:mine},options)}
  // 仲間の姿
  for(const [id,s] of Object.entries(state.players)){if(id===me||!s)continue;let r=remotes.get(id);
   if(!r){r={target:s,loading:true,eq:JSON.stringify(s.eq)};remotes.set(id,r);buildRemote(s.eq,id).then(model=>{if(remotes.get(id)!==r){model.dispose();return}r.model=model;r.loading=false}).catch(e=>{console.warn(e);setTimeout(()=>{if(remotes.get(id)===r)remotes.delete(id)},5000)})}
   r.target=s;
   if(!r.loading&&JSON.stringify(s.eq)!==r.eq){// 装備を替えたら作りなおす
    const old=r.model;r.loading=true;r.eq=JSON.stringify(s.eq);buildRemote(s.eq,id).then(model=>{old.dispose();r.model=model;r.loading=false}).catch(e=>{console.warn(e);r.loading=false})}
   if(r.model)r.model.apply(r.target,dt)}
  for(const id of [...remotes.keys()])if(!state.players[id])dropRemote(id)}

 return {
  get status(){return status},get code(){return code},get me(){return me},get error(){return error},
  getNetworkStats:()=>room?.transport.getNetworkStats?.()||[],
  get host(){return isHost()},get quest(){return state.quest},get ready(){return myReady},
  members(){const ids=[...new Set([me,...Object.keys(state.players)])].filter(Boolean).sort();return ids.map(id=>({id,me:id===me,ready:Boolean(state.ready[id])}))},
  create:(local)=>open(local?'lhost':'host'),join:(c,local)=>open(local?'lguest':'guest',c),resume:(r,c)=>open(r,c),leave,update,
  accept(enemy){if(status!=='in')return;if(isHost())setQuest(enemy,'p1');else room.transport.send({t:'quest',enemy})},
  toggleReady(){if(status!=='in'||!state.quest)return;myReady=!myReady;if(isHost()){state.ready[me]=myReady;checkGo()}else room.transport.send({t:'ready',on:myReady});onChange()},
 };
}
