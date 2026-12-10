import { ATTACK_SLOTS } from '/lib/jsm/dokadon/weapon-combo.js';

const slots = Object.entries(ATTACK_SLOTS);
const buttons = [['attack', '攻撃'], ['branch', '派生']];
const directions = [['any', '指定なし'], ['neutral', 'ニュートラル'], ['up', '上'],
  ['down', '下'], ['left', '左'], ['right', '右']];

export function setupWeaponCombo({ $, handle, assign, play, changed, notice }) {
  const panel = $('weapon-combo'), list = $('weapon-combo-rules'), slot = $('weapon-combo-slot');
  const status = $('weapon-combo-motion'), assignButton = $('weapon-combo-assign');
  let motions = {}, rules = [], version = 0, canAssign = false;

  function label(text, control) {
    const node = document.createElement('label');
    node.append(text, control);
    return node;
  }

  function select(text, options, rule, key) {
    const input = document.createElement('select');
    input.replaceChildren(...options.map(([value, name]) => new Option(name, value)));
    input.value = rule[key];
    input.onchange = () => { rule[key] = input.value; changed(); };
    return label(text, input);
  }

  function percent(text, rule, key) {
    const input = document.createElement('input');
    Object.assign(input, { type: 'number', min: 0, max: 100, step: 1, value: rule[key] });
    input.oninput = () => { rule[key] = input.valueAsNumber; changed(); };
    return label(text, input);
  }

  function sequence(rule, directionSelect) {
    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = '例 ↓↘→';
    input.value = rule.sequence || '';
    const append = document.createElement('select');
    append.setAttribute('aria-label', '連続方向に追加');
    append.replaceChildren(new Option('矢印を追加', ''), ...Array.from('↑↗→↘↓↙←↖', arrow => new Option(arrow, arrow)));
    directionSelect.disabled = Boolean(rule.sequence);
    const update = () => {
      rule.sequence = input.value.replace(/\s/g, '');
      directionSelect.disabled = Boolean(rule.sequence);
      changed();
    };
    input.oninput = update;
    append.onchange = () => {
      if (!append.value) return;
      const value = input.value.replace(/\s/g, '');
      if (value.length >= 4) { notice('連続方向は4個までです。'); }
      else { input.value = value + append.value; update(); }
      append.value = '';
    };
    const field = label('連続方向（任意）', input);
    field.append(append);
    return field;
  }

  function renderSlot() {
    const motion = motions[slot.value];
    status.textContent = ATTACK_SLOTS[slot.value] + ' / ' + (motion?.name || '組み込みモーション');
    assignButton.disabled = !canAssign;
    $('weapon-combo-clear').disabled = !motion;
  }

  function renderRules() {
    list.replaceChildren(...rules.map((rule, index) => {
      const row = document.createElement('fieldset');
      const legend = document.createElement('legend');
      legend.textContent = '派生 ' + (index + 1);
      const fields = document.createElement('div');
      fields.className = 'formgrid';
      const direction = select('方向', directions, rule, 'direction');
      fields.append(select('直前の攻撃', slots, rule, 'from'),
        select('ボタン', buttons, rule, 'button'), direction, sequence(rule, direction.lastElementChild),
        percent('受付開始（%）', rule, 'start'), percent('受付終了（%）', rule, 'end'),
        select('次の攻撃', slots, rule, 'to'));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'この派生を削除';
      remove.onclick = () => { rules.splice(index, 1); changed(); renderRules(); };
      row.append(legend, fields, remove);
      return row;
    }));
  }

  $('weapon-combo-add').onclick = () => {
    if (rules.length >= 12) { notice('派生は12件まで設定できます。'); return; }
    rules.push({ from: 'atk1', button: 'branch', direction: 'any', start: 65, end: 100, to: 'atk2' });
    changed();
    renderRules();
  };
  assignButton.onclick = handle(async () => {
    const selected = slot.value, ticket = version;
    assignButton.disabled = true;
    try {
      const motion = await assign();
      if (ticket !== version) return;
      motions[selected] = motion;
      changed();
    } finally {
      if (ticket === version) renderSlot();
    }
  });
  $('weapon-combo-clear').onclick = () => {
    delete motions[slot.value];
    changed();
    renderSlot();
  };
  $('weapon-combo-preview').onclick = handle(() => play(slot.value, motions[slot.value]));
  slot.onchange = renderSlot;

  return {
    open(combo) {
      version++;
      motions = structuredClone(combo?.motions || {});
      rules = structuredClone(combo?.rules || []);
      slot.value = 'atk1';
      renderSlot();
      renderRules();
    },
    show(visible, hasMotion) {
      panel.hidden = !visible;
      canAssign = hasMotion;
      renderSlot();
    },
    value() { return structuredClone({ motions, rules }); },
  };
}
