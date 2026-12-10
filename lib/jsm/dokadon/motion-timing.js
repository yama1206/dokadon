export const MOTION_MIN_SEGMENT = .009;
export const MOTION_MAX_SEGMENTS = 30;
export const MOTION_MAX_DURATION = 30;

export function motionDuration(segments) {
  return segments.reduce((sum, segment) => sum + (segment.end - segment.start) / segment.speed, 0);
}

export function retimeWeaponMotion(motion, segments) {
  if (!segments?.length) return motion;
  let elapsed = 0;
  const timeline = segments.map(segment => {
    const start = elapsed;
    elapsed += (segment.end - segment.start) / segment.speed;
    return { ...segment, outputStart: start, outputEnd: elapsed };
  });
  return {
    ...motion, duration: elapsed,
    sourceTime(time) {
      const segment = timeline.find(item => time <= item.outputEnd) || timeline.at(-1);
      return Math.min(segment.end, segment.start + Math.max(0, time - segment.outputStart) * segment.speed);
    },
  };
}

export function splitMotionSegments(segments, time) {
  const index = segments.findIndex(segment =>
    time - segment.start >= MOTION_MIN_SEGMENT && segment.end - time >= MOTION_MIN_SEGMENT);
  if (index < 0 || segments.length >= MOTION_MAX_SEGMENTS) return null;
  const segment = segments[index];
  return [...segments.slice(0, index), { ...segment, end: time }, { ...segment, start: time }, ...segments.slice(index + 1)];
}

export function trimMotionSegments(segments, start, end) {
  if (end - start < MOTION_MIN_SEGMENT) return null;
  return segments.map(segment => ({ ...segment, start: Math.max(segment.start, start), end: Math.min(segment.end, end) }))
    .filter(segment => segment.start < segment.end);
}
