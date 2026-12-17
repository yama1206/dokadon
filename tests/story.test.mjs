import assert from 'node:assert/strict';
import {CHAPTER_ONE,storyProgress} from '../story.mjs';
for(const [marks,index,done] of [[{},0,0],[{"mix_1":1},1,1],[{"mix_1":1,"boar":2},2,2],[{"mix_1":1,"boar":1,"rhino":1},3,3],[{"mix_1":1,"boar":1,"rhino":1,"meadow_bull":1},4,4],[{"boar":1,"rhino":1,"meadow_bull":1},0,3],[{"mix_1":0,"boar":1},0,1],[null,0,0]]){
 const p=storyProgress(marks);assert.equal(p.index,index);assert.equal(p.done,done);assert.equal(p.complete,index===CHAPTER_ONE.steps.length);assert.equal(p.current?.id,CHAPTER_ONE.steps[index]?.id);
}
assert.equal(new Set(CHAPTER_ONE.steps.map(x=>x.id)).size,4);
console.log('story: 8 progress cases passed');
