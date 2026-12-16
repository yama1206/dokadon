import * as THREE from 'three';
import {activeAttackArea,areaProgress} from './boss-battle.js?v=0.72.0';

export class BossTelegraph {
  constructor(scene) {
    this.group=new THREE.Group();
    scene.add(this.group);
    this.disc=new THREE.CircleGeometry(1,40).rotateX(-Math.PI/2);
    this.markerRing=new THREE.RingGeometry(.55,.70,36).rotateX(-Math.PI/2);
    this.warning=new THREE.MeshBasicMaterial({color:0xff192b,transparent:true,opacity:.40,side:THREE.DoubleSide,depthWrite:false});
    // 広がる輪：通る範囲をうすく塗り、今いる所だけ輪で見せる
    this.band=new THREE.RingGeometry(.93,1.05,64).rotateX(-Math.PI/2);
    this.faint=new THREE.MeshBasicMaterial({color:0xff192b,transparent:true,opacity:.17,side:THREE.DoubleSide,depthWrite:false});
    this.marker=new THREE.Mesh(this.markerRing,this.warning);
    this.line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3()]),
      new THREE.LineBasicMaterial({color:0xff303c,depthTest:false,transparent:true,opacity:.85}));
    this.group.add(this.marker,this.line);
    this.shapes=[];
    this.id=null;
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
    for(const area of attack.areas){
      const lane=area.kind==='lane', ring=area.kind==='ring';
      let geometry=this.disc, yaw=0;
      if(lane){
        const length=Math.hypot(area.endX-area.x,area.endZ-area.z), r=area.radius;
        const outline=new THREE.Shape();
        outline.moveTo(r,0);outline.lineTo(r,-length);
        outline.absarc(0,-length,r,0,-Math.PI,true);outline.lineTo(-r,0);
        outline.absarc(0,0,r,Math.PI,0,true);
        geometry=new THREE.ShapeGeometry(outline,12).rotateX(-Math.PI/2);
        yaw=Math.atan2(area.endX-area.x,area.endZ-area.z);
      }
      const mesh=new THREE.Mesh(geometry,ring?this.faint:this.warning);
      mesh.position.set(area.x,.106,area.z);
      if(lane)mesh.rotation.y=yaw;else mesh.scale.setScalar(area.radius);
      const active=new THREE.Mesh(ring?this.band:this.disc,new THREE.MeshBasicMaterial({
        color:attack.kind==='poison'?0x9d5ac4:0xff5042,transparent:true,opacity:ring?.75:.30,depthWrite:false,side:THREE.DoubleSide,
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
    this.marker.visible=this.line.visible=Boolean(telegraph&&position);
    if(position){
      this.marker.position.set(position.x,.135,position.z);
      const points=this.line.geometry.attributes.position;
      points.setXYZ(0,snapshot.boss.x,1.05,snapshot.boss.z);
      points.setXYZ(1,position.x,1.18,position.z);
      points.needsUpdate=true;
      this.line.frustumCulled=false;
    }
    const elapsed=attack.elapsed-attack.windup;
    for(const {area,mesh,active} of this.shapes){
      mesh.visible=telegraph||attacking&&elapsed<(area.from??0);
      active.visible=attacking&&activeAttackArea(area,elapsed);
      const lane=area.kind==='lane', progress=areaProgress(area,elapsed,attack.active);
      if(area.kind==='ring'){mesh.visible=telegraph||attacking&&elapsed<area.until;active.scale.setScalar(area.inner+(area.radius-area.inner)*progress)}
      active.position.set(lane?THREE.MathUtils.lerp(area.x,area.endX,progress):area.x,.104,
        lane?THREE.MathUtils.lerp(area.z,area.endZ,progress):area.z);
    }
  }
}
