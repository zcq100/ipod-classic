const innerRadius = .43;
const outerRadius = 1.1;
const volumeStepAngle = .055;
const volumeReverseAngle = .15;

export function volumeWheelStep({remainder, direction = 0, reversal = 0}, delta) {
  if (delta === null) return {steps: 0, remainder: 0, direction, reversal: 0};

  const forward = delta * direction;
  if (direction && (forward < 0 || reversal)) {
    const travelBack = reversal - forward;
    if (travelBack >= volumeReverseAngle) {
      direction = -direction;
      const step = wheelStep(0, (travelBack - volumeReverseAngle) * direction, volumeStepAngle);
      return {...step, direction, reversal: 0};
    }
    if (travelBack > 0) return {steps: 0, remainder, direction, reversal: travelBack};
    // 回到原方向的最远点之后，才继续累计音量变化。
    delta = -travelBack * direction;
  }

  const step = wheelStep(remainder, delta, volumeStepAngle);
  return {...step, direction: direction || Math.sign(step.steps), reversal: 0};
}

export function wheelStep(remainder, delta, stepAngle) {
  if (delta === null) return {steps: 0, remainder: 0};
  const angle = remainder + delta;
  const steps = Math.trunc(angle / stepAngle) || 0;
  return {steps, remainder: angle - steps * stepAngle};
}

export const wheelPlaneCorners = [[0, 0], [100, 0], [100, 100], [0, 100]];

export function makeWheelPlane(wheel) {
  // 浏览器会将探针和转盘一起投影，测得的坐标包含 CSS 的旋转与透视。
  const probes = Array.from(wheel.querySelectorAll('.wheel-plane-point'));
  return () => {
    const points = probes.map(probe => {
      const {x, y} = probe.getBoundingClientRect();
      return {x, y};
    });
    const project = points.length === 4 && invertQuad(points);
    if (project) return project;
    const {left, top, width, height} = wheel.getBoundingClientRect();
    return (x, y) => ({x: (x - left) * 2 / (width || 1) - 1, y: (y - top) * 2 / (height || 1) - 1});
  };
}

export function invertQuad([p0, p1, p2, p3]) {
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
  const determinant = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(determinant) < 1e-6) return null;
  const g = (dx3 * dy2 - dx2 * dy3) / determinant;
  const h = (dx1 * dy3 - dx3 * dy1) / determinant;
  const a = p1.x - p0.x + g * p1.x, b = p3.x - p0.x + h * p3.x;
  const d = p1.y - p0.y + g * p1.y, e = p3.y - p0.y + h * p3.y;
  return (x, y) => {
    const A = a - x * g, B = b - x * h, D = d - y * g, E = e - y * h;
    const det = A * E - B * D;
    const px = x - p0.x, py = y - p0.y;
    return {x: 2 * (E * px - B * py) / det - 1, y: 2 * (A * py - D * px) / det - 1};
  };
}

export function wheelArc(previous, next) {
  const r1 = Math.hypot(previous.x, previous.y), r2 = Math.hypot(next.x, next.y);
  if (!Number.isFinite(r1 + r2) || Math.min(r1, r2) < innerRadius || Math.max(r1, r2) > outerRadius) return null;
  const dx = next.x - previous.x, dy = next.y - previous.y;
  const distanceSquared = dx * dx + dy * dy;
  if (distanceSquared === 0) return 0;
  const dot = previous.x * next.x + previous.y * next.y;
  const cross = previous.x * next.y - previous.y * next.x;
  const closestFraction = -(previous.x * dx + previous.y * dy) / distanceSquared;
  // 即使浏览器合并了移动事件，横穿中心的直线也不能累计成一段转动。
  if (closestFraction > 0 && closestFraction < 1 && Math.abs(cross) / Math.sqrt(distanceSquared) < innerRadius) return null;
  return Math.atan2(cross, dot);
}
