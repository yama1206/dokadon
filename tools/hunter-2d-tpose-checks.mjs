import {splitTposePixels,tposeMatrices} from '../lib/jsm/dokadon/hunter-2d-tpose.js';
import assert from 'node:assert/strict';
const parts=[{id:'body',parent:null,a:[5,6],b:[5,3]},{id:'head',parent:'body',a:[5,3],b:[5,1]},{id:'upperA',parent:'body',a:[3,3],b:[1,3]},{id:'foreA',parent:'upperA',a:[1,3],b:[0,3]}];
const rgba=new Uint8Array(10*10*4);for(let i=0;i<100;i++)rgba[i*4+3]=i%5===0?0:255;
const mask=splitTposePixels(rgba,10,10,parts);
for(let i=0;i<100;i++)assert.ok(rgba[i*4+3]?mask[i]<parts.length:mask[i]===255);
for(let i=0;i<16;i++)for(const mode of ['rest','idle','run'])for(const time of [0,.18,.36,.54,.72]){
 const m=tposeMatrices({index:i,parts},mode,time,.8);
 for(const p of parts){const q=m[p.id];assert.ok(Math.abs(q.a*q.d-q.b*q.c-1)<1e-8);if(mode==='rest')assert.ok(Math.abs(q.a-1)+Math.abs(q.d-1)+Math.abs(q.e)+Math.abs(q.f)<1e-8);
 if(p.parent){const r=m[p.parent],[x,y]=p.a;assert.ok(Math.abs(q.a*x+q.c*y+q.e-r.a*x-r.c*y-r.e)<1e-8);assert.ok(Math.abs(q.b*x+q.d*y+q.f-r.b*x-r.d*y-r.f)<1e-8)}}
}
console.log('PASS: T-pose partition and 240 directional pose combinations');
