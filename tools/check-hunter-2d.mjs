import {readFile} from 'node:fs/promises';
import * as renderer from '../lib/jsm/dokadon/hunter-2d.js';
import {checkRenderer} from './hunter-2d-renderer-checks.mjs';
import * as rig from '../lib/jsm/dokadon/hunter-2d-rig.js';
import {checkRig} from './hunter-2d-rig-checks.mjs';
import * as frontLab from '../lib/jsm/dokadon/hunter-2d-front-lab.js';
import {checkFrontLab} from './hunter-2d-front-lab-checks.mjs';
import * as angleLab from '../lib/jsm/dokadon/hunter-2d-angle-lab.js';
import * as authored from '../lib/jsm/dokadon/hunter-2d-authored.js';
import {checkAngleLab} from './hunter-2d-angle-lab-checks.mjs';
for(const layout of Object.values(renderer.ATLAS_LAYOUTS)){
  let png;
  try{png=await readFile(new URL('../img/2d/hunter/'+layout.file,import.meta.url))}
  catch(error){if(layout.count!==8&&error.code==='ENOENT'){console.log('SKIP: optional '+layout.count+'-direction artwork not installed');continue}throw error}
  if(png.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||png.subarray(12,16).toString()!=='IHDR')throw Error('Invalid PNG header: '+layout.file);
  if(png.readUInt32BE(16)!==layout.width||png.readUInt32BE(20)!==layout.height||png[24]!==8||![3,6].includes(png[25]))throw Error('Unexpected PNG format: '+layout.file);
  if(png[25]===3&&!png.includes(Buffer.from('tRNS')))throw Error('Indexed PNG has no transparency chunk: '+layout.file);
  console.log('PASS: '+layout.count+'-direction PNG header and transparency-capable format');
}
console.log('PASS: '+checkRenderer(renderer)+' renderer checks');
console.log('PASS: '+checkRig(rig)+' rig projection checks');
console.log('PASS: '+checkFrontLab(frontLab)+' calibrated front part checks');
console.log('PASS: '+checkAngleLab(angleLab,authored)+' multi-view native motion checks');
console.log('Visual quality, browser performance and real WebGL rendering still require manual testing.');

await import('./hunter-2d-tpose-checks.mjs');
