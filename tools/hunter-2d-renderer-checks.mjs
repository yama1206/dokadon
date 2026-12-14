// Pure renderer checks. No WebGL or external dependencies required.
const assert=(condition,message)=>{if(!condition)throw Error(message)};
export function checkRenderer({directionIndex,directionFromCamera,createRabbitDisplay}){
  let count=0;
  const check=(ok,message)=>{assert(ok,message);count++};
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    check(directionIndex(a)===i,'direction '+i);
    check(directionIndex(a+2*Math.PI)===i,'wrapped direction '+i);
    check(directionFromCamera({x:Math.sin(a),z:Math.cos(a)},{x:0,z:0},0)===i,'camera direction '+i);
  }
  check(directionIndex(-Math.PI/4)===7,'negative angle');
  check(directionIndex(Math.PI/8+.02,0)===0,'boundary hysteresis');
  check(directionIndex(Math.PI/8+.06,0)===1,'leave hysteresis');
  check(directionFromCamera({x:0,z:0},{x:0,z:0},0,3)===3,'degenerate camera');
  check(directionFromCamera({x:1,z:0},{x:0,z:0},Math.PI/2)===0,'hunter rotation');
  const vec=()=>({set(...values){this.values=values}});
  class Resource{constructor(arg){Object.assign(this,arg);this.offset=vec();this.repeat=vec()}dispose(){this.disposed=true}}
  class Object3D{constructor(geometry,material){this.geometry=geometry;this.material=material;this.center=vec();this.scale=vec();this.position={x:0,y:0,z:0};this.rotation={};this.visible=true}}
  const T={Texture:Resource,SpriteMaterial:Resource,Sprite:Object3D,Mesh:Object3D,CircleGeometry:Resource,MeshBasicMaterial:Resource};
  const body={visible:true},armor={visible:true},initiallyHidden={visible:false},weapon={visible:true},children=[weapon];
  const hunter={skinned:true,yaw:0,base:{meshes:[body]},active:{head:[{meshes:[armor,initiallyHidden]}]},equip:{head:'forest_rabbit'},o:{position:{x:0,z:0},add(...nodes){children.push(...nodes)},remove(...nodes){for(const n of nodes){const i=children.indexOf(n);if(i>=0)children.splice(i,1)}}}};
  const opts={slots:[['head','頭']],recipe:id=>({modelSet:id})};
  const cam={position:{x:0,z:1}};
  check(createRabbitDisplay(T,hunter,null,opts)===null,'missing atlas fallback');
  const display=createRabbitDisplay(T,hunter,{},opts);
  check(display.update(cam)&&!body.visible&&!armor.visible&&!initiallyHidden.visible&&weapon.visible,'sprite hides only body meshes');
  check(display.direction===0,'front direction');
  cam.position.z=-1;
  check(display.update(cam)&&display.direction===4,'back direction');
  hunter.equip.head='other';
  check(!display.update(cam)&&body.visible&&armor.visible&&!initiallyHidden.visible&&weapon.visible,'mixed outfit restores visibility');
  hunter.equip.head='forest_rabbit';display.update(cam);
  display.dispose();
  check(body.visible&&armor.visible&&!initiallyHidden.visible&&children.length===1&&children[0]===weapon,'dispose restores rig');
  return count;
}
