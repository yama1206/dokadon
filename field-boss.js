// ===== 広いマップでの大型獣の動き（もんだんの FIELD_BOSS をもとにした） =====
// エリアを歩き回る → 狩人に気づくと戦う → 弱ると別のエリアへ逃げる → 最後は巣で眠る。
// 戦っている間の技選びは今までどおり hunt3d.html が行い、ここは M.act が wander / flee / sleep の間を受け持つ。
const RULE = {sight:28, near:12, flee:[.7, .45], napAt:.22, napTime:40, napRegen:.004, napHealMax:.1, stay:[18, 30], lost:75};

export function createFieldBoss({M, field, target, players, mStart, setAct, walkPose, sleepPose, wrapA, clamp, rnd, kind = '大型獣', say, effect}) {
  const pick = list => list[Math.floor(Math.random()*list.length)];
  const self = {mode:'roam', area:null, found:false, go:null, spot:null, rest:0, stay:0, calm:0, fled:0, napped:false, healed:0, t:0, chaseT:0, chaseGo:null};
  const away = (a, b) => Math.hypot(a.x-b.x, a.z-b.z);

  function roam(calm = 0) {
    Object.assign(self, {mode:'roam', go:null, spot:null, rest:0, stay:rnd(...RULE.stay), calm, area:field.areaAt(M.x, M.z)});
    M.aggro = false;
    if (M.act !== 'wander') setAct(M, 'wander', .3);
  }
  function reset() {
    const area = pick(field.areas.filter(a => a.n > 3));
    Object.assign(self, {found:false, fled:0, napped:false, healed:0, chaseGo:null});
    Object.assign(M, {x:area.x, z:area.z, yaw:rnd(-Math.PI, Math.PI), act:'wander', aggro:false, spd:0});
    roam();
  }
  // 行きたい所へ向きを変えながら進む
  function walk(dt, to, speed, rate) {
    const turn = wrapA(Math.atan2(to.x-M.x, to.z-M.z)-M.yaw);
    M.yaw += clamp(turn, -rate*dt, rate*dt);
    M.spd += (speed*Math.max(.15, Math.cos(turn))-M.spd)*Math.min(1, dt*3);
    M.x += Math.sin(M.yaw)*M.spd*dt; M.z += Math.cos(M.yaw)*M.spd*dt;
  }
  function stand(dt) { M.spd *= Math.exp(-dt*4); M.x += Math.sin(M.yaw)*M.spd*dt; M.z += Math.cos(M.yaw)*M.spd*dt; }

  function notice() {
    for (const p of players()) {
      if (p.dead || field.inStart(p.x, p.z)) continue;
      const d = away(p, M), front = Math.abs(wrapA(Math.atan2(p.x-M.x, p.z-M.z)-M.yaw)) < 1.75;
      if (d < RULE.near || d < RULE.sight && front && field.sees(M, p)) return true;
    }
    return false;
  }
  function wake(text) {
    say(text || (self.found ? 'こちらに気づいた！' : kind+'を見つけた！'));
    Object.assign(self, {mode:null, go:null, found:true}); M.aggro = true; mStart('roar', .3);
  }
  function flee(area, nap) {
    Object.assign(self, {mode:'flee', area, nap, go:field.flow(area)});
    say(nap ? kind+'が弱って、巣（エリア'+area.n+'）へ逃げていく！' : kind+'がエリア'+area.n+'「'+area.name+'」へ移動していく！');
    setAct(M, 'flee', .25);
  }
  // 技を選ぶ前に呼ぶ。true なら、この回は技を出さない
  function decide() {
    if (self.mode === 'flee') { setAct(M, 'flee', .25); return true; }
    const hp = M.hp/M.maxHp, prey = target();
    if (!self.napped && hp <= RULE.napAt) { self.napped = true; self.fled = RULE.flee.length; flee(field.lair, true); return true; }
    if (self.fled < RULE.flee.length && hp <= RULE.flee[self.fled]) {
      while (self.fled < RULE.flee.length && hp <= RULE.flee[self.fled]) self.fled++;
      const here = field.areaAt(M.x, M.z), score = a => players().reduce((s, p) => s+away(a, p), 0)+rnd(0, 14);
      const list = field.areas.filter(a => a.kind !== 'start' && a !== here).map(a => [score(a), a]).sort((a, b) => b[0]-a[0]);
      flee(pick(list.slice(0, 2))[1], false); return true;
    }
    if (!prey) { roam(2); return true; }
    if (field.inStart(prey.x, prey.z) || away(prey, M) > RULE.lost) { say(kind+'は見失ったようだ'); roam(3); return true; }
    if (!field.sees(M, prey, .6)) { mStart('walk', .3); return true; }
    return false;
  }
  // 追いかける時の向き。間に壁や岩があれば回りこむ
  function chase(dt, prey, straight) {
    if (!prey || field.sees(M, prey, 1.4)) return straight;
    self.chaseT -= dt;
    if (!self.chaseGo || self.chaseT <= 0 || away(self.chaseGo.to, prey) > 8) { self.chaseGo = field.flow(prey); self.chaseT = 1.5; }
    const to = field.guide(M, self.chaseGo);
    return to ? Math.atan2(to.x-M.x, to.z-M.z) : straight;
  }
  function update(dt) {
    if (M.act === 'sleep') {
      self.t += dt; M.spd = 0;
      if (self.healed < RULE.napHealMax*M.maxHp) { const h = M.maxHp*RULE.napRegen*dt; M.hp = Math.min(M.maxHp, M.hp+h); self.healed += h; }
      sleepPose(); if (self.t > RULE.napTime) roam(1);
      return;
    }
    if (M.act === 'flee') {
      if (self.mode !== 'flee') { roam(); return; }
      const to = field.guide(M, self.go);
      if (to) { walk(dt, to, self.nap ? 7.2 : 9.5, 3.2); walkPose(dt, 'gallop'); if (Math.random() < dt*8) effect(); return; }
      if (self.nap) { self.mode = 'nap'; self.t = 0; self.healed = 0; M.aggro = false; say(kind+'は巣で眠ってしまった…'); setAct(M, 'sleep', .4); } else roam(1.5);
      return;
    }
    // 歩き回る
    if (self.mode !== 'roam') roam(1);
    self.calm -= dt;
    if (self.calm <= 0 && notice()) { wake(); return; }
    if (self.go) {
      const to = field.guide(M, self.go);
      if (to) walk(dt, to, 3.4, 1.4); else roam();
    } else {
      self.stay -= dt; self.rest -= dt;
      if (self.stay <= 0) { const here = field.areaAt(M.x, M.z) || self.area, list = field.areas.filter(a => a.kind !== 'start' && a !== here && (!here || here.next.includes(a.i))); self.go = field.flow(pick(list.length ? list : [field.lair])); }
      else if (self.rest > 0) stand(dt);
      else if (!self.spot) { self.spot = field.spotIn(self.area || field.lair, 3); self.walkT = rnd(5, 9); }
      else if (away(self.spot, M) < 2.5 || (self.walkT -= dt) <= 0) { self.spot = null; self.rest = rnd(1.5, 4); }
      else walk(dt, self.spot, 2.4, 1.1);
    }
    walkPose(dt, 'walk');
  }
  // 攻撃を受けた時。戻り値はダメージの倍率（眠っている時の最初の一撃は2倍）
  function struck() {
    if (M.act === 'sleep') { wake('寝込みをおそった！'); return 2; }
    if (self.mode === 'roam') wake();
    return 1;
  }
  return {self, reset, decide, chase, update, struck, pace:d => d > 20 ? 7.5 : 3.6, asleep:() => M.act === 'sleep'};
}
