import * as THREE from 'three';
import {activeAttackArea,areaProgress} from './boss-battle.js?v=0.173.0';

// 両端が丸い帯（z が 0 から length まで）
function laneGeometry(r,length){
  const rows=[],position=[],index=[],middle=Math.max(1,Math.ceil(length/1.2));
  for(let i=0;i<8;i++)rows.push([-r*Math.cos(i/8*Math.PI/2),r*Math.sin(i/8*Math.PI/2)]);
  for(let i=0;i<=middle;i++)rows.push([length*i/middle,r]);
  for(let i=1;i<=8;i++)rows.push([length+r*Math.sin(i/8*Math.PI/2),r*Math.cos(i/8*Math.PI/2)]);
  rows.forEach(([z,half],i)=>{
    for(let j=0;j<=4;j++)position.push(half*(j/2-1),0,z);
    if(i)for(let j=0;j<4;j++){const b=i*5+j,a=b-5;index.push(a,b,a+1,a+1,b,b+1)}
  });
  return new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(position,3)).setIndex(index);
}

// 毒の沼：紫のどろっとした水。ふちが明るく、泡がわく
function poisonMaterial(time){
  return new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{time},
    vertexShader:`#include <common>
      varying vec2 vDisc,vGround;
      void main(){vDisc=position.xz;vGround=(modelMatrix*vec4(position,1.)).xz;
        #include <begin_vertex>
        #include <project_vertex>
      }`,
    fragmentShader:`uniform float time;varying vec2 vDisc,vGround;
      void main(){
        float r=length(vDisc),flow=.5+.25*sin(vGround.x*1.7+sin(vGround.y*1.3+time)*1.4)+.25*sin(vGround.y*2.1-vGround.x*.6-time*.8);
        vec3 col=mix(vec3(.15,.015,.28),vec3(.40,.07,.62),flow);
        vec2 cell=floor(vGround*1.6),at=fract(vGround*1.6)-.5;
        float seed=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453),age=fract(time*.55+seed*7.),size=.3*age,d=length(at-(seed-.5)*.35);
        float bubble=step(.45,seed)*(1.-smoothstep(.8,1.,age))*(smoothstep(size-.07,size-.02,d)*(1.-smoothstep(size,size+.04,d)));
        col+=vec3(.55,.25,.75)*bubble;
        col=mix(col,vec3(.72,.22,1.),smoothstep(.86,.97,r)*.85);
        gl_FragColor=vec4(col,.82*(1.-smoothstep(.985,1.,r)));
        #include <colorspace_fragment>
      }`});
}

export class BossTelegraph {
  constructor(scene) {
    this.group=new THREE.Group();
    scene.add(this.group);
    // 起伏のある地面に沿うように、印の面を細かく分ける（大きさと位置は同じ）
    this.disc=new THREE.RingGeometry(0,1,40,8).rotateX(-Math.PI/2);
    this.markerRing=new THREE.RingGeometry(.55,.70,36).rotateX(-Math.PI/2);
    this.warning=new THREE.MeshBasicMaterial({color:0xff192b,transparent:true,opacity:.40,side:THREE.DoubleSide,depthWrite:false});
    // 広がる輪：通る範囲をうすく塗り、今いる所だけ輪で見せる
    this.band=new THREE.RingGeometry(.93,1.05,64).rotateX(-Math.PI/2);
    this.faint=new THREE.MeshBasicMaterial({color:0xff192b,transparent:true,opacity:.17,side:THREE.DoubleSide,depthWrite:false});
    // 押し返せる攻撃（ジャストガードで獣がひるむ）は金色。parry：ガードできる武器を持っているか
    this.gold=new THREE.MeshBasicMaterial({color:0xffb514,transparent:true,opacity:.5,side:THREE.DoubleSide,depthWrite:false});
    this.parry=false;
    this.marker=new THREE.Mesh(this.markerRing,this.warning);
    this.line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3()]),
      new THREE.LineBasicMaterial({color:0xff303c,depthTest:false,transparent:true,opacity:.85}));
    this.group.add(this.marker,this.line);
    this.shapes=[];
    this.time={value:0};
    this.id=null;
    this.enabled=true; // false：予告（赤い印と、ねらわれた人への線）だけ消す。出ている毒や水は残す
  }

  clearAreas() {
    for(const {mesh,active} of this.shapes){
      this.group.remove(mesh,active);
      if(mesh.geometry!==this.disc&&mesh.geometry!==this.band)mesh.geometry.dispose();
      active.material.dispose();
    }
    this.shapes=[];
  }

  setAreas(attack) {
    this.clearAreas();
    if(!attack)return;
    const gold=Boolean(attack.parry&&this.parry);
    this.marker.material=gold?this.gold:this.warning;this.line.material.color.set(gold?0xffc53a:0xff303c);
    for(const area of attack.areas){
      const lane=area.kind==='lane', ring=area.kind==='ring';
      let geometry=this.disc, yaw=0;
      if(lane){
        const length=Math.hypot(area.endX-area.x,area.endZ-area.z), r=area.radius;
        geometry=laneGeometry(r,length);
        yaw=Math.atan2(area.endX-area.x,area.endZ-area.z);
      }
      const mesh=new THREE.Mesh(geometry,ring?this.faint:gold?this.gold:this.warning);
      mesh.position.set(area.x,.106,area.z);
      if(lane)mesh.rotation.y=yaw;else mesh.scale.setScalar(area.radius);
      const active=new THREE.Mesh(ring?this.band:this.disc,attack.kind==='poison'&&!ring?poisonMaterial(this.time):new THREE.MeshBasicMaterial({
        color:attack.kind==='poison'?0xa030e0:gold?0xffd257:0xff5042,transparent:true,opacity:ring?.75:.30,depthWrite:false,side:THREE.DoubleSide,
      }));
      active.scale.setScalar(area.radius);
      // 半透明の地面の模様より後に描く（先に描かれると、予告が薄く見える）
      mesh.renderOrder=2;active.renderOrder=3;
      this.group.add(mesh,active);
      this.shapes.push({area,mesh,active});
    }
  }

  update(snapshot,local) {
    const attack=snapshot?.attack;
    if((attack?.id??null)!==this.id){
      this.id=attack?.id??null;
      this.setAreas(attack);
    }
    const telegraph=snapshot?.phase==='telegraph';
    const attacking=snapshot?.phase==='attack';
    this.group.visible=Boolean(attack&&(telegraph||attacking));
    if(!this.group.visible)return;
    const target=snapshot.players.find(player=>player.id===attack.targetPlayerId);
    const position=target?.id===local.id?local:target;
    this.marker.visible=this.line.visible=Boolean(this.enabled&&telegraph&&position);
    if(position){
      this.marker.position.set(position.x,.135,position.z);
      const points=this.line.geometry.attributes.position;
      points.setXYZ(0,snapshot.boss.x,1.05,snapshot.boss.z);
      points.setXYZ(1,position.x,1.18,position.z);
      points.needsUpdate=true;
      this.line.frustumCulled=false;
    }
    const elapsed=attack.elapsed-attack.windup;
    this.time.value=attack.elapsed;
    for(const {area,mesh,active} of this.shapes){
      mesh.visible=this.enabled&&(telegraph||attacking&&elapsed<(area.from??0));
      active.visible=attacking&&activeAttackArea(area,elapsed);
      const lane=area.kind==='lane', progress=areaProgress(area,elapsed,attack.active);
      if(area.kind==='ring'){mesh.visible=this.enabled&&(telegraph||attacking&&elapsed<area.until);active.scale.setScalar(area.inner+(area.radius-area.inner)*progress)}
      active.position.set(lane?THREE.MathUtils.lerp(area.x,area.endX,progress):area.x,.104,
        lane?THREE.MathUtils.lerp(area.z,area.endZ,progress):area.z);
    }
  }
}
