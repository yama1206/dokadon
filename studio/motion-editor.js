import {
  MOTION_MAX_DURATION, motionDuration, splitMotionSegments, trimMotionSegments,
} from '/lib/jsm/dokadon/motion-timing.js';

export function setupMotionEditor({ $, seek, changed, notice }) {
  const panel = $('weapon-motion-editor'), slider = $('weapon-motion-seek'), time = $('weapon-motion-time');
  const rows = $('weapon-motion-segments'), duration = $('weapon-motion-duration');
  let motion, segments = [];

  function inputTime(value) {
    return Math.max(0, Math.min(motion?.duration || 0, value));
  }

  function seekTo(value, format = true) {
    if (!motion || !Number.isFinite(value)) return;
    const seconds = inputTime(value);
    slider.value = seconds;
    if (format) time.value = Number(seconds.toFixed(3));
    seek(motion, seconds);
  }

  function render() {
    panel.hidden = !motion;
    rows.replaceChildren(...segments.map((segment, index) => {
      const row = document.createElement('div');
      row.className = 'actions motion-segment';
      const jump = document.createElement('button');
      jump.type = 'button';
      jump.textContent = segment.start.toFixed(2) + '–' + segment.end.toFixed(2) + '秒';
      jump.onclick = () => seekTo(segment.start);
      const label = document.createElement('label');
      const speed = document.createElement('input');
      Object.assign(speed, { type: 'number', min: .1, max: 4, step: 'any', value: segment.speed });
      speed.setAttribute('aria-label', '区間' + (index + 1) + 'の再生速度');
      label.append('速度（倍）', speed);
      speed.onchange = () => {
        if (speed.value === '' || !speed.checkValidity()) {
          speed.value = segments[index].speed;
          notice('再生速度は0.1〜4倍で指定してください。');
          return;
        }
        const next = segments.map((item, i) => i === index ? { ...item, speed: speed.valueAsNumber } : item);
        if (!apply(next, false)) {
          speed.value = segments[index].speed;
          notice('編集後の長さは30秒以内にしてください。');
        }
      };
      row.append(jump, label);
      return row;
    }));
    duration.textContent = motion ? '編集後の長さ ' + motionDuration(segments).toFixed(2) + '秒' : '';
  }

  function apply(next, rerender = true) {
    if (!next?.length || motionDuration(next) > MOTION_MAX_DURATION) return false;
    segments = next;
    changed();
    if (rerender) render();
    else duration.textContent = '編集後の長さ ' + motionDuration(segments).toFixed(2) + '秒';
    return true;
  }

  const initial = () => [{ start: 0, end: motion.duration, speed: 1 }];
  slider.oninput = () => seekTo(slider.valueAsNumber);
  time.oninput = () => seekTo(time.valueAsNumber, false);
  time.onchange = () => seekTo(time.valueAsNumber);
  $('weapon-motion-split').onclick = () => {
    if (!apply(splitMotionSegments(segments, slider.valueAsNumber))) {
      notice('区間の内側を選んでください。分割は30区間までです。');
    }
  };
  function trim(start, end) {
    if (!apply(trimMotionSegments(segments, start, end))) notice('切り出す範囲を確認してください。');
  }
  $('weapon-motion-start').onclick = () => trim(slider.valueAsNumber, segments.at(-1).end);
  $('weapon-motion-end').onclick = () => trim(segments[0].start, slider.valueAsNumber);
  $('weapon-motion-reset').onclick = () => { if (motion) apply(initial()); };

  return {
    open(source, saved) {
      motion = source;
      segments = source ? (saved?.length ? saved : initial()) : [];
      slider.max = time.max = source?.duration || 0;
      slider.value = time.value = segments[0]?.start || 0;
      render();
    },
    segments() { return segments; },
  };
}
