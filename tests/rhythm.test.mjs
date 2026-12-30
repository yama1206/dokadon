// 大型獣の「怒る→疲れる→また怒る」の順番と時間（node tests/rhythm.test.mjs）
import assert from 'node:assert/strict';
import {bossSpeed, newMood, rhythmOf, stepMood} from '../boss-rhythm.js';
const rule = rhythmOf('meadow_bull'), run = (mood, seconds, state) => { const seen = []; for (let t = 0; t < seconds; t += .1) { const now = stepMood(mood, rule, {dt:.1, hp:.4, fighting:true, free:true, ...state}); if (now) seen.push(now); } return seen; };
let mood = newMood();
assert.deepEqual(run(mood, 100, {hp:.6}), []);                       // 体力が半分より多い間は怒らない
assert.deepEqual(run(mood, rule.rage+rule.tired+rule.calm+2), ['rage', 'tired', 'calm', 'rage']);
mood = newMood(); run(mood, 1);
assert.deepEqual(run(mood, 200, {fighting:false}), []);              // 逃げている間・眠っている間は時間が進まない
assert.deepEqual(run(mood, 200, {free:false}), []);                  // 技の途中では疲れない
assert.deepEqual(run(mood, .2), ['tired']);
assert.ok(bossSpeed({rage:true}) > bossSpeed({}) && bossSpeed({}) > bossSpeed({tired:true}));
console.log('rhythm ok');
