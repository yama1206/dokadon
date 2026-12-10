export const ATTACK_SLOTS = { atk1: '初撃', atk2: '2段目', atk3: '3段目' };
const ARROWS = ['→', '↗', '↑', '↖', '←', '↙', '↓', '↘'];

export function comboDirection(x, y) {
  if (Math.hypot(x, y) < .35) return 'neutral';
  if (Math.abs(x) > Math.abs(y)) return x > 0 ? 'right' : 'left';
  return y > 0 ? 'up' : 'down';
}

export function recordComboInput(state, input, delta) {
  state.seconds += delta;
  const index = Math.round(Math.atan2(input.my, input.mx) / (Math.PI / 4));
  const direction = Math.hypot(input.mx, input.my) < .35 ? '' : ARROWS[(index + 8) % 8];
  if (direction !== state.direction) {
    state.direction = direction;
    if (direction) state.history.push({ direction, seconds: state.seconds });
  }
  state.history = state.history.filter(entry => state.seconds - entry.seconds <= .6).slice(-4);
}

export function chooseComboMove(rules, from, phase, input, command) {
  const direction = comboDirection(input.mx, input.my);
  return rules.find(rule => rule.from === from && phase >= rule.start && phase <= rule.end &&
    (rule.button === 'attack' ? input.atk : input.branch) &&
    (rule.sequence
      ? command?.direction === rule.sequence.at(-1) &&
        command.history.map(entry => entry.direction).join('').endsWith(rule.sequence)
      : rule.direction === 'any' || direction === rule.direction))?.to;
}
