// ===== 村人（ChatGPTの正面・背中の絵 → Hunyuan3Dの形 → ハンターと同じ骨組み） =====
// 形は Tポーズ。正面と背中の絵を前後から投影して色をつけ、骨からの距離で重みをつける。
export async function loadVillager(ctx,id,o){
 const {T,gtex,olMat,hunterKit:{makeHunterRig,HN,SK}}=ctx;
 const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),clamp=(v,a,b)=>v<a?a:v>b?b:v,ss=T.MathUtils.smoothstep;
 const q='?v='+(ctx.ver||'');
 const {GLTFLoader}=await import('./lib/jsm/loaders/GLTFLoader.js');
 const tl=new T.TextureLoader(),tex=src=>new Promise((ok,ng)=>tl.load(src,t=>{t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;ok(t)},undefined,ng));
 const [gl,front,back]=await Promise.all([new GLTFLoader().loadAsync(`img/3d/npc/${id}.glb${q}`),tex(`img/3d/npc/${id}_front.webp${q}`),tex(`img/3d/npc/${id}_back.webp${q}`)]);
 let geo;gl.scene.updateMatrixWorld(true);gl.scene.traverse(m=>{if(m.isMesh&&!geo){geo=m.geometry.clone().applyMatrix4(m.matrixWorld)}});
 gl.scene.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.dispose?.()}});
 if(o.turn)geo.rotateY(o.turn);
 geo.computeBoundingBox();const bb=geo.boundingBox,pos=geo.attributes.position,n=pos.count;
 // 腕の高さ（いちばん横に張り出した頂点の平均の高さ）
 const maxX=Math.max(-bb.min.x,bb.max.x),cx=(bb.min.x+bb.max.x)/2,cz=(bb.min.z+bb.max.z)/2;
 let ay=0,ac=0;for(let i=0;i<n;i++)if(Math.abs(pos.getX(i)-cx)>maxX*0.85){ay+=pos.getY(i);ac++}ay/=ac||1;
 const rig=makeHunterRig(),{J,seg,skel}=rig;
 const shoulderY=seg.uArmL[0].y,tip=seg.handL[1].x;
 const s=shoulderY/(ay-bb.min.y),tipM=(maxX-0)*s,k=(tip-0.24)/Math.max(0.1,tipM-0.24);
 const uvF=new Float32Array(n*2),uvB=new Float32Array(n*2),wg=new Float32Array(n);
 geo.computeVertexNormals();const nor=geo.attributes.normal;
 const W=bb.max.x-bb.min.x,Hh=bb.max.y-bb.min.y;
 for(let i=0;i<n;i++){const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
  const u=(x-bb.min.x)/W,v=(y-bb.min.y)/Hh;uvF[i*2]=u;uvF[i*2+1]=v;uvB[i*2]=1-u;uvB[i*2+1]=v;wg[i]=clamp((nor.getZ(i)+0.35)/0.7,0,1);
  let X=(x-cx)*s;const ax=Math.abs(X);if(ax>0.24)X=Math.sign(X)*(0.24+(ax-0.24)*k);
  pos.setXYZ(i,X,(y-bb.min.y)*s,(z-cz)*s)}
 // 握りこぶし：指先を手首の方へ縮めて丸める（槌を握らせる手）
 for(const sd of o.fist||[]){const [w0,w1]=seg['hand'+sd],dir=V().subVectors(w1,w0).normalize(),p=V(),off=V();
  for(let i=0;i<n;i++){p.set(pos.getX(i),pos.getY(i),pos.getZ(i));off.subVectors(p,w0);const al=off.dot(dir);if(al<=0.01)continue;
   off.addScaledVector(dir,-al).multiplyScalar(0.85);const na=0.01+(al-0.01)*0.32;p.copy(w0).addScaledVector(dir,na).add(off);pos.setXYZ(i,p.x,p.y,p.z)}}
 geo.setAttribute('uvF',new T.BufferAttribute(uvF,2));geo.setAttribute('uvB',new T.BufferAttribute(uvB,2));geo.setAttribute('wgt',new T.BufferAttribute(wg,1));
 geo.computeVertexNormals();
 // 重み：腕は腕の骨だけ、腰より下は脚、それ以外は胴と頭
 const bi=new Uint16Array(n*4),bw=new Float32Array(n*4),p=V(),ab=V(),ap=V();
 const segD=(name)=>{const [a,b]=seg[name];ab.subVectors(b,a);ap.subVectors(p,a);const t=clamp(ap.dot(ab)/ab.lengthSq(),0,1);return ap.addScaledVector(ab,-t).length()};
 const body=['hips','spine','chest','neck','head'];
 for(let i=0;i<n;i++){p.set(pos.getX(i),pos.getY(i),pos.getZ(i));const side=p.x>0?'L':'R';
  let cand;if(Math.abs(p.x)>0.26&&Math.abs(p.y-shoulderY)<0.42)cand=['uArm'+side,'fArm'+side,'hand'+side];
  else if(p.y<0.86)cand=['thigh'+side,'shin'+side,'foot'+side,'hips'];
  else cand=Math.abs(p.x)>0.17&&p.y>shoulderY-0.2?[...body,'uArm'+side]:body;
  const ds=cand.map(nm=>[nm,segD(nm)]).sort((a,b)=>a[1]-b[1]);
  const w0=1/Math.pow(ds[0][1]+0.02,4),w1=ds[1]?1/Math.pow(ds[1][1]+0.02,4):0,t=w0+w1;
  bi[i*4]=HN.indexOf(ds[0][0]);bw[i*4]=w0/t;if(ds[1]){bi[i*4+1]=HN.indexOf(ds[1][0]);bw[i*4+1]=w1/t}}
 geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(bi,4));geo.setAttribute('skinWeight',new T.Float32BufferAttribute(bw,4));
 // 前と後ろの絵を投影するセル塗りの材質
 const mat=new T.MeshToonMaterial({gradientMap:gtex,color:0xffffff});
 mat.onBeforeCompile=sh=>{sh.uniforms.texF={value:front};sh.uniforms.texB={value:back};
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 uvF;attribute vec2 uvB;attribute float wgt;varying vec2 vUvF;varying vec2 vUvB;varying float vW;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvUvF=uvF;vUvB=uvB;vW=wgt;');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D texF;uniform sampler2D texB;varying vec2 vUvF;varying vec2 vUvB;varying float vW;')
   .replace('#include <map_fragment>','diffuseColor.rgb*=mix(texture2D(texB,vUvB).rgb,texture2D(texF,vUvF).rgb,vW);')};
 mat.customProgramCacheKey=()=>'npcproj';
 const mesh=new T.SkinnedMesh(geo,mat),line=new T.SkinnedMesh(geo,olMat(0.008));
 for(const m of [mesh,line]){m.frustumCulled=false;rig.o.add(m);m.bind(skel,new T.Matrix4())}
 mesh.castShadow=true;
 for(const nm in SK.bind)J[nm].rotation.set(0,0,0);
 rig.o.scale.setScalar(o.scale||1);
 return {...rig,mesh,dispose(){geo.dispose();mat.dispose();front.dispose();back.dispose()}};
}

// 立ち姿・槌振り・手を前で重ねる、などのポーズ（腕は下ろした形が回転0）
export function poseVillager(v,kind,time,dt){const J=v.J;const s=Math.sin(time*1.6)*0.02;
 const set=(nm,x,y,z)=>J[nm].rotation.set(x,y,z);
 set('spine',s,0,0);set('chest',s*0.5,0,0);
 set('thighL',0,0,0.04);set('thighR',0,0,-0.04);set('shinL',0,0,0);set('shinR',0,0,0);
 if(kind==='smith'){// 低い腰掛けに座り、目の前の低い金床を右手の槌で叩く。左手は火ばさみで鉄を押さえる
  const ph=(time*0.9)%1;let up;if(ph<0.15)up=0;else if(ph<0.72)up=T_ease((ph-0.15)/0.57);else up=1-Math.pow((ph-0.72)/0.28,2);
  set('thighL',-1.45,0,0.12);set('thighR',-1.45,0,-0.12);set('shinL',1.5,0,0);set('shinR',1.5,0,0);set('footL',-0.05,0,0);set('footR',-0.05,0,0);
  set('spine',0.28,0,0);set('chest',0.12-0.1*up,0,0);set('head',0.35-0.15*up,0,0);
  set('uArmR',-(SMITH.armDown+(SMITH.armUp-SMITH.armDown)*up),0,-0.12);set('fArmR',-(SMITH.foreDown+(SMITH.foreUp-SMITH.foreDown)*up),0,0);set('handR',SMITH.wrist,0,0);
  set('uArmL',-0.75,0,0.22);set('fArmL',-0.75,0,-0.25);set('handL',0.2,0,0);
  return ph<0.72?0:(ph+dt*0.9>=1?1:0)}
 if(kind==='bow'){// 手を前で重ねて静かに立つ
  set('uArmL',-0.28,0,0.22);set('fArmL',-1.05,0,-0.55);set('uArmR',-0.28,0,-0.22);set('fArmR',-1.05,0,0.55);return 0}
 // 元気に立つ（ときどき手を振る）
 const wave=Math.max(0,Math.sin(time*0.7))>0.85?Math.sin(time*9)*0.35:0;
 set('uArmL',0,0,0.12);set('fArmL',-0.25,0,0);
 if(wave){set('uArmR',0,0,-2.5);set('fArmR',0,0,-0.3+wave)}else{set('uArmR',0,0,-0.12);set('fArmR',-0.25,0,0)}
 return 0}
export const SMITH={armDown:0.55,armUp:1.95,foreDown:0.55,foreUp:1.25,wrist:0.35,drop:0.47};
function T_ease(u){return u*u*(3-2*u)}
