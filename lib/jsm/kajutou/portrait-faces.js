// Landmarks of the hairless front views. Each tile is an unscaled region
// of the source. Its centre, eye line and distances are all in pixels.
// The UV transform and sculpt share the same iris centres and radii.
function portrait(number,tile,eye,tilt,light,jaw,cheek,options={}){
 const [,,ux,uy]=tile,[spacing,rx,ry]=eye;
 return {file:'portrait-'+number+'.png',tile,tilt,light,skin:0xf9d4bc,
  iris:[-1,1].map(s=>[s*spacing/ux,1,rx/ux,ry/uy]),
  outline:[[0,.04],[.045,.178],[.15,.338],[.26,jaw],[.50,cheek],[.70,.703],[1,.768],[1.19,.788]],
  ...options};
}
export const PORTRAITS={
 49:portrait(22,[108,90,121,110],[51.2,14.8,17.5],-.06,90,.486,.656,{
  roundFace:true,paintLight:.63,skin:0xfbe0cf,
  outline:[[0,.035],[.045,.154],[.13,.311],[.26,.510],[.5,.680],[.70,.755],[1,.838],[1.22,.87],[1.41,.87],[1.61,.832],[1.75,.771]]}),
 50:portrait(23,[86,69.5,104,108],[38,10,9.5],.135,142,.43,.588,{paintLight:.43}),
 51:portrait(24,[99,76.5,119,108],[45.8,13.5,13],-.04,90,.445,.595,{paintLight:.62,roundFace:true,
  outline:[[0,.035],[.08,.22],[.25,.46],[.53,.64],[.78,.73],[1,.79],[1.32,.82],[1.59,.78],[1.75,.70]]}),
 52:portrait(25,[93,73.5,112,101],[43.2,12.8,12.8],.053,145,.44,.595,{paintLight:.55}),
 53:portrait(26,[93.5,69.5,122,124],[42.6,10.6,11],.125,64,.462,.575,{gray:true,paintLight:.37}),
 56:portrait(27,[114,95,134,121],[55,17.5,20],-.04,98,.466,.622,{paintLight:.59}),
 57:portrait(28,[93.5,76,108,97],[43.4,12.5,12.5],.166,125,.46,.614,{paintLight:.58,roundFace:true,
  outline:[[0,.035],[.08,.20],[.23,.42],[.5,.62],[.75,.71],[1,.78],[1.33,.83],[1.61,.80],[1.75,.73]]}),
 58:portrait(29,[93,75.5,130,133],[40.5,7.8,6.4],.12,184,.505,.605,{skin:0xc69e87,gray:true,paintLight:.38}),
 59:portrait(30,[90,69,122,124],[40.2,8.1,7.6],.053,94,.505,.619,{skin:0xe3b394,paintLight:.39}),
 60:portrait(31,[109,154,120,123],[45,10,9],.055,116,.47,.65,{roundFace:true,choker:true,paintLight:.54,skin:0xf5d6c6,
  outline:[[0,.035],[.08,.235],[.25,.51],[.50,.65],[.75,.73],[1,.778],[1.3,.80],[1.6,.78],[1.75,.72]]})
};
