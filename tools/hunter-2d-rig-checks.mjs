// Math and mock projection checks for the visual-only bridge.
export function checkRig({PART_SEGMENTS,ndcToPixel,segmentPose,partTransform,sortParts,createRigProjector}){
  let count=0;
  function check(ok,label){if(!ok)throw Error(label);count++}
  const near=(a,b)=>Math.abs(a-b)<1e-8;
  check(Object.keys(PART_SEGMENTS).length===15,'15 parts including paired limbs');
  check(ndcToPixel({x:0,y:0,z:.5},800,600).x===400,'center x');
  check(ndcToPixel({x:-1,y:1,z:0},800,600).y===0,'top left');
  check(ndcToPixel({x:1,y:-1,z:0},800,600).y===600,'bottom right');
  check(ndcToPixel({x:NaN,y:0,z:0},800,600)===null,'invalid projection');
  check(ndcToPixel({x:0,y:0,z:0},0,600)===null,'empty canvas');
  const a={x:10,y:20,depth:.3},b={x:10,y:30,depth:.5};
  const p=segmentPose(a,b);
  check(near(p.length,10)&&near(p.angle,Math.PI/2)&&near(p.depth,.4),'segment pose');
  check(segmentPose(a,a)===null,'collapsed segment');
  check(segmentPose(null,b)===null,'missing joint');
  const c={x:100,y:200,depth:.1},d={x:120,y:200,depth:.2};
  const m=partTransform(a,b,c,d);
  const apply=(t,v)=>({x:t.a*v.x+t.c*v.y+t.e,y:t.b*v.x+t.d*v.y+t.f});
  const v0=apply(m,a),v1=apply(m,b);
  check(near(v0.x,c.x)&&near(v0.y,c.y),'pivot matches');
  check(near(v1.x,d.x)&&near(v1.y,d.y),'endpoint matches');
  check(near(m.scale,2),'scale');
  check(partTransform(a,a,c,d)===null,'invalid source anchors');
  check(partTransform(a,b,c,{x:1000,y:200,depth:.2}).scale===3,'max scale clamp');
  check(partTransform(a,b,c,{x:100.01,y:200,depth:.2}).scale===.15,'min scale clamp');
  const parts=[{id:'near',depth:.1},{id:'far',depth:.8},{id:'tie2',depth:.5,order:2},{id:'tie1',depth:.5,order:1}];
  check(sortParts(parts).map(x=>x.id).join(',')==='far,tie1,tie2,near','stable depth order');
  check(parts[0].id==='near','input order unchanged');
  class V{
    set(x,y,z){Object.assign(this,{x,y,z});return this}
    copy(v){return this.set(v.x,v.y,v.z)}
    applyMatrix4(){return this}
    project(){this.z=.5;return this}
  }
  const bone=(x,y,z)=>({getWorldPosition(v){return v.set(x,y,z)},localToWorld(v){return v.set(x+v.x,y+v.y,z+v.z)}});
  const o={...bone(0,0,-2),updateMatrixWorld(){}};
  const cam={near:.1,matrixWorldInverse:{},updateMatrixWorld(){}};
  const J={uArmL:bone(0,.5,-2),fArmL:bone(.2,.2,-2),handL:bone(.4,.1,-2),head:bone(0,.8,-2),footR:bone(0,0,1)};
  const project=createRigProjector({Vector3:V});
  const frame=project({o,J},cam,800,600);
  check(frame.parts.some(p=>p.id==='uArmL'),'projected upper arm');
  check(frame.parts.some(p=>p.id==='handL'),'virtual hand tip');
  check(frame.parts.some(p=>p.id==='head'),'virtual head tip');
  check(!frame.points.footR&&!frame.points.toeR,'reject behind-camera joints');
  check(frame.points.ground.x===400&&frame.points.ground.y===300,'ground anchor');
  check(project({o,J},cam,0,600)===null,'invalid viewport');
  return count;
}
