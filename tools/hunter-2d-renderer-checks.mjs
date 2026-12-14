// Pure renderer checks. No WebGL or external dependencies required.
const assert=(condition,message)=>{if(!condition)throw Error(message)};
export function checkRenderer({directionIndex,directionFromCamera,createRabbitDisplay,atlasLayout,atlasFrame,atlasCandidates,directionBlend,directionNames}){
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
  for(const [n,w,h] of [[8,1024,1024],[16,1024,2048],[32,2048,2048]]){
    const layout=atlasLayout({width:w,height:h});
    check(layout?.count===n,'layout '+n);
    check(directionNames(n).length===n,'labels '+n);
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n;
      check(directionIndex(a,-1,n)===i,'direction '+n+'/'+i);
      const frame=atlasFrame(layout,i);
      check(frame.x>=0&&frame.x+256<=w&&frame.y>=0&&frame.y+512<=h&&frame.v>=0,'UV bounds '+n+'/'+i);
    }
    const end=directionBlend(-Math.PI/n,n);
    check(end.a===n-1&&end.b===0&&Math.abs(end.mix-.5)<1e-8,'blend wrap '+n);
    check(directionIndex(Math.PI/2,-1,n)===n/4,'side '+n);
  }
  check(atlasLayout({width:512,height:512})===null,'reject wrong size');
  check(atlasCandidates('auto').join(',')==='32,16,8','auto fallback');
  check(atlasCandidates('16').join(',')==='16,8','16 fallback');
  check(atlasCandidates('8').join(',')==='8','8 comparison');
  const vec=()=>({set(...values){this.values=values}});
  class Resource{constructor(arg){Object.assign(this,arg);this.offset=vec();this.repeat=vec()}dispose(){this.disposed=true}}
  class Object3D{constructor(geometry,material){this.geometry=geometry;this.material=material;this.center=vec();this.scale=vec();this.position={x:0,y:0,z:0};this.rotation={};this.visible=true}}
  const T={Vector2:class{set(...values){this.values=values}},Texture:Resource,SpriteMaterial:Resource,Sprite:Object3D,Mesh:Object3D,CircleGeometry:Resource,MeshBasicMaterial:Resource};
  const body={visible:true},armor={visible:true},initiallyHidden={visible:false},weapon={visible:true},children=[weapon];
  const hunter={skinned:true,yaw:0,base:{meshes:[body]},active:{head:[{meshes:[armor,initiallyHidden]}]},equip:{head:'forest_rabbit'},o:{position:{x:0,z:0},add(...nodes){children.push(...nodes)},remove(...nodes){for(const n of nodes){const i=children.indexOf(n);if(i>=0)children.splice(i,1)}}}};
  const opts={slots:[['head','頭']],recipe:id=>({modelSet:id})};
  const cam={position:{x:0,z:1}};
  check(createRabbitDisplay(T,hunter,null,opts)===null,'missing atlas fallback');
  const display=createRabbitDisplay(T,hunter,{width:1024,height:1024},opts);
  check(display.update(cam)&&!body.visible&&!armor.visible&&!initiallyHidden.visible&&weapon.visible,'sprite hides only body meshes');
  check(display.direction===0,'front direction');
  cam.position.z=-1;
  check(display.update(cam)&&display.direction===4,'back direction');
  hunter.equip.head='other';
  check(!display.update(cam)&&body.visible&&armor.visible&&!initiallyHidden.visible&&weapon.visible,'mixed outfit restores visibility');
  hunter.equip.head='forest_rabbit';display.update(cam);
  display.dispose();
  check(body.visible&&armor.visible&&!initiallyHidden.visible&&children.length===1&&children[0]===weapon,'dispose restores rig');
  for(const [n,w,h] of [[16,1024,2048],[32,2048,2048]]){
    const d=createRabbitDisplay(T,hunter,{width:w,height:h},opts);
    cam.position={x:1,z:0};
    check(d.count===n&&d.update(cam)&&d.direction===n/4,'multi-atlas render '+n);
    const sprite=children.find(o=>o.name==='rabbit2d-display');
    check(sprite.geometry.map.repeat.values[1]===512/h,'atlas UV repeat '+n);
    d.dispose();
  }
  const blend=createRabbitDisplay(T,hunter,{width:1024,height:1024},{...opts,blend:true});
  cam.position={x:Math.sin(-Math.PI/8),z:Math.cos(-Math.PI/8)};
  blend.update(cam);
  const material=children.find(o=>o.name==='rabbit2d-display').geometry;
  const shader={uniforms:{},fragmentShader:'#include <map_fragment>'};
  material.onBeforeCompile(shader);
  check(Math.abs(shader.uniforms.rabbitMix.value-.5)<1e-8,'GPU blend fraction');
  check(shader.uniforms.rabbitOffset.value.values[0]===-.75&&shader.uniforms.rabbitOffset.value.values[1]===.5,'GPU blend wrap UV');
  check(shader.fragmentShader.includes('c0.rgb*c0.a'),'alpha weighted shader');
  blend.dispose();
  return count;
}
