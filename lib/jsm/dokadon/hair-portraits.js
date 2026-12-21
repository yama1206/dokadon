// Hair guides in millimetres, relative to the eye line. X is screen right,
// Z is towards the viewer.
import * as T from 'three';
const {smoothstep:step,lerp:mix}=T.MathUtils;
const {sin,cos,PI,abs}=Math,rad=PI/180;
const vec=([x,y,z])=>new T.Vector3(x*.001,1.769+y*.001,z*.001);
const bell=x=>Math.exp(-x*x);
const forward=()=>new T.Vector3(0,0,1);
const radial=p=>new T.Vector3(p.x,(p.y-1.804)*.8, p.z+.022).normalize();
const shade=hex=>new T.Color(hex).toArray();
// Crown radii, side and rear hem heights, part offset, back section start.
const cuts={
 skyBob:[108,119,-73,-92,23,55],
 plait:[97,117,-29,-55,-3,82],
 sweep:[101,120,-174,-209,24,57],
 halfUp:[101,124,-267,-318,-10,79],
 raven:[99,105,-87,-103,6,90],
 petal:[103,120,-105,-104,2,53],
 indigo:[101,124,-294,-354,-5,65],
 coil:[94,110,-18,-50,12,80],
 violetBun:[98,116,-24,-66,3,75],
 wave:[99,114,-80,-73,-16,55]
};
export function portraitHair(b,id,{far,headgear,rgb}){
 const [rx,ry,side,nape,part,start]=cuts[id],rz=rx+13;
 const visor=headgear==='leather-brim',short=id==='raven'||id==='skyBob'||id==='petal'||id==='wave';
 const gathered=id==='violetBun'||id==='plait'||id==='coil',steps=far?7:16;
 const count=()=>b.pos.length/3;
 let sequence=0;
 // Elongated oval sections follow a guide curve. The outer ridges carry a
 // broken band of highlights and narrow, shaded divisions between locks.
 function lock(path,w,{flat=.33,tip=.55,shine=1,normal=radial,samples=steps,tint,root=.34,end=.015}={}){
  const curve=new T.CatmullRomCurve3(path.map(vec));
  const points=curve.getPoints(samples),phase=sequence++*2.39996;
  const width=t=>w*.001*mix(root,1,step(t,0,.30))*mix(1,end,step(t,tip,1)**1.35);
  const light=(t,p)=>{
   const h=(p.y-1.769)*1000;
   return shine*(.93+.055*sin(phase)+.14*sin(PI*t)-.13*step(t,.73,1)
    +(.36+.14*sin(phase*4))*bell((h-78-4*sin(phase))/15)+.09*bell((h+49)/17));
  };
  if(tint!==undefined)light.tint=shade(tint);
  b.tube(points,width,t=>Math.max(.00014,width(t)*flat),normal,light);
 }
 const profile=(a,phi,r=0)=>[sin(a)*(rx+r)*sin(phi)+part*(1-sin(phi)),35+(ry+r)*cos(phi),-22+cos(a)*(rz+r)*sin(phi)];
 if(!visor){
  // Continuous inner shell, including a curved hairline and a tucked nape.
  const cols=far?26:52,rows=far?8:15,base=count();
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
   const a=(i/cols-.5)*2*PI,f=abs(a/rad),v=j/rows;
   const hairline=id==='violetBun'?106-68*step(f,7,64):id==='sweep'?109-30*step(f,15,64):id==='indigo'?53+4*cos(3*a):id==='skyBob'?51-12*step(f,36,61):id==='raven'?76-24*step(f,5,41):id==='coil'?54+8*sin(3*a):68+5*cos(4*a);
   const low=id==='raven'?mix(hairline,20,step(f,44,77))-98*step(f,88,124)
    :gathered?mix(hairline,12,step(f,48,84))-74*step(f,86,148)
    :mix(hairline,short?-46:-63,step(f,52,92))-19*step(f,100,176);
   const phi=Math.acos((low-35)/(low<35?151:ry))*v;
   const pt=profile(a,phi);
   if(id==='skyBob')pt[2]-=6*step(v,.66,1)*(1-step(f,7,43));
   if(phi>PI/2){
    pt[1]=35+151*cos(phi);
    if(id==='raven'){
     const k=1-.24*step(-pt[1],0,80);
     pt[0]*=k;pt[2]=-22+(pt[2]+22)*k;
    }
    if(gathered){
     const k=1-.45*step(-pt[1],6,72);
     pt[0]*=k;pt[2]=-22+(pt[2]+22)*k;
    }
   }
   const p=vec(pt);b.pos.push(p.x,p.y,p.z);b.uv.push(i/cols*9,v);
   const value=.81+.045*sin(23*a+v)+.17*bell((pt[1]-79)/19);
   b.shade.push(...rgb.map(c=>c*value));
   if(i<cols&&j<rows){const k=base+j*(cols+1)+i;b.index.push(k,k+cols+1,k+1,k+1,k+cols+1,k+cols+2)}
  }
 }
 const rearStart=count();
 if(!visor&&!gathered){
  // Outer locks share a dome but have independent guides below the ears.
  const n=far?14:21,delta=(360-2*start)/n;
  for(let i=0;i<n;i++){
   const a=(start+delta*(i+.5))*rad,phase=i*2.4;
   const x=sin(a),z=cos(a),k=step(-z,-.36,1);
   const length=mix(side,nape,k)+(short?7:14)*sin(phase)+4*cos(2*phase);
   const r=2+1.7*sin(phase);
   const path=[.01,.43,.9,1.28,1.57].map(phi=>profile(a+.08*cos(phi)*sin(phase),phi,r));
   const guide=(h,w,d,swing=0)=>[x*w+swing,h,-22+z*d];
   if(id==='raven'){
    const tuck=step(-z,-.1,.94);
    path.push(guide(-4,102,119,4*cos(phase)),guide(-51,95,102,5*sin(phase)),
     guide(-74,86,84,6*cos(phase)),guide(length+4*sin(phase),85+12*sin(phase),75+13*cos(phase),6*sin(phase)));
    for(const p of path)p[2]-=(1-tuck)*step(-p[1],-75,-4)*38;
   }else if(id==='skyBob'){
    path.push(guide(-8,108,121),guide(-50,98,109,3*sin(phase)),guide(length+5,74,72,4*cos(phase)));
   }else if(id==='petal'){
    path.push(guide(-16,109,123),guide(-55,114,128,4*sin(phase)),guide(-84,104,111,7*sin(phase)),guide(length,86,87,12*sin(phase)));
   }else if(id==='wave'){
    const swing=sin(phase)*3,offset=7*cos(phase),curl=sin(phase+4)*3;
    path.push(guide(18+offset,102+curl,115+curl,6+swing),
     guide(-10+offset,100-curl,111-curl,-4+swing),guide(-38+offset,107+curl,119+curl,5+swing),
     guide(-60+offset*.58,99,110,-2+swing),guide(length+offset*.4,87+15*sin(phase),98+14*sin(phase),-7));
   }else{
    const flick=sin(phase)*9,d=id==='sweep'?.55:1.18;
    path.push(guide(-32,rx+3,rz+3,flick*.27));
    // Gradually route long sections behind the shoulders.
    for(const t of [.18,.46,.74,1]){
     const h=mix(-32,length,t),wave=sin(t*7+phase*.18)*t*(id==='sweep'?.55:1);
     const w=rx+(id==='sweep'?9:24)*step(t,0,.77)-23*step(t,.75,1)+17*wave;
     const back=mix(-22+z*rz,-100+z*62,step(t,0,.61));
     path.push([x*w+flick*t+wave*9,h,back+wave*15*d+10*step(t,.77,1)]);
    }
   }
   lock(path,(short?19:21)*(far?1.48:1),{tip:id==='raven'?.8:short?.84:.81,flat:.40,normal:p=>new T.Vector3(p.x,Math.max(0,p.y-1.804),p.z+.022).normalize(),samples:far?10:id==='wave'?30:21});
  }
 }
 if(!visor&&id==='raven'){
  for(const sign of [-1,1])for(let i=0;i<4;i++){
   const x=sign*(18+i*17);
   lock([[x*.6,97,-86],[x,44,-132+i*8],[x,-15,-130+i*8],
    [x*1.12,-60,-111+i*6],[x+sign*(i%2?13:-8),-93-8*cos(i*2),-81+i*5]],16,
    {tip:.72,normal:forward,samples:far?7:13});
  }
 }
 if(!visor&&!short&&!gathered){
  // A shorter, looser layer crosses the ends of the long sections.
  const n=far?6:id==='halfUp'?6:10;
  for(let j=0;j<n;j++){
   const a=mix(83,277,j/(n-1))*rad,w=sin(a),z=cos(a),h=nape+33+22*abs(w)+14*sin(j*2.3);
   const path=[profile(a,.32),profile(a,1.0,3),profile(a,1.4,4),
    [w*105,-34,-25+z*118],[w*117+13*sin(j*2.4),h*.53,-80+z*76],
    [w*(id==='sweep'?113:131)-8*sin(j*2.4),h*.83,-103+z*65],[w*108+12*cos(j*2.3),h,-106+z*61]];
   lock(path,17,{flat:.36,tip:.67,samples:far?7:14,shine:1.04});
  }
 }
 if(gathered&&!visor){
  const high=id==='coil';
  if(high){
   // Taper the hairline above each ear and bring the nape up to the knot.
   for(const sign of [-1,1]){
    for(let i=0;i<12;i++){
     const t=i/11,a=mix(58,177,t)*rad,lat=step(t,.23,.85);
     const startY=51-47*step(t,0,.26)-61*lat+3*cos(15*t);
     const path=[[sin(a)*mix(78,39,lat),startY-13,-19+cos(a)*mix(90,29,lat)],
      [sin(a)*mix(93,67,lat),startY+3,-22+cos(a)*mix(110,61,lat)],
      [sin(a+.17)*95,mix(74,4,t),-22+cos(a+.17)*104],
      [sin(a+.16)*80,mix(112,72,t),-24+cos(a+.16)*105],
      [sin(a)*51,mix(135,106,t),-61+cos(a)*41],
      [sin(a)*19,145,-78+cos(a)*21]];
     lock(path.map(([x,y,z])=>[x*sign,y,z]),16,{flat:.34,tip:.60,root:.18,end:.32});
    }
    for(let i=0;i<4;i++){
     const x=(i+.5)*16;
     lock([[x*sign,57,64-x*.41],[x*sign,92,75-x*.35],[x*sign*.7,133,29],[x*sign*.52,148,-24],[x*sign*.23,140,-74]],15,{flat:.31});
    }
   }
  }else{
   // Combed from a narrow parting around the ears into the top of the plait.
   for(const sign of [-1,1])for(let i=0;i<13;i++){
    const t=i/12,a=mix(49,177,t)*rad;
    const pt=(angle,y,width,depth)=>[sin(angle)*width,y,-22+cos(angle)*depth];
    const path=[profile(a,.06),profile(a,.48,3),profile(a,.94,4),
     pt(a+.04,63,99,116),pt(a+.18,38,102,121),
     pt(a+(PI-a)*.53,-4+5*cos(t*7),97,112),
     [mix(44,0,t),-47-8*t,-99-28*t],[mix(14,0,t),-69,-111]];
    lock(path.map(([x,y,z])=>[x*sign,y,z]),17,{flat:.33,root:.20,tip:.71,end:.42});
   }
  }
  if(high&&!headgear){
   // Spiral strands wrapped around a single compact knot.
   const n=far?8:13;
   for(let i=0;i<n;i++){
    const path=[];
    for(let j=0;j<=10;j++){
     const t=j/10,a=2*PI*i/n+2.28*t,r=44*sin(.14+2.93*t);
     path.push([cos(a)*r,154-39*cos(t*PI),-75+sin(a)*r*.85]);
    }
    lock(path,far?23:16,{normal:p=>p.clone().sub(vec([0,159,-75])).normalize(),flat:.52,root:.45,tip:.75,end:.37});
   }
  }
  if(id==='violetBun'){
   // Gather the nape into a low knot, with short loose ends below the tie.
   const centre=[0,-47,-132],n=far?8:12;
   for(let i=0;i<n;i++){
    const path=[];
    for(let j=0;j<=12;j++){
     const t=j/12,a=2*PI*i/n+2.9*t,r=sin(.10+2.94*t);
     path.push([36*r*cos(a),centre[1]+34*r*sin(a),centre[2]-33*cos(PI*t)]);
    }
    lock(path,far?15:12,{normal:p=>p.clone().sub(vec(centre)).normalize(),flat:.65,root:.52,end:.46});
   }
   for(const s of [-1,1]){
    const nape=(path,width)=>lock(path.map(([x,y,z])=>[s*x,y,z]),width,{flat:.35,tip:.57});
    nape([[63,39,-76],[76,0,-68],[74,-52,-56],[66,-86,-47],[58,-106,-36],[51,-117,-27]],12);
    nape([[58,22,-92],[69,-21,-79],[70,-58,-68],[62,-86,-61],[64,-103,-55],[73,-109,-51]],9);
   }
   for(const s of [-1,1])lock([[s*9,-54,-112],[s*14,-76,-117],[s*12,-99,-123],[s*22,-112,-132]],10,{normal:forward});
  }else if(!high){
   // Three interlaced lengths cross alternately above and below each other.
   for(let i=0;i<3;i++){
    const path=[];
    for(let j=0;j<=54;j++){
     const t=j/54,a=2*PI*(t*3.6+i/3),d=1-.33*t;
     path.push([sin(a)*17*d,-48-259*t,-104-46*step(t,0,.54)+sin(2*a)*8*d]);
    }
    lock(path,14,{flat:.83,tip:.25,root:.87,end:.58,normal:forward,samples:far?30:64});
   }
   for(let i=-2;i<=2;i++)lock([[0,-298,-150],[i*3,-325,-154],[i*6,-346,-145],[i*4-5,-364+abs(i)*5,-159]],6,{flat:.7,normal:forward,samples:far?4:8});
   lock([[0,-300,-150],[0,-307,-150],[0,-314,-150]],15,{normal:forward,flat:1,root:.9,end:.9,tint:0x643e43,samples:3});
  }
 }
 if(id==='halfUp'&&!visor){
  for(const s of [-1,1])for(let i=0;i<5;i++){
   const path=[[s*63,111,21],[s*95,67,14],[s*111,36-i*7,-28],[s*94,25-i*7,-108],[s*52,19-i*5,-150],[0,17,-164]];
   lock(path,10,{flat:.54,tip:.65,end:.36,shine:1.04,samples:far?6:12});
  }
  for(let i=-2;i<=2;i++)lock([[0,17,-162],[i*7,-40,-169],[i*13,-132,-180],[i*11,-215,-183],[i*14+8,-258+6*i,-186]],15,{normal:forward,flat:.4});
 }
 const rearEnd=count(),frontStart=count();
 if(id==='violetBun'){
  // Neutral texel on the shading map for the combed back, nape and knot.
  for(let i=0;i<b.uv.length;i+=2){b.uv[i]=.008;b.uv[i+1]=.992;}
 }
 // The fringe is composed in the plane of the eyes and wrapped around
 // the forehead. Each guide specifies its own part, direction and end.
 const bang=(x,y,w,bend=0,tip=.56,lift=0,root=part)=>{
  const a=x*.86+bend,edge=abs(x)/100;
  const depth=(xx,z)=>z-55*(xx/100)**2+lift;
  const path=[[root*.68,ry+32,-13],[root*.72+x*.17,ry+25,25],
   [mix(root,x,.46)+bend*.43,id==='raven'?109:123,depth(mix(root,x,.46),id==='raven'?54:63)],
   [a*.86,88,depth(a*.86,id==='raven'?79:89)],[a,49,depth(a,95)],
   [x+bend*.48,mix(48,y,.61),depth(x+bend*.48,95)],[x,y,depth(x,89)-edge*2]];
  const blunt=id==='skyBob'&&x<18&&y<0&&y>=-18;
  lock(path,w,{normal:forward,flat:.28,tip:blunt?.955:tip,end:blunt?.74:.015});
 };
 const bangs=rows=>rows.forEach(row=>bang(...row));
 switch(id){
  case 'skyBob':
   bangs([[-70,-34,17,-6,.69],[-64,-17,15,-5,.89],[-48,-16,5,-6,.83],
    [-13,-16,12,-2,.89],[1,-16,14,-2,.87],[11,-16,7,4,.87],[67,-27,15,6,.63],
    [-53,-16,10,-8,.83,4],[-8,-16,8,2,.84,4],[64,18,16,-11,.59,1],[20,21,9,6,.44,2],[57,30,13,-15,.53,2]]);
   // A tapered gap over the blue eye, with two fine wisps across the iris.
   lock([[10,148,4],[-12,125,62],[-30,93,83],[-38,55,92],[-47,20,90],[-50,-13,84]],13,{normal:forward,tip:.50,flat:.27});
   lock([[-13,126,43],[-33,86,87],[-39,48,95],[-44,12,93],[-40,-17,92]],2.8,{normal:forward,flat:.5,tip:.59});
   lock([[-10,130,44],[-22,86,94],[-28,45,98],[-25,-15,92]],3.5,{normal:forward,flat:.45,tip:.61});
   break;
  case 'plait':
   bangs([[-71,-15,15,-8],[-54,11,13,-7],[-31,18,16,-10],[-16,5,11,4],
    [5,9,15,-15],[24,7,16,-21],[44,11,14,-9],[62,7,17,2],[75,-17,14,7],
    [17,4,7,-17,.34,6],[-5,15,13,-5,.39,3],[-44,6,7,-2,.44,4]]);
   break;
  case 'sweep':
   // One continuous surface on either side of the part. The inner edge
   // travels diagonally past the brow and ends beside the outer eye.
   for(const sign of [-1,1]){
    const at=(x,y)=>[x,y,-20+116*Math.sqrt(Math.max(.018,1-(x/110)**2-(Math.max(0,y-35)/128)**2))];
    const inner=sign<0?[[14,151],[9,125],[-3,87],[-25,53],[-51,22],[-72,-1],[-67,-34]]:
     [[18,151],[21,124],[27,88],[41,58],[58,30],[73,2],[64,-45]];
    const outer=sign<0?[[-17,146],[-40,125],[-68,90],[-85,50],[-91,12],[-87,-20],[-67,-34]]:
     [[39,143],[61,119],[79,83],[91,44],[94,8],[85,-26],[64,-45]];
    const curve=guide=>new T.CatmullRomCurve3(guide.map(([x,y])=>new T.Vector3(x,y,0)));
    const inside=curve(inner),outside=curve(outer),rows=far?13:28,cols=far?5:10,base=count();
    for(let j=0;j<=rows;j++){
     const t=j/rows,a=inside.getPoint(t),c=outside.getPoint(t);
     for(let i=0;i<=cols;i++){
      const u=i/cols,x=mix(a.x,c.x,u),y=mix(a.y,c.y,u);
      const point=at(x,y);
      point[2]+=4+4*sin(PI*u)*(1-t)+.8*sin(4*PI*u)-22*(1-step(t,0,.28));
      const v=vec(point);b.pos.push(v.x,v.y,v.z);b.uv.push(u,t);
      const light=.92+.15*sin(PI*u)+.065*cos(4*PI*u)+.31*bell((y-83-5*sin(PI*u))/15);
      b.shade.push(...rgb.map(value=>value*light));
      if(i<cols&&j<rows){
       const k=base+j*(cols+1)+i,n=k+cols+1;
       if(sign>0)b.index.push(k,n,k+1,k+1,n,n+1);
       else b.index.push(k,k+1,n,k+1,n+1,n);
      }
     }
    }
   }
   // Stagger the roots, bend and length so the ends separate below the brow.
   {
    const strands=[
     {root:2, arch:-6, brow:-31, end:[-69,6,59], width:4.3},
     {root:10,arch:4,  brow:-20, end:[-64,-8,65],width:5.1},
     {root:17,arch:14, brow:-8,  end:[-60,-26,73],width:5.7},
     {root:24,arch:24, brow:3,   end:[-55,-30,77],width:4.3},
     {root:30,arch:32, brow:13,  end:[-43,-26,84],width:2.6}
    ];
    for(const [i,{root,arch,brow,end,width}] of strands.entries()){
     const [x,y,z]=end;
     lock([[root*.6,153,-8],[root,142,38],[arch+4,107,77],
      [arch,69,91],[brow,29+i,100-i*.7],[brow*.72+x*.28,7-i*2,96],
      [x*.78,y+(i<2?7:2),z+10],end],width,
      {normal:forward,flat:.18,tip:.43+i*.035,shine:.94+i*.024,samples:far?10:22});
    }
   }
   break;
  case 'halfUp':
   bangs([[-77,-22,14,-6],[-53,16,13,-13],[-31,8,15,-6],[-9,19,12,-6],
    [12,-3,15,-13],[25,8,10,8],[51,16,17,-7],[74,-24,15,8],
    [-33,4,6,2,.38,5],[39,24,14,-6],[-14,21,10,-5],[18,19,9,8],[56,17,9,2],[5,2,6,-9,.31,6]]);
   break;
  case 'raven':
   bangs([[-70,-12,16,-7,.53,0,0],[-58,16,15,-7,.49,1,-5],
    [-39,6,9,-2,.32,2,3],[57,17,16,-6,.49,1,7],[73,-13,15,-6,.54,0,10]]);
   lock([[5,139,-14],[9,131,22],[13,109,54],[9,78,82],[6,44,93],[-4,6,94],[-24,-31,87]],19,{normal:forward,tip:.45});
   lock([[0,137,5],[-1,115,47],[3,72,87],[-1,19,97],[-15,-15,95]],7,{normal:forward,tip:.48});
   break;
  case 'petal':
   bangs([[-75,-30,19,-6],[-56,11,10,-5],[-40,19,17,-9],[-25,9,12,0],
    [-8,11,15,-9],[8,-7,16,-8],[29,11,14,2],[49,15,14,4],[72,-25,19,6],
    [-15,5,6,-4,.38,6],[24,6,6,-5,.34,5]]);
   break;
  case 'indigo':
   bangs([[-77,-21,15,8],[-62,22,12,8],[-43,37,11,10],
    [-22,20,16,-6],[4,5,19,-12],[18,15,14,-6],
    [39,37,11,-4],[60,27,15,-8],[75,-18,17,-7]]);
   break;
  case 'violetBun': {
   // Front-view cross sections: image Y, left and right edge in the reference.
   // Curve each section around the skull; below the ears it hangs freely.
   const panel=(sections,layer,temple=false,depth=0)=>{
    const curve=new T.CatmullRomCurve3(sections.map(([y,l,r])=>new T.Vector3(l,y,r)));
    const rows=far?14:26,cols=far?5:8,base=count();
    for(let j=0;j<=rows;j++){
     const row=curve.getPoint(j/rows);
     for(let i=0;i<=cols;i++){
      const u=i/cols,px=mix(row.x,row.z,u),x=(px-510)*.282,y=(569-row.y)*(row.y>569?.252:.287);
      const dome=Math.max(.012,1-(x/110)**2-(Math.max(0,y-29)/119)**2);
      const scalp=-19+117*Math.sqrt(dome);
      const midX=((row.x+row.z)*.5-510)*.282;
      const drop=step(38-y,0,88);
      const hanging=44+depth+layer*2.6-24*drop-(abs(x)-abs(midX))*.85;
      const z=mix(scalp+2,hanging,temple?step(91-y,0,84):0)+layer+Math.min(2.4,(row.z-row.x)*.05)*sin(PI*u);

      const v=vec([x,y,z]);b.pos.push(v.x,v.y,v.z);
      b.uv.push(px/1051,1-row.y/1280);
      const sheen=2.30*(1+step(row.y,400,670)*(.16*sin(PI*u)-.14*cos(2*PI*u)));
      b.shade.push(...rgb.map(c=>c*sheen));
      if(i<cols&&j<rows){
       const k=base+j*(cols+1)+i,n=k+cols+1;
       b.index.push(k,n,k+1,k+1,n,n+1);
      }
     }
    }
   };
   const pair=(sections,layer,depth=0)=>{
    panel(sections,layer,true,depth);
    panel(sections.map(([y,l,r])=>[y,1020-r,1020-l]),layer,true,depth);
   };
   // Two underlayers turn outward at the nape and separate behind the cheek lock.
   pair([[168,302,400],[323,204,306],[513,169,265],[697,182,258],
    [825,219,286],[908,246,294],[972,286,308],[1015,323,324]],-4);
   pair([[425,222,276],[620,218,292],[771,236,301],[874,264,306],
    [914,291,314],[939,322,337],[946,359,360]],-6);
   // Broad cheek locks: the inner edge curves toward the cheek before
   // the long tip returns towards the neck. The temple flyaway has its own contour.
   pair([[91,409,464],[153,316,411],[256,233,354],[374,192,313],
    [498,165,276],[589,171,269],[674,179,281],[762,182,285],
    [849,205,281],[918,219,279],[962,237,266],[1018,247,248]],1);
   pair([[152,331,393],[264,245,356],[402,212,306],[530,226,275],
    [630,235,275],[701,251,291],[748,289,318],[771,333,335]],3,36);
   pair([[294,212,231],[416,159,181],[530,125,143],[607,125,137],[657,144,149],[678,165,166]],-1);
   // Part-to-temple fringe. The gaps exposing skin begin just above the brows.
   pair([[77,477,511],[114,381,487],[172,306,464],[268,266,434],
    [346,248,419],[415,245,387],[475,251,345],[525,263,308],[560,269,272]],5);
   panel([[80,486,533],[135,447,567],[224,426,592],[337,419,602],
    [438,428,585],[524,437,552],[594,420,514],[654,397,464],
    [708,390,431],[732,385,396],[752,383,384]],7);
   panel([[117,488,528],[212,451,573],[325,444,593],[438,446,581],
    [535,442,547],[618,420,493],[683,404,449],[745,401,423],[789,405,414],[821,418,419]],9);
   break;
  }
  case 'coil':
   bangs([[-63,-16,15,-8],[-58,12,14,-1],[57,14,15,-5],[76,-29,13,-3]]);
   lock([[10,132,18],[8,109,67],[-20,74,92],[-47,43,87],[-68,7,69],[-75,-35,54],[-70,-68,41]],13,{normal:forward});
   lock([[10,126,33],[14,93,82],[7,64,104],[-15,32,105],[-30,16,92]],5,{normal:forward,tip:.4});
   break;
  case 'wave':
   bangs([[-75,-8,16,-13],[-59,21,15,-2],[-34,10,14,-5],[-22,18,13,6],
    [0,10,18,-14],[24,5,15,-13],[36,17,14,-8],[55,8,13,5],[72,-17,15,8],
    [13,8,8,-15,.48,5],[-44,14,6,3,.33,4]]);
   break;
 }
 if(!visor&&id!=='violetBun')for(const s of [-1,1]){
  const both=(points,w,options)=>lock(points.map(([x,y,z])=>[s*x,y,z]),w,options);
  const temple=[[part*s,ry+26,8],[55,122,43],[79,79,54],[86,33,44]];
  if(id==='skyBob'){
   both([...temple,[94,-20,34],[86,-52,22],[67,-84,7]],19,{tip:.66});
   both([[70,92,40],[80,51,58],[79,-5,51],[72,-48,36],[58,-63,35]],14);
  }else if(id==='plait'||id==='sweep'){
   const long=id==='sweep',y=long?-207:-175;
   both([...temple,[83,-20,50],[80,-82,56],[long?80:67,y+27,67],[long?65:49,y,78]],long?14:16,{flat:.48,tip:.66});
   both([[64,98,51],[79,31,63],[74,-44,60],[71,-112,65],[long?52:60,y+9,83]],long?7:10);
   if(long)both([[90,58,29],[105,-32,10],[111,-93,13],[92,-110,42],[70,-99,56]],8);
  }else if(id==='halfUp'||id==='indigo'){
   const dark=id==='indigo';
   if(!dark)both([[51,122,43],[69,74,66],[73,35,67],[65,-11,70],[47,-52,66]],11,{samples:far?5:10,tip:.40});
   both([...temple,[81,-28,48],[70,-73,44],[85,-143,57],[88,-192,89],[dark?66:75,-229,108],[dark?48:64,-241,111]],17,{flat:.44,tip:.59,samples:far?10:23});
   both([[75,94,43],[94,14,32],[85,-71,36],[96,-128,46],[110,-189,90],[89,-230,103]],9,{tip:.54});
   both([[98,32,7],[102,-58,-9],[119,-100,-29],[137,-148,-79],[139,-232,-101],[120,-290,-112]],9,{flat:.48,tip:.58});
   if(dark)both([[26,137,26],[72,88,52],[79,37,54],[70,-19,63],[48,-48,57]],13);
   if(dark)both([[27,126,35],[65,59,63],[88,7,41],[84,-74,28],[65,-119,40],[36,-141,43]],16);
   if(dark)for(let i=0;i<3;i++){
    both([[48,122,43],[78,84,49],[90,43-i*8,44],[104,11-i*14,33],
     [119+i*3,-10-i*16,19],[137-i*5,-12-i*16,6]],15-i,
     {flat:.23,tip:.55,samples:far?7:14});
   }
  }else if(id==='coil'){
   both([...temple,[73,-8,53],[69,-48,42],[59,-98+(s>0?13:0),45]],12);
   both([[68,68,49],[78,8,52],[75,-38,55],[79,-71,44]],5);
  }else if(id==='raven'){
   // Leave the ear exposed between the cheek lock and the short nape.
   both([[5*s,138,-12],[53,115,48],[81,78,51],[87,21,32],[82,-42,27],[71,-82,29],[56,-106,34]],17,{tip:.64,flat:.48});
   both([[22,128,22],[62,88,58],[73,41,68],[72,-8,65],[62,-37,60],[52,-51,65]],12);
   both([[60,100,42],[88,48,36],[94,-4,20],[89,-67,12],[78,-95,10]],13);
   both([[57,101,31],[87,61,24],[91,8,12],[86,-43,9],[76,-73,1],[62,-99,-6]],14,{flat:.4,tip:.74});
   both([[71,89,29],[99,38,36],[108,-17,26],[110,-46,19],[103,-68,12]],4,{flat:.62});
  }else if(id==='petal'){
   both([...temple,[94,-21,43],[84,-68,49],[63,-109,41]],18);
   both([[70,109,27],[95,62,27],[108,-22,20],[121,-59,10],[111,-87,-8]],10);
   both([[58,115,30],[89,78,32],[103,s<0?73:-12,22],[s<0?139:134,s<0?63:-28,11]],7);
   both([[61,109,42],[78,42,68],[76,-12,66],[61,-46,57]],10);
   both([[94,72,11],[109,14,8],[125,-25,0],[126,-66,-16],[102,-84,-23]],3);
  }else{
   both([...temple,[78,6,55],[80,-30,60],[90,-52,47],[72,-78,30]],17);
   both([[63,110,49],[79,73,54],[88,30,50],[79,-5,48],[91,-31,53],[80,-57,36],[87,-69,26]],11);
   both([[62,107,42],[82,41,59],[94,8,41],[110,-19,39],[92,-46,41],[89,-64,25],[103,-67,18]],13);
   both([[22,137,32],[56,105,70],[70,49,73],[94,20,52],[116,14,34]],12);
   both([[52,99,47],[71,51,67],[83,13,62],[103,-22,41],[91,-59,35],[67,-87,27]],12);
   both([[42,132,26],[76,100,46],[99,48,32],[121,35,15]],8);
  }
 }
 if(!headgear){
  // Hair ornaments are part of the skinned mesh, with their own vertex colours.
  const cord=(p,w,tint)=>lock(p,w,{normal:forward,flat:.77,root:1,end:1,tint,samples:p.length>6?(far?7:14):(far?3:7)});
  if(id==='halfUp'||id==='indigo'){
   const p=id==='halfUp'?[[-9,153,5],[-19,177,-3],[-7,196,-13],[13,202,-21],[28,194,-23],[31,178,-25]]:[
    [1,153,3],[-12,170,6],[-28,169,11],[-48,155,22],[-59,125,44]];
   lock(p,3.9,{flat:.7,normal:forward,root:1});
   if(id==='indigo')lock(p.map(([x,y,z])=>[-x*.79,y-3,z-6]),3.5,{flat:.74,normal:forward,root:1});
  }
  if(id==='skyBob'||id==='petal'){
   if(id==='skyBob'){
    const x=114,y=50,z=24;
    // The five folded white blossoms sit on a curved black headband.
    // Each bud has a standing petal, two side folds and a small base leaf.
    const arc=(a,lift=0,along=0,z=0)=>[
     (108+lift+(far?3:0))*sin(a)+along*cos(a),35+(114+lift)*cos(a)-along*sin(a),-17+57*cos(a)+z];
    const band=Array.from({length:25},(_,i)=>arc((i-12)*.102,3.7));
    lock(band,6.3,{flat:.92,normal:radial,tint:0x393442,root:1,end:1,samples:far?14:32});
    const angles=[-1.01,-.52,0,.52,1.01];
    for(let i=0;i<angles.length;i++){
     const a=angles[i];
     const silk=(path,w,tint=0xfff7fb)=>lock(path,w,{flat:.55,normal:forward,tint,root:.23,tip:.51,samples:far?3:7});
     silk([arc(a,4,0,3),arc(a,13,0,6),arc(a,24,0,5)],9.6);
     for(const sign of [-1,1]){
      silk([arc(a,4,0,5),arc(a,11,sign*5,10),arc(a,19,sign*6,8)],5.6,0xf5edf5);
      if(!far)silk([arc(a,4,0,8),arc(a,7,sign*7,7),arc(a,10,sign*18,6)],4.4);
     }
     silk([arc(a,6,0,7),arc(a,0,0,11),arc(a,-6,0,12)],9,0xece5f0);
     if(i>0){
      const prev=angles[i-1],m=(prev+a)*.5;
      silk([arc(prev,5,0,5),arc(m,6,0,6),arc(a,2,0,6)],3.6);
     }
    }
    cord([[33,84,96],[53,81,92],[77,78,74]],2.7,0xc180bc);
    cord([[44,60,94],[57,79,90],[67,97,79]],2.8,0xc180bc);
    for(let i=0;i<5;i++){
     const petal=[];
     for(let j=0;j<=8;j++){
      const a=i*2*PI/5+.24+.55*sin(j*PI/4),r=3+20*sin(j*PI/8);
      petal.push([x+.51*r*cos(a),y+4+1.35*r*sin(a),z+3-.95*r*cos(a)]);
     }
     cord(petal,2.6,0xb779b3);
    }
    cord([[x+2,y-5,z+3],[x+2,y+5,z+3]],6,0x643f79);
    for(const side of [-1,1]){
     const gap=far?7:1;
     lock([[114,48,24],[118+gap+side*3,17,13],[119+gap+side*6,-22,1+side*10],
      [116+gap+side*7,-55,-5+side*13],[111+side*9,-88+7*side,-5+side*15]],2.8,
      {normal:forward,flat:.77,root:1,end:1,tint:0x98569c,samples:far?6:8});
    }
   }else{
    for(const [cx,cy,cz,radius] of [[75,101,63,19],[91,72,62,14]]){
     for(let i=0;i<5;i++){
      const a=PI*2*i/5+PI/2;
      const at=r=>[cx+cos(a)*.69*r,cy+sin(a)*r,cz-cos(a)*.71*r];
      lock([at(0),at(radius*.57),at(radius)],radius*.31,{flat:.44,root:.19,normal:()=>new T.Vector3(.73,.2,.65),tint:0xfff5fb,samples:far?4:7});
     }
     cord([[cx+2,cy-2,cz+3],[cx+2,cy+2,cz+3]],radius*.17,0xe1a54b);
    }
   }
  }
  if(id==='halfUp')for(const s of [-1,1]){
   const bow=0x4869a2;
   cord([[s*109,30,-35],[s*124,30,-35]],7,bow);
   for(const m of [-1,1])cord([[s*122,30,-35],[s*143,17,-36+m*15],[s*132,-4,-36+m*28],[s*122,30,-35]],5,bow);
   for(const m of [-1,1])lock([[s*124,32,-35],[s*129,4,-36+12*m],[s*139,-43,-36+17*m],[s*(137+m*6),-83+m*8,-36+25*m]],7,{flat:.24,root:.54,end:.94,tint:bow});
  }
 }
 return {rearStart,rearEnd,frontStart,frontEnd:count()};
}
