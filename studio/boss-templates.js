export const forms = {
  quadruped: '四足獣型', insect: '昆虫型', spider: '蜘蛛型', hopper: '跳躍型',
  snake: '蛇型', segmented: '多節型', wyvern: '飛竜型', human: '人型', free: '自由構成型',
};
export const motions = {
  idle: '待機', breath: '呼吸', walk: '歩行', run: '走行', turn: '方向転換',
  roar: '咆哮', attack: '攻撃', flinch: '怯み', fall: '転倒', defeat: '討伐',
};
export const whole = [0, 0, 1, 1];
export function id() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
}
export function newPart(name = '新しい関節', parent = '', position = [0, 1, 0], size = [1, 1, 1], role = 'joint', region) {
  return { id: id(), name, parent, position, size, role, region, offset: [0, 0, 0], pivot: [0, 0, 0],
    rotation: [0, 0, 0], axis: [1, 0, 0], limits: [-90, 90], radius: 0, mirror: false,
    crops: {}, job: '', pending: '' };
}
export function skeleton(form) {
  if (form === 'free') return [];
  const biped = form === 'human' || form === 'hopper' || form === 'wyvern';
  const ground = biped ? 1.9 : 1.65;
  const body = newPart('胴', '', [0, ground, 0], biped ? [1.2, 1.5, .9] : [1.6, 1.25, 2.65], 'body',
    { front: [.12, .26, .88, .67], side: [.23, .16, .78, .64], back: [.12, .20, .88, .65] });
  body.radius = .82;
  if (form === 'spider') {
    body.position[1] = 1.28;
    body.size = [1.86,1.06,2.2];
  }
  if (form === 'insect') body.size = [1.14,.88,2.85];
  const head = newPart('頭', body.id, [0, biped ? .95 : .28, biped ? .32 : 1.38], [.96, .86, 1.03], 'head',
    { front: [.07, 0, .93, .47], side: [0, 0, .34, .61], back: [.06, 0, .94, .36] });
  head.radius = .54;
  const parts = [body, head];
  if (form === 'snake' || form === 'segmented') {
    body.position[1] = .58;
    let parent = body.id;
    const count = form === 'snake' ? 5 : 8;
    for (let i = 0; i < count; i++) {
      const segment = newPart('節 ' + (i+1), parent, [0, 0, -.71], [1.1-i*.08, .95-i*.07, .84], 'segment');
      segment.axis = [0, 1, 0];
      segment.radius = .4;
      parts.push(segment);
      parent = segment.id;
    }
    if (form === 'snake') return parts;
  }
  const pairs = { human: 1, hopper: 1, wyvern: 1, quadruped: 2, insect: 3, spider: 4, segmented: 8 }[form];
  for (let i = 0; i < pairs; i++) {
    const parent = form === 'segmented' ? parts[i+2] : body;
    const z = pairs === 1 || form === 'segmented' ? 0 : 1.03-2.06*i/(pairs-1);
    for (const side of [-1, 1]) {
      const x = side < 0 ? 0 : .5;
      const backX = .5-x;
      const manyLegs = form === 'insect' || form === 'spider';
      const sx = manyLegs ? .16 + .56*i/(pairs-1) : z > 0 ? .22 : .62;
      const leg = newPart('脚 ' + (i+1) + (side < 0 ? ' 左' : ' 右'), parent.id,
        [side*(biped ? .43 : .63), -.38, z], [.53, .92, .56], 'leg',
        { front: [x,.53,x+.5,.85], side: [sx,.47,sx+.22,.83], back: [backX,.53,backX+.5,.85] });
      const foot = newPart(leg.name + ' 先', leg.id, [0, form === 'segmented' ? -.1 : -.64, .06],
        [.38, form === 'segmented' ? .23 : .85, .46], 'foot',
        { front: [x,.74,x+.5,1], side: [sx,.73,sx+.22,1], back: [backX,.74,backX+.5,1] });
      leg.offset[1] = -.28;
      if (manyLegs) {
        const reach = form === 'spider' ? .7 : .48;
        leg.position[1] = -.18;
        leg.offset = [side*reach/2,-.19,0];
        leg.rotation[2] = side*56;
        leg.axis = [0,1,0];
        foot.position = [side*reach,-.44,.04];
        foot.rotation[2] = side*25;
      }
      if (form === 'hopper') {
        leg.size = [.64,1.02,.67];
        leg.rotation[0] = -20;
        foot.size[2] = .68;
        foot.offset[2] = .17;
      }
      foot.offset[1] = form === 'segmented' ? 0 : -.27;
      parts.push(leg, foot);
    }
  }
  if (biped) for (const side of [-1, 1]) {
    const arm = newPart(form === 'wyvern' ? '翼' : '腕', body.id, [side*.62, .48, 0],
      form === 'wyvern' ? [2.4, .22, 1.4] : [.35, .94, .4], 'arm');
    arm.axis = form === 'wyvern' ? [0, 0, side] : [1, 0, 0];
    arm.offset = form === 'wyvern' ? [side*1.05, 0, 0] : [0, -.31, 0];
    parts.push(arm);
  }
  if (form === 'quadruped' || form === 'wyvern') {
    const tail = newPart('尾', body.id, [0, .2, -1.1], [.29, .35, 1.2], 'tail',
      { side: [.76,.06,1,.55], back: [.36,.3,.64,.68] });
    tail.axis = [0, 1, 0];
    tail.offset[2] = -.49;
    parts.push(tail);
  }
  return parts;
}
export function defaultClips(project) {
  const { parts, form } = project;
  const duration = { idle: 2, breath: 3, walk: 1.15, run: .64, turn: .9, roar: 1.6,
    attack: 1.1, flinch: .55, fall: .85, defeat: 2.2 };
  const head = parts.find(part => part.role === 'head') || parts[0];
  return Object.fromEntries(Object.keys(motions).map(motion => {
    const d = duration[motion];
    const tracks = {};
    let legIndex = -1;
    let segment = 0;
    for (const part of parts) {
      const role = part.role;
      const gait = ['walk', 'run', 'turn'].includes(motion);
      const stride = motion === 'run' ? 30 : 17;
      if (role === 'leg') legIndex++;
      let values = [0, 0, 0, 0, 0];
      if (gait && ['leg', 'foot'].includes(role)) {
        const phase = form === 'hopper' ? 0 : (legIndex + Math.floor(legIndex/2)) % 2;
        const amp = stride * (role === 'foot' ? -.65 : 1) * (phase ? -1 : 1);
        values = [0, amp, 0, -amp, 0];
      }
      if (gait && ['tail','segment','arm'].includes(role)) {
        values = Array.from({length:5}, (_, i) => stride*.55*Math.sin(i*Math.PI/2 + segment*.65));
        segment++;
      }
      if (['idle','breath'].includes(motion) && ['head','tail','body'].includes(role)) values = [0, 3, 0, -3, 0];
      if (['roar','attack','flinch'].includes(motion) && ['head','body'].includes(role))
        values = motion === 'roar' ? [0,-22,-30,-12,0] : motion === 'attack' ? [0,-22,32,12,0] : [0,-20,12,0,0];
      if (['fall','defeat'].includes(motion) && role === 'body') values = [0,12,44,70,motion === 'defeat' ? 82 : 0];
      tracks[part.id] = values.map((angle, i) => [d*i/4, angle]);
    }
    const events = [];
    if (head && motion === 'attack') {
      events.push({ part: head.id, time: .52, length: .24, kind: 'hit', radius: 1.3, damage: 34, offset: [0,0,.65] },
        { part: head.id, time: .52, length: .1, kind: 'dust', radius: .8, damage: 0, offset: [0,-.5,.65] });
    }
    if (head && motion === 'run' && ['quadruped','hopper'].includes(form)) {
      events.push({ part: head.id, time: .12, length: .38, kind: 'hit', radius: 1.1, damage: 36, offset: [0,0,.4] });
    }
    return [motion, { duration: d, tracks, events }];
  }));
}

