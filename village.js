// ===== 拠点の村（3D・夕暮れ） =====
// 建物は木組み・瓦屋根・漆喰を手描き風テクスチャで作り、動かない物は材質ごとに1つにまとめて軽くする。
// 北が +z。広場の中心が (0,0)。ギルドは北、鍛冶屋は東、アイテム屋は西、村の門は南。
export function buildVillage(ctx){
const {T,scene,gtex,olMat}=ctx;
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const rnd=(a,b)=>a+Math.random()*(b-a);
let seed=7;const rs=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};const rr=(a,b)=>a+rs()*(b-a);
const FONT='"Yu Mincho","Hiragino Mincho ProN","Noto Serif JP","IPAMincho","IPAGothic",serif';

// ---------- テクスチャ（キャンバスで描く） ----------
function cvs(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');draw(g,w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t}
function speck(g,w,h,n,cols,a,b){for(let i=0;i<n;i++){g.fillStyle=cols[i%cols.length];g.globalAlpha=rr(.15,.5);g.fillRect(rr(0,w),rr(0,h),rr(a,b),rr(a,b))}g.globalAlpha=1}
const TX={
 plank:cvs(512,512,(g,w,h)=>{for(let i=0;i<8;i++){const x=i*64,c=['#8a5a36','#7c4f2f','#93633d','#80532f'][i%4];g.fillStyle=c;g.fillRect(x,0,64,h);
   for(let k=0;k<26;k++){g.strokeStyle=`rgba(50,28,14,${rr(.12,.3)})`;g.lineWidth=rr(1,2.2);g.beginPath();const gx=x+rr(4,60);g.moveTo(gx,0);for(let y=0;y<=h;y+=32)g.lineTo(gx+Math.sin(y*.02+k)*rr(1,4),y);g.stroke()}
   g.fillStyle='#3a2414';g.fillRect(x,0,3,h);g.fillStyle='rgba(255,220,170,.12)';g.fillRect(x+3,0,3,h)}}),
 beam:cvs(256,256,(g,w,h)=>{g.fillStyle='#4a2e1c';g.fillRect(0,0,w,h);for(let k=0;k<40;k++){g.strokeStyle=`rgba(20,10,4,${rr(.15,.35)})`;g.lineWidth=rr(1,2);g.beginPath();const y0=rr(0,h);g.moveTo(0,y0);for(let x=0;x<=w;x+=16)g.lineTo(x,y0+Math.sin(x*.03+k)*3);g.stroke()}speck(g,w,h,200,['#5c3a24','#3a2214'],1,3)}),
 plaster:cvs(256,256,(g,w,h)=>{g.fillStyle='#e8dcc2';g.fillRect(0,0,w,h);speck(g,w,h,900,['#d9cbaa','#f3ead6','#cdbd9a'],1,4)}),
 tile:cvs(256,256,(g,w,h)=>{const rows=4;for(let r=0;r<rows;r++){const y=r*h/rows,gr=g.createLinearGradient(0,y,0,y+h/rows);gr.addColorStop(0,'#77839a');gr.addColorStop(.75,'#556075');gr.addColorStop(1,'#2a3140');g.fillStyle=gr;g.fillRect(0,y,w,h/rows);
   for(let c=0;c<6;c++){g.fillStyle='rgba(20,24,32,.35)';g.fillRect(c*w/6+((r%2)*w/12),y,2,h/rows)}}speck(g,w,h,300,['#8a96aa','#3e4656'],1,3)}),
 thatch:cvs(256,256,(g,w,h)=>{g.fillStyle='#9a7a46';g.fillRect(0,0,w,h);for(let i=0;i<1400;i++){const x=rr(0,w),y=rr(0,h);g.strokeStyle=['#c6a466','#7c5f34','#ae8e54','#d8bc80','#6a5030'][i%5];g.globalAlpha=rr(.4,.9);g.lineWidth=rr(.8,2);g.beginPath();g.moveTo(x,y);g.lineTo(x+rr(-3,3),y+rr(14,34));g.stroke()}g.globalAlpha=1;for(let r=0;r<4;r++){g.fillStyle='rgba(40,28,12,.35)';g.fillRect(0,r*64+60,w,4)}}),
 stoneWall:cvs(512,256,(g,w,h)=>{g.fillStyle='#3e3a34';g.fillRect(0,0,w,h);let y=0;while(y<h){const sh=rr(34,56);let x=-rr(0,40);while(x<w){const sw=rr(50,96);const c=['#8c867a','#7a766c','#9a9488','#6e6a62','#a49e90'][Math.floor(rr(0,5))];g.fillStyle=c;g.beginPath();g.roundRect(x+3,y+3,sw-6,sh-6,10);g.fill();g.fillStyle='rgba(255,255,255,.12)';g.fillRect(x+8,y+5,sw-20,4);x+=sw}y+=sh}speck(g,w,h,500,['#5a564e','#b0aa9c'],1,3)}),
 pave:cvs(512,512,(g,w,h)=>{g.fillStyle='#5a5246';g.fillRect(0,0,w,h);for(let r=0;r<8;r++){let x=-(r%2)*40;while(x<w){const sw=rr(56,100),c=['#a59a86','#968c7a','#b2a890','#8a8272','#9d9584'][Math.floor(rr(0,5))];g.fillStyle=c;g.beginPath();g.roundRect(x+3,r*64+3,sw-6,58,8);g.fill();g.fillStyle='rgba(0,0,0,.08)';g.fillRect(x+6,r*64+44,sw-12,14);x+=sw}}speck(g,w,h,1200,['#6c6458','#c2b8a2','#4c463c'],1,3)}),
 dirt:cvs(256,256,(g,w,h)=>{g.fillStyle='#8a7050';g.fillRect(0,0,w,h);speck(g,w,h,1500,['#9c8260','#76603f','#a89070','#6a5434'],1,5)}),
 grass:cvs(256,256,(g,w,h)=>{g.fillStyle='#5c7a3a';g.fillRect(0,0,w,h);for(let i=0;i<1600;i++){g.fillStyle=['#6a8a44','#506c32','#78964c','#48622c','#7e7a3c'][i%5];g.beginPath();g.ellipse(rr(0,w),rr(0,h),rr(1,4),rr(.5,2),rr(0,3),0,7);g.fill()}speck(g,w,h,60,['#d8a050','#c86040'],2,3)}),
 shoji:cvs(128,128,(g,w,h)=>{g.fillStyle='#ffe0a0';g.fillRect(0,0,w,h);const gr=g.createRadialGradient(64,70,10,64,64,90);gr.addColorStop(0,'rgba(255,250,220,.9)');gr.addColorStop(1,'rgba(230,150,60,.6)');g.fillStyle=gr;g.fillRect(0,0,w,h);g.fillStyle='#3a2414';for(let i=0;i<=4;i++){g.fillRect(i*w/4-3,0,6,h);g.fillRect(0,i*h/4-3,w,6)}}),
 board:cvs(512,256,(g,w,h)=>{g.fillStyle='#6a4428';g.fillRect(0,0,w,h);const notes=[[30,30,120,150,-.05],[170,24,110,130,.04],[300,40,130,160,-.02],[60,120,100,110,.06],[380,110,110,120,-.05],[200,140,120,100,.03]];
   for(const [x,y,nw,nh,a] of notes){g.save();g.translate(x+nw/2,y+nh/2);g.rotate(a);g.fillStyle='#efe4c8';g.fillRect(-nw/2,-nh/2,nw,nh);g.fillStyle='#3a2a1a';for(let l=0;l<5;l++)g.fillRect(-nw/2+12,-nh/2+18+l*18,nw*rr(.4,.75),4);g.fillStyle='#b02818';g.beginPath();g.arc(nw/2-18,nh/2-18,10,0,7);g.fill();g.fillStyle='#d8b050';g.beginPath();g.arc(0,-nh/2+6,5,0,7);g.fill();g.restore()}}),
};
function textTex(text,o){const {w=256,h=512,bg='#2a3a6a',fg='#f6efe0',size=150,vertical=true,border=null,noren=false,font=FONT}=o||{};
 const t=cvs(w,h,(g)=>{g.fillStyle=bg;g.fillRect(0,0,w,h);if(noren){g.fillStyle='rgba(0,0,0,.25)';for(let i=1;i<3;i++)g.fillRect(i*w/3-2,h*.22,4,h)}
  if(border){g.strokeStyle=border;g.lineWidth=10;g.strokeRect(10,10,w-20,h-20)}
  g.fillStyle=fg;let fs=size;g.font=`bold ${fs}px ${font}`;if(!vertical)while(fs>20&&g.measureText(text).width>w-48){fs-=4;g.font=`bold ${fs}px ${font}`}g.textAlign='center';g.textBaseline='middle';
  const chars=[...text];if(vertical){const step=Math.min(size*1.05,(h-40)/chars.length);chars.forEach((c,i)=>g.fillText(c,w/2,h/2+(i-(chars.length-1)/2)*step))}else g.fillText(text,w/2,h/2+4)});
 t.wrapS=t.wrapT=T.ClampToEdgeWrapping;return t}

// ---------- 材質 ----------
const MAT={};
function tm(key,tex,color=0xffffff,o){return MAT[key]||(MAT[key]=new T.MeshToonMaterial(Object.assign({color,map:tex,gradientMap:gtex},o||{})))}
const M={plank:tm('plank',TX.plank),beam:tm('beam',TX.beam),plaster:tm('plaster',TX.plaster),tile:tm('tile',TX.tile),thatch:tm('thatch',TX.thatch),
 stone:tm('stone',TX.stoneWall),pave:tm('pave',TX.pave),dirt:tm('dirt',TX.dirt),grass:tm('grass',TX.grass),
 dark:tm('dark',null,0x2a1a12),iron:tm('iron',null,0x4a4c52),red:tm('red',null,0xa8281c),cloth:tm('cloth',null,0x30406a),
 leafR:tm('leafR',null,0xd8502a),leafO:tm('leafO',null,0xe8882e),leafY:tm('leafY',null,0xe8b840),pine:tm('pine',null,0x2e5a3a),pine2:tm('pine2',null,0x3c6a40),
 bark:tm('bark',null,0x4a3426),rock:tm('rock',null,0x8a8478),water:new T.MeshToonMaterial({color:0x6aa8b8,gradientMap:gtex,transparent:true,opacity:.85}),
 straw:tm('straw',null,0xc8a060),wood2:tm('wood2',null,0x9a6a3e),pot:tm('pot',null,0x6a4a3a),pot2:tm('pot2',null,0x3a4a5a),
 glow:new T.MeshBasicMaterial({color:0xffc070}),shoji:new T.MeshBasicMaterial({map:TX.shoji,color:0xffffff}),
 fire:new T.MeshBasicMaterial({color:0xff8a30}),coal:new T.MeshBasicMaterial({color:0xff4a10}),board:tm('board',TX.board)};

// 世界の大きさでUVをつける箱（テクスチャがのびない）
function box(w,h,d,ts=2){const g=new T.BoxGeometry(w,h,d),uv=g.attributes.uv;if(!ts)return g;const dims=[[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];
 for(let f=0;f<6;f++)for(let k=0;k<4;k++){const i=f*4+k;uv.setXY(i,uv.getX(i)*dims[f][0]/ts,uv.getY(i)*dims[f][1]/ts)}return g}
const root=new T.Group();scene.add(root);
function add(parent,geo,mat,pos,rot,scl,ol=0.025){const m=new T.Mesh(geo,mat);if(pos)m.position.set(...pos);if(rot)m.rotation.set(...rot);if(scl)m.scale.set(...scl);m.castShadow=true;m.receiveShadow=true;m.userData.ol=ol;parent.add(m);return m}
function bx(parent,w,h,d,mat,pos,rot,ts,ol){return add(parent,box(w,h,d,ts),mat,pos,rot,null,ol)}
const CYL8=new T.CylinderGeometry(1,1,1,10),SPH=new T.SphereGeometry(1,14,10),ICO=new T.IcosahedronGeometry(1,1);

// ---------- 当たり判定 ----------
const BOXES=[],CIRCLES=[];
function block(x,z,hw,hd,rot=0){BOXES.push({x,z,hw,hd,c:Math.cos(rot),s:Math.sin(rot)})}
function pillar(x,z,r){CIRCLES.push({x,z,r})}

// ---------- 屋根 ----------
// 瓦の凸凹と、軒先に向かってゆるく反る形を頂点で作る
function roofSlope(w,L,kind){const seg=Math.max(8,Math.round(w*7)),g=new T.PlaneGeometry(w,L,seg,10),p=g.attributes.position,uv=g.attributes.uv;
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),v=(y/L+.5);// v=0 軒、1 棟
  let z=-Math.sin(Math.PI*v)*L*0.045; // 照り（くぼみ）
  const edge=Math.max(0,(Math.abs(x)-(w/2-1.2))/1.2);z+=edge*edge*0.25*(1-v); // 隅の反り
  if(kind==='tile')z+=Math.abs(Math.sin(x*Math.PI/0.3))*0.07;else z+=Math.sin(y*9+x*2)*0.02;
  p.setZ(i,z);uv.setXY(i,x/(kind==='tile'?1.8:2.5),y/(kind==='tile'?1.4:2.5))}
 g.computeVertexNormals();return g}
// 切妻屋根。棟はx方向。h=壁の上端、d=奥行き、rise=壁の上から棟まで、ov=軒の出
function gable(parent,w,d,h,rise,ov,kind='tile'){
 const run=d/2+ov,drop=rise*run/(d/2),L=Math.hypot(run,drop),a=Math.atan2(drop,run),mat=kind==='tile'?M.tile:M.thatch,yr=h+rise;
 for(const s of [1,-1]){const g=roofSlope(w+ov*2,L,kind);g.rotateX(-Math.PI/2);g.rotateX(a);if(s<0)g.rotateY(Math.PI);
  g.translate(0,yr-drop/2,s*run/2);add(parent,g,mat,null,null,null,kind==='tile'?0.03:0.04);
  // 屋根の厚み（軒先の板）
  const fas=bx(parent,w+ov*2,kind==='tile'?0.16:0.45,0.14,kind==='tile'?M.beam:M.thatch,[0,yr-drop-(kind==='tile'?0.05:0.15),s*(run-0.02)],[s*a*0.3,0,0]);
 }
 if(kind==='tile'){bx(parent,w+ov*2+0.3,0.32,0.42,M.tile,[0,yr+0.08,0],null,1);
  for(const sx of [1,-1]){add(parent,new T.CylinderGeometry(.28,.34,.55,8),M.tile,[sx*(w/2+ov+0.2),yr+0.22,0],[0,0,0])}}
 else{add(parent,new T.CylinderGeometry(.38,.38,w+ov*2+.2,10).rotateZ(Math.PI/2),M.thatch,[0,yr,0]);
  for(let i=-3;i<=3;i++)bx(parent,0.12,0.5,0.9,M.beam,[i*(w+ov*2)/7,yr+0.25,0],[0,0,0],1,0.015)}
 // 妻（三角の壁）と破風板
 for(const sx of [1,-1]){const tri=new T.BufferGeometry();const x=sx*(w/2+0.02);const A=[x,h,-d/2],B=[x,h,d/2],Cc=[x,yr,0];
  tri.setAttribute('position',new T.Float32BufferAttribute(sx>0?[...A,...Cc,...B]:[...A,...B,...Cc],3));
  tri.setAttribute('uv',new T.Float32BufferAttribute(sx>0?[0,0,d/4,rise/2,d/2,0]:[0,0,d/2,0,d/4,rise/2],2));tri.computeVertexNormals();
  add(parent,tri,M.plaster,null,null,null,0);
  for(const s of [1,-1]){const len=Math.hypot(run,drop)+.2;bx(parent,0.14,0.3,len,M.beam,[sx*(w/2+ov-0.05),yr-drop/2+0.08,s*run/2],[s*a,0,0],1,0.015)}
  bx(parent,0.16,0.16,d+0.3,M.beam,[sx*(w/2+0.02),h+rise*0.45,0],null,1,0.012)}
 return yr}
// 片流れの庇
// zWall から dir（-1 なら -z、+1 なら +z）の向きに張り出す
function eave(parent,w,depth,y,drop,zWall,dir=-1){const g0=new T.Group();g0.position.set(0,0,zWall);g0.rotation.y=dir<0?Math.PI:0;parent.add(g0);
 const L=Math.hypot(depth,drop),a=Math.atan2(drop,depth),g=roofSlope(w,L,'tile');g.rotateX(-Math.PI/2);g.rotateX(a);g.translate(0,y-drop/2,depth/2);add(g0,g,M.tile,null,null,null,0.03);
 bx(g0,w,0.14,0.12,M.beam,[0,y-drop-0.04,depth],null,1,0.015);return g0}

// ---------- 建物 ----------
// 正面は -z（ローカル）。w=幅(x) d=奥行き(z) h=壁の高さ
function building(o){const {x,z,rot=0,w,d,h=3.2,rise=2.0,ov=1.1,roof='tile',base=0.5,front='door',noren=null,norenColor='#2a3a6a',sign=null,upper=false,collide=true}=o;
 const g=new T.Group();g.position.set(x,0,z);g.rotation.y=rot;root.add(g);
 bx(g,w+0.4,base,d+0.4,M.stone,[0,base/2,0],null,1.2,0.02);
 const fy=base;// 床の高さ
 // 柱
 const posts=[];const nx=Math.max(2,Math.round(w/2.4)),nz=Math.max(2,Math.round(d/2.4));
 for(let i=0;i<=nx;i++){posts.push([-w/2+i*w/nx,-d/2]);posts.push([-w/2+i*w/nx,d/2])}for(let k=1;k<nz;k++){posts.push([-w/2,-d/2+k*d/nz]);posts.push([w/2,-d/2+k*d/nz])}
 const H2=upper?h*2:h;
 for(const [px,pz] of posts)bx(g,0.24,H2,0.24,M.beam,[px,fy+H2/2,pz],null,1,0.015);
 // 壁：下は板、上は漆喰
 const wall=(len,cx,cz,ry,isFront)=>{const wg=new T.Group();wg.position.set(cx,fy,cz);wg.rotation.y=ry;g.add(wg);
  for(let f=0;f<(upper?2:1);f++){const y0=f*h;if(!(isFront&&f===0&&front==='open')){
   bx(wg,len,1.0,0.16,M.plank,[0,y0+0.5,0],null,2,0);bx(wg,len,h-1.0,0.12,M.plaster,[0,y0+1+(h-1)/2,0],null,2,0)}
   if(!(isFront&&f===0&&front==='open'))bx(wg,len+0.1,0.2,0.24,M.beam,[0,y0+1.0,0],null,1,0.012);bx(wg,len+0.1,0.26,0.28,M.beam,[0,y0+h-0.1,0],null,1,0.012)}
  return wg};
 const fw=wall(w,0,-d/2,0,true);wall(w,0,d/2,Math.PI,false);wall(d,-w/2,0,Math.PI/2,false);wall(d,w/2,0,-Math.PI/2,false);
 // 正面の入口と窓（夕方なので障子が光る）
 if(front==='door'){const dw=Math.min(2.6,w*0.32);bx(fw,dw,2.3,0.2,M.dark,[0,1.15,-0.02],null,1,0);
  const glowP=add(fw,new T.PlaneGeometry(dw-0.3,2.0),M.shoji,[0,1.1,-0.13],[0,Math.PI,0],null,0);
  if(noren){const nt=textTex(noren,{w:384,h:256,bg:norenColor,size:110,vertical:false,noren:true});const nm=new T.MeshToonMaterial({map:nt,gradientMap:gtex,side:T.DoubleSide});
   add(fw,new T.PlaneGeometry(dw+0.2,1.0),nm,[0,1.9,-0.2],[0,Math.PI,0],null,0)}}
 for(const sx of [-1,1]){const wx=sx*w*0.32;if(front==='door'&&w>5)add(fw,new T.PlaneGeometry(1.1,0.8),M.shoji,[wx,1.8,-0.1],[0,Math.PI,0],null,0)}
 if(upper)for(let i=-1;i<=1;i++)add(fw,new T.PlaneGeometry(1.3,1.0),M.shoji,[i*w*0.3,h+1.6,-0.1],[0,Math.PI,0],null,0);
 for(const s of [-1,1])add(g,new T.PlaneGeometry(1.0,0.75),M.shoji,[s*(w/2+0.09),fy+1.9,0],[0,s*Math.PI/2,0],null,0);
 // 縁側
 if(front!=='open')bx(g,w,0.18,1.0,M.plank,[0,fy-0.05,-d/2-0.5],null,2,0.012);
 if(upper){eave(g,w+1.2,1.6,fy+h+0.5,0.6,-d/2-0.05,-1);bx(g,w,0.14,1.1,M.plank,[0,fy+h+0.02,-d/2-0.55],null,2,0.012);
  for(let i=0;i<=8;i++)bx(g,0.08,0.7,0.08,M.beam,[-w/2+i*w/8,fy+h+0.4,-d/2-1.05],null,1,0.01);bx(g,w,0.1,0.1,M.beam,[0,fy+h+0.75,-d/2-1.05],null,1,0.01)}
 const top=gable(g,w,d,fy+H2,rise,ov,roof);
 if(sign){const st=textTex(sign,{w:512,h:160,bg:'#4a2e1a',fg:'#f2e2b0',size:104,vertical:false,border:'#c8a050'});const sm=new T.MeshToonMaterial({map:st,gradientMap:gtex});
  const sw=Math.min(w*0.55,4.2);add(fw,box(sw,sw*0.31,0.12,0),[M.beam,M.beam,M.beam,M.beam,M.beam,sm],upper?[0,h+0.6,-1.2]:[0,h+0.15,-0.3],[0,0,0],null,0.02)}
 if(collide)block(x,z,w/2+0.5,d/2+0.6,rot);
 g.userData={w,d,h,fy,top};return g}
function toWorld(g,lx,ly,lz){g.updateWorldMatrix(true,false);return g.localToWorld(V(lx,ly,lz))}

// ---------- 地面 ----------
const groundG=new T.PlaneGeometry(400,400,80,80).rotateX(-Math.PI/2);{const p=groundG.attributes.position,uv=groundG.attributes.uv;for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),r=Math.hypot(x,z);let y=0;if(r>34)y=Math.pow((r-34)/50,1.5)*7+Math.sin(x*.08)*Math.cos(z*.07)*1.5*Math.min(1,(r-34)/20);if(z<-30&&Math.abs(x)<6)y*=0.15;p.setY(i,y);uv.setXY(i,x/6,z/6)}groundG.computeVertexNormals()}
const groundY=(x,z)=>{const r=Math.hypot(x,z);if(r<=34)return 0;let y=Math.pow((r-34)/50,1.5)*7+Math.sin(x*.08)*Math.cos(z*.07)*1.5*Math.min(1,(r-34)/20);if(z<-30&&Math.abs(x)<6)y*=.15;return y};
const ground=new T.Mesh(groundG,M.grass);ground.receiveShadow=true;scene.add(ground);
function decal(geo,mat,x,z,ry=0,y=0.015){const m=new T.Mesh(geo,mat);m.rotation.set(-Math.PI/2,0,ry);m.position.set(x,y,z);m.receiveShadow=true;root.add(m);m.userData.ol=0;return m}
const paveMat=tm('pave2',TX.pave,0xffffff,{polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
{const g=new T.CircleGeometry(12.5,64),uv=g.attributes.uv,p=g.attributes.position;for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/4,p.getY(i)/4);decal(g,paveMat,0,0,0,0.02)}
// 広場のふちの石
for(let i=0;i<56;i++){const a=i/56*Math.PI*2;if(Math.abs(Math.sin(a)+1)<0.02)continue;add(root,ICO,M.rock,[Math.cos(a)*12.6,0.05,Math.sin(a)*12.6],[rr(0,3),rr(0,3),0],[0.45,0.18,0.35],0.02)}
// 土の道
const pathMat=tm('path',TX.dirt,0xffffff,{polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
function path(x0,z0,x1,z1,wd){const L=Math.hypot(x1-x0,z1-z0),g=new T.PlaneGeometry(wd,L,1,1),uv=g.attributes.uv;for(let i=0;i<4;i++)uv.setXY(i,uv.getX(i)*wd/4,uv.getY(i)*L/4);decal(g,pathMat,(x0+x1)/2,(z0+z1)/2,Math.atan2(x1-x0,z1-z0)+Math.PI,0.01)}
path(0,-40,0,-10,4.5);path(10,2,16,4,4);path(-10,2,-16,4,4);path(0,10,0,16,5);

// ---------- 主な施設 ----------
// ギルド集会所（2階建て、正面に石段と掲示板とのぼり）
const guild=building({x:0,z:22,w:15,d:9,h:3.3,rise:2.6,ov:1.3,base:1.1,upper:true,noren:'集会所',norenColor:'#7a1e1e',sign:'集会所'});
for(let k=0;k<4;k++){const hh=(k+1)*0.275;bx(root,6,hh,0.5,M.stone,[0,hh/2,17.3-0.25-(3-k)*0.5],null,1.2,0.015)}block(0,16.3,3.1,1.05,0);
// 掲示板
const board=new T.Group();board.position.set(-5.2,0,13.6);board.rotation.y=0.25;root.add(board);
for(const s of [-1,1])bx(board,0.22,2.9,0.22,M.beam,[s*1.6,1.45,0],null,1,0.015);
add(board,box(3.2,1.7,0.12,0),[M.beam,M.beam,M.beam,M.beam,M.board,M.board],[0,1.85,0],[0,Math.PI,0],null,0.02);
eave(board,3.8,0.6,3.3,0.35,0,-1);eave(board,3.8,0.6,3.3,0.35,0,1);
pillar(-5.2,13.6,1.9);
// のぼり旗
const flags=[];
// （のぼり旗はなし）

// 鍛冶屋（正面が開いた工房。奥に炉）
const smith=building({x:20,z:4,rot:Math.PI/2,w:10,d:8,h:3.4,rise:2.2,ov:1.2,base:0.35,front:'open',sign:'鍛冶屋'});
const forgeG=new T.Group();smith.add(forgeG);forgeG.position.set(-2.2,0.35,1.6);
bx(forgeG,2.4,2.0,2.0,M.stone,[0,1.0,0],null,1.2,0.02);add(forgeG,new T.PlaneGeometry(1.0,0.7),M.coal,[0,0.9,-1.01],[0,Math.PI,0],null,0);
bx(forgeG,1.0,5.6,1.0,M.stone,[0,4.8,0.3],null,1.2,0.02);
const anvil=new T.Group();smith.add(anvil);anvil.position.set(1.2,0.35,-3.1);
// 武器掛け
for(let i=0;i<4;i++){const sw=add(smith,new T.BoxGeometry(0.08,1.6,0.22),M.iron,[2.8+i*0.4-0.6,0.35+1.6,3.6],[0,0,0.05],null,0.012)}
bx(smith,2.4,0.12,0.2,M.beam,[2.8,0.35+2.5,3.7],null,1,0.01);
for(const [bxp,bzp] of [[3.8,-1],[4.2,0.2]]){add(smith,CYL8,M.wood2,[bxp,0.35+0.45,bzp],null,[0.35,0.9,0.35],0.02)}

// アイテム屋（よろず屋。店先に棚と品物）
const shop=building({x:-20,z:4,rot:-Math.PI/2,w:10,d:8,h:3.2,rise:2.0,ov:1.2,base:0.35,front:'open',sign:'よろず屋',roof:'thatch'});
bx(shop,7,1.0,1.0,M.plank,[0,0.35+0.5,-3.2],null,2,0.015);bx(shop,7.2,0.1,1.2,M.beam,[0,0.35+1.05,-3.2],null,1,0.012);
for(let i=0;i<9;i++){const px=-3+i*0.75,k=i%3;if(Math.abs(px)<0.9)continue;add(shop,k===0?SPH:CYL8,[M.pot,M.pot2,M.straw][k],[px,0.35+1.1+(k===0?0.18:0.15),-3.2+rr(-.2,.2)],null,k===0?[0.22,0.2,0.22]:k===1?[0.16,0.3,0.16]:[0.28,0.22,0.28],0.012)}
for(let r=0;r<3;r++){bx(shop,7,0.1,0.8,M.plank,[0,0.35+0.8+r*0.8,3.2],null,2,0.01);for(let i=0;i<10;i++)add(shop,i%2?CYL8:SPH,i%3?M.pot:M.pot2,[-3.2+i*0.7,0.35+1.0+r*0.8,3.2],null,i%2?[0.13,0.28,0.13]:[0.17,0.17,0.17],0.01)}
eave(shop,8,1.6,0.35+3.0,0.7,-4.05,-1);
// 店先の布の日よけ
{const at=cvs(256,64,(g,w,h)=>{for(let i=0;i<8;i++){g.fillStyle=i%2?'#e8dcc0':'#2e4a7a';g.fillRect(i*32,0,32,h)}});at.repeat.set(2,1);const am=new T.MeshToonMaterial({map:at,gradientMap:gtex,side:T.DoubleSide});add(shop,new T.PlaneGeometry(7.6,0.7),am,[0,0.35+2.65,-4.0],[0,Math.PI,0],null,0)}

// 家々
const houses=[[-16,-15,0.75,8,6,'thatch'],[16,-15,-0.75,8,6,'tile'],[-17,19,0.45,7,6,'tile'],[17,19,-0.45,7,6,'thatch'],[-27,-4,1.35,7,6,'tile'],[27,-3,-1.45,7,6,'tile'],[-22,-21,0.9,6,5,'thatch'],[22,-21,-0.9,6,5,'thatch']];
for(const [hx,hz,hr,w,d,roof] of houses){const rot=Math.atan2(hx,hz)+Math.PI;building({x:hx,z:hz,rot,w,d,h:3.0,rise:roof==='thatch'?2.6:1.9,ov:roof==='thatch'?1.0:1.0,roof,base:0.4})}

// 村の門（南）
{const gate=new T.Group();gate.position.set(0,0,-29);root.add(gate);for(const s of [-1,1]){bx(gate,0.6,6,0.6,M.beam,[s*3.4,3,0],null,1,0.02);bx(gate,0.8,0.6,0.8,M.stone,[s*3.4,0.3,0],null,1,0.02)}
 bx(gate,9,0.5,0.6,M.beam,[0,5.4,0],null,1,0.02);bx(gate,8,0.35,0.45,M.beam,[0,4.4,0],null,1,0.02);gable(gate,8.5,1.6,5.65,0.8,0.6,'tile');
 const gt=textTex('ドカドン村',{w:512,h:140,bg:'#3a2414',fg:'#f2d890',size:90,vertical:false,border:'#c8a050'});add(gate,box(2.8,0.75,0.1,0),[M.beam,M.beam,M.beam,M.beam,M.beam,new T.MeshToonMaterial({map:gt,gradientMap:gtex})],[0,4.9,-0.35],[0,0,0],null,0.02);
 block(0,-29.2,5,0.6,0)}
// 柵（門の両わき〜外周）
{const g=new T.CylinderGeometry(.13,.15,2.2,6);for(let i=0;i<150;i++){const a=i/150*Math.PI*2;const x=Math.sin(a)*31.5,z=Math.cos(a)*31.5;if(z<-27&&Math.abs(x)<4.5)continue;if(Math.hypot(x,z+29)<4.8)continue;add(root,g,M.beam,[x,1.0+rr(-.1,.1),z],[rr(-.05,.05),0,rr(-.05,.05)],null,0.012)}
 const gap=0.17,t0=Math.PI*1.5+gap;for(const y of [0.6,1.6]){const tg=new T.TorusGeometry(31.5,0.06,4,120,Math.PI*2-gap*2);tg.rotateX(Math.PI/2);tg.rotateY(-t0);tg.translate(0,y,0);const t=new T.Mesh(tg,M.beam);root.add(t);t.userData.ol=0}}

// ---------- 広場：たき火・石灯籠・ベンチ・提灯の綱 ----------
const fireG=new T.Group();fireG.position.set(0,0,0);root.add(fireG);
for(let i=0;i<10;i++){const a=i/10*Math.PI*2;add(fireG,ICO,M.rock,[Math.cos(a)*1.25,0.18,Math.sin(a)*1.25],[rr(0,3),rr(0,3),0],[0.42,0.3,0.38],0.02)}
for(let i=0;i<5;i++){const a=i/5*Math.PI*2;add(fireG,CYL8,M.bark,[Math.cos(a)*0.35,0.35,Math.sin(a)*0.35],[Math.sin(a)*0.9,0,-Math.cos(a)*0.9],[0.1,1.3,0.1],0.015)}
pillar(0,0,1.8);
function stoneLantern(x,z){const g=new T.Group();g.position.set(x,0,z);root.add(g);bx(g,0.7,0.25,0.7,M.rock,[0,0.12,0],null,1,0.02);add(g,CYL8,M.rock,[0,0.75,0],null,[0.16,1.0,0.16],0.02);bx(g,0.6,0.2,0.6,M.rock,[0,1.3,0],null,1,0.02);
 bx(g,0.46,0.42,0.46,M.rock,[0,1.62,0],null,1,0.02);add(g,new T.PlaneGeometry(0.26,0.26),M.glow,[0,1.62,-0.235],[0,Math.PI,0],null,0);add(g,new T.PlaneGeometry(0.26,0.26),M.glow,[0,1.62,0.235],null,null,0);
 add(g,new T.ConeGeometry(0.55,0.45,4),M.rock,[0,2.05,0],[0,Math.PI/4,0],null,0.02);add(g,SPH,M.rock,[0,2.3,0],null,[0.1,0.1,0.1],0.01);pillar(x,z,0.5);return V(x,1.62,z)}
const lanternSpots=[];for(const [lx,lz] of [[-3.2,-17],[3.2,-17],[-3.2,-23],[3.2,-23],[-9,-9],[9,-9],[-4.2,15.6],[4.2,15.6]])lanternSpots.push(stoneLantern(lx,lz));
function bench(x,z,ry){const g=new T.Group();g.position.set(x,0,z);g.rotation.y=ry;root.add(g);bx(g,2.4,0.1,0.6,M.plank,[0,0.48,0],null,2,0.012);for(const s of [-1,1])bx(g,0.12,0.45,0.5,M.beam,[s*1.0,0.22,0],null,1,0.01);
 const r=add(g,new T.PlaneGeometry(1.6,0.6),M.red,[0,0.535,0],[-Math.PI/2,0,0],null,0);block(x,z,1.3,0.45,ry)}
bench(-5.5,-3.5,0.9);bench(5.5,-3.5,-0.9);bench(-6,4.5,-0.6);
const hanging=[];

// ---------- 足湯（湯けむり） ----------
const bath=new T.Group();bath.position.set(10.5,0,14.5);root.add(bath);
{const ring=new T.Group();bath.add(ring);for(let i=0;i<18;i++){const a=i/18*Math.PI*2;add(ring,ICO,M.rock,[Math.cos(a)*2.3,0.2,Math.sin(a)*1.6],[rr(0,3),rr(0,3),0],[0.5,0.35,0.45],0.02)}
 const w=new T.Mesh(new T.CircleGeometry(1,32).rotateX(-Math.PI/2),M.water);w.scale.set(2.1,1,1.45);w.position.y=0.22;bath.add(w);w.userData.ol=0;block(10.5,14.5,2.4,1.8,0)}

// ---------- 木（紅葉・松）と遠景 ----------
function maple(x,z,s=1,stat=true){const g=new T.Group();g.position.set(x,groundY(x,z),z);g.scale.setScalar(s);(stat?root:scene).add(g);
 add(g,new T.CylinderGeometry(0.18,0.32,3.2,7),M.bark,[0,1.6,0],[rr(-.1,.1),0,rr(-.1,.1)],null,0.02);
 for(let k=0;k<3;k++)add(g,new T.CylinderGeometry(0.06,0.1,1.6,5),M.bark,[Math.cos(k*2.1)*0.5,3.2,Math.sin(k*2.1)*0.5],[Math.sin(k*2.1)*0.8,0,-Math.cos(k*2.1)*0.8],null,0.012);
 const cols=[M.leafR,M.leafO,M.leafR,M.leafY];for(let k=0;k<7;k++){const a=k/7*Math.PI*2+rr(0,.5),r=k?rr(1.0,1.7):0;add(g,ICO,cols[((k+Math.round(x))%4+4)%4],[Math.cos(a)*r,3.8+rr(-.3,.8)+(k?0:0.8),Math.sin(a)*r],[rr(0,3),rr(0,3),0],[rr(1.1,1.5),rr(0.8,1.1),rr(1.1,1.5)],0.035)}
 if(Math.hypot(x,z)<31)pillar(x,z,0.5*s);return g}
function pine(x,z,s=1){const g=new T.Group();g.position.set(x,groundY(x,z)-0.2,z);g.scale.setScalar(s);root.add(g);add(g,new T.CylinderGeometry(0.2,0.35,4,7),M.bark,[0,2,0],null,null,0.02);
 for(let k=0;k<4;k++)add(g,new T.ConeGeometry(2.2-k*0.45,2.0,8),k%2?M.pine:M.pine2,[0,2.6+k*1.25,0],[0,rr(0,3),0],null,0.04);return g}
for(const [mx,mz,ms] of [[-8.5,10.5,1],[8,-12.5,.95],[-13.5,-6,.9],[25.5,12.5,1.1],[-25.5,12.5,1.1],[-11,26,1.2],[11.5,27,1.2],[-29,8,1],[29,8,1],[0,30,1.1]])maple(mx,mz,ms);
for(let i=0;i<110;i++){const a=rr(0,Math.PI*2),r=rr(36,90),x=Math.sin(a)*r,z=Math.cos(a)*r;if(z<-30&&Math.abs(x)<9)continue;(rs()<.55?pine:maple)(x,z,rr(1.1,1.9))}
// 遠くの山（重なり3段で奥ほど霞む）
for(let layer=0;layer<3;layer++){const col=[0x5a5070,0x6e5a78,0x8a6a80][layer];const mat=new T.MeshBasicMaterial({color:col,fog:true});
 for(let i=0;i<14;i++){const a=i/14*Math.PI*2+layer*.2+rr(-.1,.1),r=150+layer*70,h=rr(40,90)+layer*20,m=new T.Mesh(new T.ConeGeometry(rr(50,80),h,7),mat);m.position.set(Math.sin(a)*r,h/2-6,Math.cos(a)*r);scene.add(m)}}

// ---------- 夕暮れの空と光 ----------
const sky=new T.Mesh(new T.SphereGeometry(700,32,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,
 uniforms:{sun:{value:V(-0.6,0.12,0.55).normalize()}},
 vertexShader:'varying vec3 vp;void main(){vp=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'uniform vec3 sun;varying vec3 vp;void main(){vec3 d=normalize(vp);float h=d.y;vec3 hor=vec3(1.0,0.62,0.36),mid=vec3(0.78,0.45,0.55),top=vec3(0.22,0.22,0.45);vec3 c=h<0.18?mix(hor,mid,smoothstep(-0.05,0.18,h)):mix(mid,top,smoothstep(0.18,0.7,h));float s=max(0.,dot(d,sun));c+=vec3(1.0,0.7,0.35)*pow(s,24.)*0.9+vec3(1.,.55,.3)*pow(s,4.)*0.25;gl_FragColor=vec4(c,1.);}'}));
sky.renderOrder=-1;scene.add(sky);scene.userData.sky=sky;
// 夕焼け雲
{const cm=new T.MeshBasicMaterial({color:0xf0a080,fog:false,transparent:true,opacity:.9});for(let i=0;i<16;i++){const a=rr(0,Math.PI*2),r=rr(260,380),g=new T.Group();g.position.set(Math.sin(a)*r,rr(60,120),Math.cos(a)*r);for(let k=0;k<5;k++){const m=new T.Mesh(SPH,cm);m.position.set(k*10-20,rr(-2,2),rr(-4,4));m.scale.set(rr(10,16),rr(3,5),rr(6,9));g.add(m)}g.lookAt(0,g.position.y,0);scene.add(g)}}
scene.fog=new T.Fog(0xc88a78,55,300);
scene.add(new T.HemisphereLight(0xa89ad0,0x6a4a30,1.05));
const sun=new T.DirectionalLight(0xffb070,2.2);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);const sc=sun.shadow.camera;sc.left=-26;sc.right=26;sc.top=26;sc.bottom=-26;sc.near=1;sc.far=160;sun.shadow.bias=-0.0006;sun.shadow.normalBias=0.04;
scene.add(sun);scene.add(sun.target);scene.userData.sun=sun;scene.userData.sunOff=[-42,26,34];
// 灯り（たき火・炉・ギルド・店）
const fireLight=new T.PointLight(0xff8a3a,60,22,1.6);fireLight.position.set(0,1.6,0);scene.add(fireLight);
const forgeLight=new T.PointLight(0xff5a20,45,14,1.6);forgeLight.position.copy(toWorld(smith,-2.2,1.5,0.2));scene.add(forgeLight);
const guildLight=new T.PointLight(0xffb060,40,16,1.6);guildLight.position.set(0,3,15);scene.add(guildLight);
const shopLight=new T.PointLight(0xffb060,30,12,1.6);shopLight.position.copy(toWorld(shop,0,2.6,-3.5));scene.add(shopLight);
// 灯りのにじみ（加算スプライト）
const glowTex=cvs(64,64,(g)=>{const gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(255,220,150,1)');gr.addColorStop(.35,'rgba(255,150,60,.45)');gr.addColorStop(1,'rgba(255,120,40,0)');g.fillStyle=gr;g.fillRect(0,0,64,64)});
const glowMat=new T.SpriteMaterial({map:glowTex,blending:T.AdditiveBlending,depthWrite:false,transparent:true,fog:false});
const glows=[];function glow(p,s){const sp=new T.Sprite(glowMat);sp.position.copy(p);sp.scale.setScalar(s);scene.add(sp);glows.push(sp);return sp}
for(const l of hanging)glow(l.position,1.4);for(const p of lanternSpots)glow(p,1.3);
const fireGlow=glow(V(0,1.2,0),5);glow(toWorld(smith,-2.2,1.25,-0.6),3.2);

// ---------- 動く物：炎・けむり・湯気・火の粉・落ち葉 ----------
const PS=[];const smokeTex=cvs(64,64,(g)=>{const gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(255,255,255,.8)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,64,64)});
function emitter(o){const mats=[];const list=[];for(let i=0;i<o.n;i++){const m=new T.SpriteMaterial({map:o.tex||smokeTex,color:o.color,transparent:true,depthWrite:false,blending:o.add?T.AdditiveBlending:T.NormalBlending,opacity:0});const s=new T.Sprite(m);scene.add(s);list.push({s,t:rr(0,o.life),v:V()});}PS.push({o,list})}
const flames=[];{const fg=new T.ConeGeometry(.32,1.3,8,1,true).translate(0,.65,0);for(let i=0;i<5;i++){const m=new T.Mesh(fg,new T.MeshBasicMaterial({color:i<2?0xffe070:0xff7a20,transparent:true,opacity:.85,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}));
 const a=i/5*Math.PI*2;m.position.set(i<2?0:Math.cos(a)*.22,.35,i<2?0:Math.sin(a)*.22);m.scale.setScalar(i<2?1.1-i*.35:.8);scene.add(m);flames.push(m)}}
emitter({n:26,life:1.0,color:0xffa040,add:true,at:()=>V(rr(-.35,.35),0.5,rr(-.35,.35)),vel:()=>V(rr(-.2,.2),rr(1.6,2.6),rr(-.2,.2)),size:[0.9,0.2],op:1});
emitter({n:14,life:2.2,color:0xffe080,add:true,tex:glowTex,at:()=>V(rr(-.3,.3),1,rr(-.3,.3)),vel:()=>V(rr(-.5,.5),rr(1.5,3),rr(-.5,.5)),size:[0.12,0.05],op:1});
const chimney=toWorld(smith,-2.2,8.0,1.9);
emitter({n:18,life:4,color:0x8a8088,at:()=>chimney.clone(),vel:()=>V(rr(.2,.6),rr(.8,1.3),rr(-.2,.2)),size:[0.8,3.2],op:.55});
emitter({n:18,life:3.5,color:0xf4f0ea,at:()=>V(10.5+rr(-1.6,1.6),0.3,14.5+rr(-1,1)),vel:()=>V(rr(-.1,.1),rr(.4,.8),rr(-.1,.1)),size:[0.7,2.4],op:.4});
const leafTex=cvs(32,32,(g)=>{g.fillStyle='#e05a28';g.beginPath();for(let i=0;i<5;i++){const a=i/5*Math.PI*2-Math.PI/2;g.lineTo(16+Math.cos(a)*15,16+Math.sin(a)*15);const b=a+Math.PI/5;g.lineTo(16+Math.cos(b)*6,16+Math.sin(b)*6)}g.fill()});
emitter({n:40,life:7,color:0xffffff,tex:leafTex,at:()=>V(rr(-24,24),rr(6,10),rr(-20,26)),vel:()=>V(rr(-.4,.4),-rr(.8,1.3),rr(-.4,.4)),size:[0.25,0.25],op:1,sway:true});
function updParticles(dt,time){for(const {o,list} of PS)for(const p of list){p.t+=dt;if(p.t>=o.life){p.t-=o.life;p.s.position.copy(o.at());p.v.copy(o.vel())}
 const u=p.t/o.life;p.s.position.addScaledVector(p.v,dt);if(o.sway){p.s.position.x+=Math.sin(time*2+p.v.y*9)*dt*.6;p.s.material.rotation+=dt*2}
 p.s.scale.setScalar(o.size[0]+(o.size[1]-o.size[0])*u);p.s.material.opacity=o.op*Math.sin(Math.PI*Math.min(1,u*1.2))}}

// ---------- 村人（鍛冶屋の親方・よろず屋の娘・受付嬢） ----------
const skin=tm('skin',null,0xf0c8a0),hair=tm('hair',null,0x2a1a14);
function villager(o){const g=new T.Group();g.position.set(o.x,o.y||0,o.z);g.rotation.y=o.ry;scene.add(g);
 const prof=[V(0,0),V(.36,0),V(.33,.5),V(.26,.95),V(.2,1.15),V(.08,1.25),V(0,1.25)].map(v=>new T.Vector2(v.x,v.y));
 const body=new T.Mesh(new T.LatheGeometry(prof,14),tm('k'+o.kimono,null,o.kimono));body.castShadow=true;g.add(body);body.add(new T.Mesh(body.geometry,olMat(0.02)));
 const obi=new T.Mesh(new T.CylinderGeometry(.27,.29,.16,14),tm('o'+o.obi,null,o.obi));obi.position.y=0.78;g.add(obi);
 const head=new T.Group();head.position.y=1.45;g.add(head);const hm=new T.Mesh(SPH,skin);hm.scale.set(.2,.22,.2);head.add(hm);hm.add(new T.Mesh(SPH,olMat(0.08)));
 const hr=new T.Mesh(SPH,hair);hr.scale.set(.215,.2,.215);hr.position.set(0,.05,.03);head.add(hr);
 if(o.bun){const b=new T.Mesh(SPH,hair);b.scale.setScalar(.1);b.position.set(0,.2,.12);head.add(b)}
 if(o.band){const b=new T.Mesh(new T.TorusGeometry(.2,.03,6,16),tm('band',null,0xe8e0d0));b.rotation.x=Math.PI/2;b.position.y=.08;head.add(b)}
 for(const s of [-1,1]){const e=new T.Mesh(SPH,tm('eye',null,0x1a100a));e.scale.set(.025,.035,.02);e.position.set(s*.07,0,-.19);head.add(e)}
 const arms=[];for(const s of [-1,1]){const sh=new T.Group();sh.position.set(s*.27,1.15,0);g.add(sh);const a=new T.Mesh(new T.CapsuleGeometry(.07,.45,3,8),tm('k'+o.kimono,null,o.kimono));a.position.y=-.28;sh.add(a);
  const hnd=new T.Mesh(SPH,skin);hnd.scale.setScalar(.07);hnd.position.y=-.58;sh.add(hnd);sh.rotation.z=s*.15;arms.push(sh)}
 if(o.hammer){const hmr=new T.Group();hmr.position.y=-.58;arms[1].add(hmr);const hh=new T.Mesh(CYL8,M.beam);hh.scale.set(.03,.5,.03);hh.rotation.x=Math.PI/2;hh.position.z=-.2;hmr.add(hh);const hd=new T.Mesh(new T.BoxGeometry(.14,.14,.24),M.iron);hd.position.z=-.45;hmr.add(hd)}
 pillar(o.x,o.z,0.45);return {g,head,arms,o}}
const smithPos=toWorld(smith,1.2,0,-2.3),shopPos=toWorld(shop,0,0,-2.3),guildPos=V(1.8,0,14.0);
const NPC=[villager({x:smithPos.x,z:smithPos.z,y:0.35,ry:Math.PI/2,kimono:0x4a3a30,obi:0x2a1a12,band:true,hammer:true}),
 villager({x:shopPos.x,z:shopPos.z,y:0.35,ry:-Math.PI/2,kimono:0x5a7ab0,obi:0xd8a040,bun:true}),
 villager({x:guildPos.x,z:guildPos.z,y:0,ry:0,kimono:0xc85a6a,obi:0xf0d890,bun:true})];
let anvilTop=toWorld(anvil,0,0.95,0);
// 親方：腰掛けと低い金床。槌を手に握らせ、振り下ろしたときの槌の位置に金床の上面を合わせる
const forgeWork=[];
function seatSmith(v,pose){const fy=0.35,S=v.SMITH;v.o.position.y=fy-S.drop;
 // 槌：柄は手のひらを通って前へ、頭は柄の先で下を向く
 const hm=new T.Group();v.J.handR.add(hm);hm.position.set(0,-0.055,0.0);
 const hh=new T.Mesh(CYL8,M.beam);hh.scale.set(.02,.5,.02);hh.rotation.x=Math.PI/2;hh.position.z=0.14;hm.add(hh);hh.add(new T.Mesh(CYL8,olMat(0.4)));
 // 柄を巻きこむ指（こぶし）
 const fistMat=tm('fist',null,0xc88a64);const fist=new T.Mesh(new T.CapsuleGeometry(.038,.05,4,8),fistMat);fist.rotation.x=Math.PI/2;fist.scale.set(1.15,1,1);fist.position.set(0,0,0);hm.add(fist);fist.add(new T.Mesh(fist.geometry,olMat(0.008)));
 const thumb=new T.Mesh(new T.CapsuleGeometry(.016,.04,3,6),fistMat);thumb.position.set(0.03,-0.01,0.035);thumb.rotation.set(0.3,0,-0.6);hm.add(thumb);
 const hd=new T.Mesh(new T.BoxGeometry(.11,.2,.13),M.iron);hd.position.set(0,-0.03,0.38);hm.add(hd);v.hammerHead=hd;
 // 振り下ろした瞬間の姿勢で槌の頭の位置を測る
 v.o.updateMatrixWorld(true);pose(v,'smith',(0.999)/0.9,0);v.o.updateMatrixWorld(true);
 const hit=hd.localToWorld(V(0,-0.1,0));const base=v.o.position.clone();
 const top=Math.max(fy+0.25,hit.y),ax=hit.x,az=hit.z;
 const g=new T.Group();g.position.set(ax,fy,az);scene.add(g);
 const stump=top-fy-0.16;const st=new T.Mesh(new T.CylinderGeometry(.24,.28,stump,10),M.wood2);st.position.y=stump/2;g.add(st);
 const iron=new T.Mesh(new T.BoxGeometry(.5,.16,.24),M.iron);iron.position.y=stump+0.08;g.add(iron);
 const horn=new T.Mesh(new T.ConeGeometry(.08,.22,8),M.iron);horn.rotation.z=Math.PI/2;horn.position.set(-.35,stump+0.1,0);g.add(horn);
 const bar=new T.Mesh(new T.BoxGeometry(.32,.035,.05),new T.MeshBasicMaterial({color:0xff9a40}));bar.position.set(.05,stump+0.175,0);g.add(bar);v.bar=bar;
 for(const m of [st,iron,horn]){m.castShadow=true;m.add(new T.Mesh(m.geometry,olMat(0.012)))}
 // 腰掛け
 const seat=new T.Mesh(new T.CylinderGeometry(.22,.25,0.4,10),M.wood2);seat.position.set(base.x,fy+0.2,base.z-0.05);seat.castShadow=true;scene.add(seat);seat.add(new T.Mesh(seat.geometry,olMat(0.012)));
 anvilTop=V(ax,top+0.02,az);forgeWork.push(g,seat);v.anvil=g}
const _m4=new T.Matrix4(),_q=new T.Quaternion(),_q2=new T.Quaternion(),_e=V(),_up=V(0,1,0);
function gaze(head,target){head.parent.updateMatrixWorld(true);head.updateMatrixWorld(true);head.getWorldPosition(_e);
 _m4.lookAt(target,_e,_up);_q.setFromRotationMatrix(_m4);head.parent.getWorldQuaternion(_q2);head.quaternion.copy(_q2.invert().multiply(_q))}
// 絵から作った3Dの村人が読みこめたら、仮の村人と入れ替える
const NPC3D=[];
if(ctx.hunterKit)import('./village-npc.js'+(ctx.ver?'?v='+ctx.ver:'')).then(({loadVillager,poseVillager,SMITH})=>{
 const specs=[['smith',0,{scale:1.0,face:0,kind:'smith',fist:['R']}],['shop',1,{scale:0.9,face:Math.PI/2,kind:'cheer'}],['guild',2,{scale:0.92,face:Math.PI,kind:'bow'}]];
 for(const [id,i,o] of specs)loadVillager(ctx,id,o).then(v=>{v.SMITH=SMITH;const old=NPC[i];old.g.visible=false;
  v.o.position.copy(old.g.position);v.o.rotation.y=o.face;scene.add(v.o);v.kind=o.kind;v.pose=poseVillager;v.face=o.face;
  if(o.kind==='smith')seatSmith(v,poseVillager);
  NPC3D[i]=v}).catch(e=>console.warn('村人の3Dを読み込めません',id,e))});

// ---------- 小物（樽・木箱・俵・薪・桶） ----------
function barrel(x,z,s=1){const g=new T.Group();g.position.set(x,0,z);root.add(g);const prof=[[.3,0],[.36,.2],[.38,.45],[.36,.7],[.3,.9]].map(([a,b])=>new T.Vector2(a*s,b*s));add(g,new T.LatheGeometry(prof,12),M.wood2,null,null,null,0.02);
 for(const y of [.15,.75])add(g,new T.TorusGeometry(.355*s,.025,4,16).rotateX(Math.PI/2),M.iron,[0,y*s,0],null,null,0);add(g,new T.CircleGeometry(.3*s,12).rotateX(-Math.PI/2),M.beam,[0,.9*s,0],null,null,0);pillar(x,z,.4*s)}
function crate(x,z,s=1,ry=0){const g=bx(root,.8*s,.7*s,.8*s,M.plank,[x,.35*s,z],[0,ry,0],1,0.02);block(x,z,.45*s,.45*s,ry)}
function sack(x,z){add(root,SPH,M.straw,[x,.28,z],[0,rr(0,3),0],[.32,.3,.28],0.02)}
function firewood(x,z,ry){const g=new T.Group();g.position.set(x,0,z);g.rotation.y=ry;root.add(g);for(let r=0;r<4;r++)for(let i=0;i<6-r;i++)add(g,CYL8,M.bark,[0,.12+r*.21,(i-(5-r)/2)*.22],[0,0,Math.PI/2],[.1,1.1,.1],0.012);block(x,z,.6,.7,ry)}
barrel(14.6,9.6);barrel(15.3,10.3,.9);crate(14.8,-1.6,1,.3);crate(15.6,-2.4,.8,.1);firewood(17,-4.2,0);
crate(-14.6,9.4,1,-.2);sack(-15.2,-1.2);sack(-14.7,-1.6);sack(-15.4,-2.0);barrel(-14.5,-2.9,.9);
barrel(-8.2,15);crate(7.6,16.2,.9,.4);sack(6.8,15.6);firewood(-11.5,-14,0.75);barrel(11.5,-13,1);crate(-20,-9.2,.9,.5);
// 草むら（まとめて1つの描画）
{const blade=new T.ConeGeometry(0.06,0.45,3).translate(0,0.22,0),N=4200,gm=new T.InstancedMesh(blade,new T.MeshToonMaterial({color:0xffffff,gradientMap:gtex}),N),mm=new T.Matrix4(),q=new T.Quaternion(),cc=new T.Color();let n=0;
 const onPath=(x,z)=>Math.hypot(x,z)<13.2||(Math.abs(x)<3&&z<-10)||(Math.abs(z-3)<2.5&&Math.abs(x)>9&&Math.abs(x)<17)||inBox(x,z);
 for(let t=0;t<N*3&&n<N;t++){const a=rs()*Math.PI*2,r=Math.sqrt(rs())*48,x=Math.sin(a)*r,z=Math.cos(a)*r;if(onPath(x,z))continue;const sc=rr(.6,1.4);q.setFromEuler(new T.Euler(rr(-.25,.25),rr(0,6),rr(-.25,.25)));mm.compose(V(x,groundY(x,z),z),q,V(sc,sc*rr(.8,1.5),sc));gm.setMatrixAt(n,mm);gm.setColorAt(n,cc.set([0x6a8a40,0x7a9a48,0x5a7a36,0x8a8a44][n%4]));n++}
 gm.count=n;gm.receiveShadow=true;scene.add(gm)}
function inBox(x,z){for(const b of BOXES){const dx=x-b.x,dz=z-b.z;const lx=dx*b.c-dz*b.s,lz=dx*b.s+dz*b.c;if(Math.abs(lx)<b.hw&&Math.abs(lz)<b.hd)return true}return false}

// ---------- まとめて軽くする（動かない物を材質ごとに1つのメッシュへ） ----------
function bake(){root.updateMatrixWorld(true);const groups=new Map();const kill=[];
 root.traverse(m=>{if(!m.isMesh)return;kill.push(m);const mats=Array.isArray(m.material)?m.material:[m.material];
  let geo=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();geo.applyMatrix4(m.matrixWorld);
  if(!geo.attributes.uv)geo.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(geo.attributes.position.count*2),2));
  if(!geo.attributes.normal)geo.computeVertexNormals();
  const ol=m.userData.ol??0.025;
  if(mats.length===1||!m.geometry.groups.length){const k=mats[0].uuid+'|'+ol;(groups.get(k)||groups.set(k,{mat:mats[0],ol,geos:[]}).get(k)).geos.push(geo)}
  else for(const gr of m.geometry.groups){const mat=mats[gr.materialIndex];const sub=new T.BufferGeometry();for(const name of ['position','normal','uv']){const a=geo.attributes[name];sub.setAttribute(name,new T.Float32BufferAttribute(a.array.slice(gr.start*a.itemSize,(gr.start+gr.count)*a.itemSize),a.itemSize))}
   const k=mat.uuid+'|'+ol;(groups.get(k)||groups.set(k,{mat,ol,geos:[]}).get(k)).geos.push(sub)}});
 for(const m of kill)m.removeFromParent();
 for(const {mat,ol,geos} of groups.values()){let n=0;for(const g of geos)n+=g.attributes.position.count;const P=new Float32Array(n*3),N=new Float32Array(n*3),U=new Float32Array(n*2);let o=0;
  for(const g of geos){P.set(g.attributes.position.array,o*3);N.set(g.attributes.normal.array,o*3);U.set(g.attributes.uv.array,o*2);o+=g.attributes.position.count}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(P,3));geo.setAttribute('normal',new T.BufferAttribute(N,3));geo.setAttribute('uv',new T.BufferAttribute(U,2));geo.computeBoundingSphere();
  const mesh=new T.Mesh(geo,mat);mesh.castShadow=!(mat.isMeshBasicMaterial);mesh.receiveShadow=true;root.add(mesh);if(ol>0)mesh.add(new T.Mesh(geo,olMat(ol)))}}
// アイテムボックス（集会所の前・装備と道具の出し入れ）
const boxPos=V(5.6,0,12.6);
{const g=new T.Group();g.position.set(boxPos.x,groundY(boxPos.x,boxPos.z),boxPos.z);g.rotation.y=Math.PI+0.35;root.add(g);
 bx(g,1.7,0.78,1.0,M.wood2,[0,0.42,0],null,1);bx(g,1.78,0.1,1.08,M.dark,[0,0.06,0]);
 const lid=bx(g,1.76,0.22,1.06,M.wood2,[0,0.92,0],null,1);
 for(const x of [-0.84,0.84])bx(g,0.08,0.98,1.1,M.iron,[x,0.52,0]);for(const x of [-0.42,0.42])bx(g,0.06,1.0,1.1,M.iron,[x,0.52,0]);
 bx(g,0.26,0.3,0.06,M.iron,[0,0.72,0.53]);bx(g,0.12,0.12,0.04,M.glow,[0,0.68,0.565],null,0,0);
 const cl=bx(g,1.2,0.04,0.8,M.cloth,[0.1,1.05,0],[0,0.2,0]);
 bx(g,0.5,0.32,0.4,M.straw,[1.25,0.16,0.1],[0,0.3,0]);block(boxPos.x,boxPos.z,0.95,0.7,-(Math.PI+0.35))}
bake();

// ---------- 施設（話しかける場所） ----------
const SPOTS=[
 {id:'guild',name:'集会所',verb:'依頼を受ける',x:0,z:14.2,r:3.4,spawn:[0,11.5,Math.PI]},
 {id:'guild',name:'クエスト掲示板',verb:'依頼を見る',x:-5.2,z:12.2,r:2.6},
 {id:'smith',name:'鍛冶屋',verb:'武器・防具を作る',x:smithPos.x-1.6,z:smithPos.z,r:3.0,spawn:[12,4,-Math.PI/2]},
 {id:'shop',name:'よろず屋',verb:'道具を買う',x:shopPos.x+2.6,z:shopPos.z,r:3.0,spawn:[-12,4,Math.PI/2]},
 {id:'box',name:'アイテムボックス',verb:'装備・持ち物を替える',x:boxPos.x,z:boxPos.z-1.2,r:2.2,spawn:[boxPos.x-0.4,boxPos.z-2.6,0]},
 {id:'gate',name:'村の門',verb:'（狩りへは集会所で依頼を受けてね）',x:0,z:-26,r:3.2,spawn:[0,-20,0]},
];

// ---------- 当たり判定（ハンターを押し戻す） ----------
function collide(p,r=0.42){for(const b of BOXES){const dx=p.x-b.x,dz=p.z-b.z;const lx=dx*b.c-dz*b.s,lz=dx*b.s+dz*b.c;// 回転をもどす
  if(Math.abs(lx)<b.hw+r&&Math.abs(lz)<b.hd+r){const px=b.hw+r-Math.abs(lx),pz=b.hd+r-Math.abs(lz);let nx=lx,nz=lz;if(px<pz)nx=Math.sign(lx)*(b.hw+r);else nz=Math.sign(lz)*(b.hd+r);
   p.x=b.x+nx*b.c+nz*b.s;p.z=b.z-nx*b.s+nz*b.c}}
 for(const c of CIRCLES){const dx=p.x-c.x,dz=p.z-c.z,d=Math.hypot(dx,dz),m=c.r+r;if(d<m){p.x=c.x+(d?dx/d:1)*m;p.z=c.z+(d?dz/d:0)*m}}
 const R=30.2,d=Math.hypot(p.x,p.z);if(d>R){p.x*=R/d;p.z*=R/d}}
// カメラが建物にめりこまないよう手前に寄せる
function inside(x,z,y){if(y>9)return false;for(const b of BOXES){const dx=x-b.x,dz=z-b.z;const lx=dx*b.c-dz*b.s,lz=dx*b.s+dz*b.c;if(Math.abs(lx)<b.hw-0.1&&Math.abs(lz)<b.hd-0.1)return true}return false}
const _v=V();function camClip(cam,target){const from=target,to=cam.position;let lo=1;for(let i=1;i<=16;i++){const u=i/16;_v.lerpVectors(from,to,u);if(inside(_v.x,_v.z,_v.y)||_v.y<groundY(_v.x,_v.z)+0.3){lo=(i-1)/16;break}}if(lo<1){cam.position.lerpVectors(from,to,Math.max(0.15,lo))}}

let time=0;
function update(dt,H){time+=dt;updParticles(dt,time);
 const fl=1+Math.sin(time*13)*.08+Math.sin(time*7.3)*.06;fireLight.intensity=60*fl;fireGlow.scale.setScalar(5*fl);forgeLight.intensity=45*(1+Math.sin(time*9)*.1);
 for(const [i,f] of flags.entries()){const p=f.geometry.attributes.position;for(let k=0;k<p.count;k++){const x=p.getX(k);p.setZ(k,Math.sin(time*3+x*3+i)*0.12*x)}p.needsUpdate=true;f.geometry.computeVertexNormals()}
 for(const [i,f] of flames.entries()){f.scale.y=(i<2?1.1-i*.35:.8)*(1+Math.sin(time*(11+i*3)+i)*.18);f.rotation.y=time*(i%2?2:-2);f.scale.x=f.scale.z=(i<2?1.1-i*.35:.8)*(1+Math.sin(time*7+i*2)*.08)}
 for(const [i,l] of hanging.entries())l.rotation.z=Math.sin(time*1.4+i)*0.06;
 // 親方の槌（2拍に1回たたく）
 for(const [i,v] of NPC3D.entries()){if(!v)continue;if(v.pose(v,v.kind,time,dt)&&i===0)strikeT=0.25;
  if(v.kind==='smith'){gaze(v.J.head,anvilTop);continue}// 親方は打つところだけを見る
  const look=H?Math.atan2(H.x-v.o.position.x,H.z-v.o.position.z):0,near=H&&Math.hypot(H.x-v.o.position.x,H.z-v.o.position.z)<5;
  const want=near?Math.atan2(Math.sin(look-v.face),Math.cos(look-v.face)):0;v.hy=(v.hy||0)+(Math.max(-0.9,Math.min(0.9,want))-(v.hy||0))*Math.min(1,dt*4);v.J.head.rotation.y=v.hy}
 const sm=NPC[0],ph=(time*1.3)%1;sm.arms[1].rotation.x=ph<.7?-2.4*Math.sin(ph/.7*Math.PI/2):-2.4*(1-(ph-.7)/.3);sm.arms[1].rotation.x=-sm.arms[1].rotation.x*0.9-0.2;
 if(!NPC3D[0]&&ph<.7&&(ph+dt*1.3)>=.7){strikeT=0.25}
 if(strikeT>0){strikeT-=dt;sparkle()}
 for(const p of sparks){if(!p.s.visible)continue;p.t+=dt;p.v.y-=9*dt;p.s.position.addScaledVector(p.v,dt);if(p.t>.5)p.s.visible=false}
 for(const [i,n] of NPC.entries()){n.g.position.y=(n.o.y||0)+Math.sin(time*2+i)*0.01;
  const look=H?Math.atan2(H.x-n.g.position.x,H.z-n.g.position.z):0,near=H&&Math.hypot(H.x-n.g.position.x,H.z-n.g.position.z)<5;
  const want=near?Math.atan2(Math.sin(look-n.g.rotation.y-Math.PI),Math.cos(look-n.g.rotation.y-Math.PI)):0;n.head.rotation.y+=(Math.max(-1,Math.min(1,want))-n.head.rotation.y)*Math.min(1,dt*4)}}
let strikeT=0;const sparks=[];const sparkMat=new T.SpriteMaterial({map:glowTex,color:0xffd070,blending:T.AdditiveBlending,depthWrite:false,transparent:true});
for(let i=0;i<16;i++){const s=new T.Sprite(sparkMat);s.scale.setScalar(.12);s.visible=false;scene.add(s);sparks.push({s,v:V(),t:0})}
function sparkle(){for(const p of sparks){if(!p.s.visible&&strikeT>0.2){p.s.visible=true;p.s.position.copy(anvilTop);p.v.set(rr(-2,2),rr(1.5,3.5),rr(-2,2));p.t=0}}}

return {update,collide,camClip,spots:SPOTS,groundY};
}
