// The stroke of a "6", shared by the constellation on the home page and the
// photo trail on the anniversary page. Unit space, y up: the digit is about
// 1.1 wide and 2 tall, centered on the origin. The stroke starts at the top
// right, sweeps down the left side, then goes once around the bowl.

export const BOWL = { x: 0, y: -0.42, r: 0.56 };
const STEM = [[0.44, 0.98], [-0.12, 0.86], [-0.56, 0.28], [-BOWL.r, BOWL.y]];
const CLOSE_GAP = 0.32;     // radians left open where the bowl meets the stem
const SAMPLES = 1024;

function rawPoints() {
  const pts = [];
  const n = 600;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const u = 1 - t;
    const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    pts.push([
      k.reduce((s, c, j) => s + c * STEM[j][0], 0),
      k.reduce((s, c, j) => s + c * STEM[j][1], 0),
    ]);
  }
  for (let i = 0; i <= n; i++) {
    const a = Math.PI + (i / n) * (Math.PI * 2 - CLOSE_GAP);
    pts.push([BOWL.x + Math.cos(a) * BOWL.r, BOWL.y + Math.sin(a) * BOWL.r]);
  }
  return pts;
}

// resampled at equal arc lengths: x, y, and the left-hand normal
function build() {
  const pts = rawPoints();
  const len = [0];
  for (let i = 1; i < pts.length; i++) {
    len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const total = len[len.length - 1];
  const out = new Float32Array(SAMPLES * 4);
  let j = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const d = (i / (SAMPLES - 1)) * total;
    while (j < len.length - 2 && len[j + 1] < d) j++;
    const f = (d - len[j]) / (len[j + 1] - len[j] || 1);
    const [ax, ay] = pts[j];
    const [bx, by] = pts[j + 1];
    const tl = Math.hypot(bx - ax, by - ay) || 1;
    out.set([ax + (bx - ax) * f, ay + (by - ay) * f, -(by - ay) / tl, (bx - ax) / tl], i * 4);
  }
  return { data: out, length: total };
}

const built = build();
export const PATH_SAMPLES = SAMPLES;
export const PATH_DATA = built.data;
export const PATH_LENGTH = built.length;

// t in 0..1 along the stroke; extends in a straight line past either end
export function pathAt(t, out = {}) {
  const c = Math.max(0, Math.min(1, t));
  const f = c * (SAMPLES - 1);
  const i = Math.min(SAMPLES - 2, Math.floor(f));
  const k = f - i;
  const a = i * 4;
  const mix = (o) => PATH_DATA[a + o] * (1 - k) + PATH_DATA[a + 4 + o] * k;
  out.nx = mix(2);
  out.ny = mix(3);
  const over = (t - c) * PATH_LENGTH;
  out.x = mix(0) + out.ny * over;     // tangent = normal turned clockwise
  out.y = mix(1) - out.nx * over;
  return out;
}
