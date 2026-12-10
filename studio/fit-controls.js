export function fitNumberField(input, label, increment) {
  const field = document.createElement('div');
  field.className = 'fit-number-field';
  const caption = document.createElement('label');
  caption.htmlFor = input.id;
  caption.textContent = label;
  const row = document.createElement('div');
  row.className = 'fit-number-stepper';
  function button(sign, glyph, action) {
    const control = document.createElement('button');
    control.type = 'button';
    control.textContent = glyph;
    control.setAttribute('aria-label', label + 'を' + action);
    control.addEventListener('click', () => {
      const current = Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : 0;
      const min = input.min === '' ? -Infinity : Number(input.min);
      const max = input.max === '' ? Infinity : Number(input.max);
      const next = Number(Math.min(max, Math.max(min, current + sign * increment)).toFixed(6));
      if (next === input.valueAsNumber) return;
      input.valueAsNumber = next;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    return control;
  }
  row.append(button(-1, '−', '減らす'), input, button(1, '＋', '増やす'));
  field.append(caption, row);
  return field;
}
