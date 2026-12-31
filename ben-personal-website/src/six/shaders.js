// GLSL for the anniversary page. Everything shares one camera: uVP.

const HEAD = `#version 300 es
precision highp float;
`;

const NOISE = `
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
`;

export const FULL_VERT = `${HEAD}
out vec2 vUv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

// slow clouds, rendered small and scaled up
export const SKY_FRAG = `${HEAD}${NOISE}
in vec2 vUv;
out vec4 outColor;
uniform vec2 uPan;
uniform float uAspect;
uniform float uZoom;
uniform float uTime;
uniform vec3 uTint;
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; }
  return s;
}
void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0) * uZoom + uPan;
  float w = fbm(p * 1.1 + uTime * 0.012);
  float n = fbm(p * 1.5 + vec2(w * 1.7, -w) + 4.0);
  float m = fbm(p * 0.7 - 9.0);
  float cloud = smoothstep(0.42, 0.9, n) * smoothstep(0.3, 0.7, m);
  vec3 indigo = vec3(0.30, 0.31, 0.62);
  vec3 col = mix(indigo * 0.5, uTint, smoothstep(0.35, 0.7, w)) * cloud * 0.42;
  col += uTint * 0.035 * m;
  float vig = 1.0 - 0.55 * dot(vUv - 0.5, vUv - 0.5) * 2.0;
  outColor = vec4(sqrt(max(col * vig, 0.0)), 1.0);     // sqrt keeps the dark end smooth in 8 bits
}
`;

export const SKY_COPY_FRAG = `${HEAD}${NOISE}
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uSky;
uniform float uDim;
void main() {
  vec3 c = texture(uSky, vUv).rgb;
  vec3 col = vec3(0.0392) + c * c * uDim;
  outColor = vec4(col + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}
`;

// Distant stars. They fill a box that wraps around the camera, and stretch
// along the camera's motion.
export const STAR_VERT = `${HEAD}
layout(location = 0) in vec4 aSeed;
uniform mat4 uVP;
uniform vec3 uCam;
uniform vec3 uBox;
uniform vec3 uStreak;
uniform vec2 uRes;
uniform float uPx;
uniform float uTime;
uniform float uTravel;
out vec2 vQ;
out vec4 vCol;
void main() {
  vec3 p = aSeed.xyz * uBox;
  p.z += uTravel;
  p = mod(p - uCam, uBox) - uBox * vec3(0.5, 0.5, 1.0) + uCam;
  p.z -= 0.4;
  vec4 a = uVP * vec4(p, 1.0);
  vec4 b = uVP * vec4(p - uStreak, 1.0);
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  float bad = step(a.w, 0.05) + step(b.w, 0.05);
  vec2 sa = a.xy / a.w * uRes * 0.5;
  vec2 sb = b.xy / b.w * uRes * 0.5;
  vec2 d = sa - sb;
  float len = length(d);
  vec2 dir = len > 0.5 ? d / len : vec2(1.0, 0.0);
  float depth = clamp(-(p.z - uCam.z) / uBox.z, 0.0, 1.0);
  float r = (0.7 + 2.2 * pow(aSeed.w, 6.0)) * uPx * mix(2.4, 1.1, depth) * 1.6;
  vec2 mid = (sa + sb) * 0.5;
  vec2 pos = mid + dir * corner.x * (len * 0.5 + r) + vec2(-dir.y, dir.x) * corner.y * r;
  vQ = vec2(corner.x, corner.y);
  float tw = 0.7 + 0.3 * sin(uTime * (0.8 + aSeed.w * 2.0) + aSeed.x * 60.0);
  float fade = smoothstep(1.0, 0.75, depth) * smoothstep(0.0, 0.08, depth);
  vec3 c = mix(vec3(0.72, 0.75, 1.0), vec3(1.0, 0.86, 0.78), step(0.55, fract(aSeed.w * 7.3)));
  vCol = vec4(c, tw * fade * (0.35 + 0.65 * aSeed.w) / (1.0 + len / (r * 14.0)));
  gl_Position = bad > 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(pos / (uRes * 0.5), 0.0, 1.0);
}
`;

export const STAR_FRAG = `${HEAD}
in vec2 vQ;
in vec4 vCol;
out vec4 outColor;
uniform float uAlpha;
void main() {
  float d = length(vQ);
  float a = exp(-d * d * 5.0) * vCol.a * uAlpha;
  outColor = vec4(vCol.rgb * a, 0.0);
}
`;

// Gold and rose dust flowing along the trail
export const DUST_VERT = `${HEAD}
layout(location = 0) in vec4 aSeed;    // along, across (gaussian), depth, random
layout(location = 1) in vec4 aMore;    // size, speed, color, phase
uniform sampler2D uPath;
uniform mat4 uVP;
uniform float uTime;
uniform float uPx;
uniform float uWidth;
uniform float uPulse;
uniform float uBeat;
uniform float uSharp;
uniform float uMaxPx;
out vec4 vCol;
const float N = 1024.0;
vec4 pathAt(float t) {
  float f = clamp(t, 0.0, 1.0) * (N - 1.0);
  int i = int(min(floor(f), N - 2.0));
  return mix(texelFetch(uPath, ivec2(i, 0), 0), texelFetch(uPath, ivec2(i + 1, 0), 0), f - float(i));
}
void main() {
  float t = fract(aSeed.x + uTime * aMore.y);
  vec4 pt = pathAt(t);
  float sway = sin(uTime * 0.35 + aMore.w * 6.28 + t * 40.0) * 0.12;
  vec3 p = vec3(pt.xy + pt.zw * (aSeed.y + sway) * uWidth, aSeed.z);
  gl_Position = uVP * vec4(p, 1.0);
  float w = max(gl_Position.w, 0.001);
  float wave = exp(-pow((t - uPulse) * 9.0, 2.0));
  float size = aMore.x * (1.0 + uBeat * 0.35 + wave * 0.9);
  float px = size * uPx / w;
  gl_PointSize = clamp(px, 1.6, uMaxPx);
  float tw = 0.65 + 0.35 * sin(uTime * (1.0 + aSeed.w * 2.5) + aMore.w * 6.28);
  vec3 rose = vec3(1.0, 0.52, 0.55);
  vec3 gold = vec3(1.0, 0.78, 0.50);
  vec3 pale = vec3(1.0, 0.93, 0.88);
  vec3 c = aMore.z < 0.45 ? rose : aMore.z < 0.82 ? gold : pale;
  float ends = smoothstep(0.0, 0.015, t) * smoothstep(1.0, 0.985, t);
  float near = smoothstep(0.5, 1.6, w);
  float tiny = min(1.0, px / 1.6);
  vCol = vec4(c, tw * ends * near * tiny * (0.55 + wave * 0.9 + uSharp * 0.5));
}
`;

export const GLOW_FRAG = `${HEAD}
in vec4 vCol;
out vec4 outColor;
uniform float uAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = (exp(-d * d * 22.0) + exp(-d * d * 5.0) * 0.28) * smoothstep(1.0, 0.8, d) * vCol.a * uAlpha;
  outColor = vec4(mix(vCol.rgb, vec3(1.0), exp(-d * d * 40.0) * 0.6) * a, 0.0);
}
`;

// a burst of sparks that opens into a heart
export const HEART_VERT = `${HEAD}
uniform mat4 uVP;
uniform vec3 uCenter;
uniform float uAge;
uniform float uSize;
uniform float uSeed;
uniform float uPx;
uniform float uMaxPx;
out vec4 vCol;
float h1(float n) { return fract(sin(n * 91.17 + uSeed * 17.3) * 43758.5453); }
void main() {
  float id = float(gl_VertexID);
  float a = id / 220.0 * 6.28318;
  float s = sin(a);
  vec2 heart = vec2(16.0 * s * s * s, 13.0 * cos(a) - 5.0 * cos(2.0 * a) - 2.0 * cos(3.0 * a) - cos(4.0 * a)) / 16.0;
  float r1 = h1(id), r2 = h1(id + 500.0), r3 = h1(id + 900.0);
  float inner = r1 < 0.72 ? 1.0 : 0.25 + 0.7 * r2;
  float open = 1.0 - pow(1.0 - min(uAge / 0.9, 1.0), 4.0);
  float drift = max(uAge - 0.7, 0.0);
  vec2 p = heart * inner * open * (0.97 + 0.06 * r3);
  p += (vec2(r2, r3) - 0.5) * drift * 0.35;
  p.y -= drift * drift * 0.13;
  gl_Position = uVP * vec4(uCenter + vec3(p * uSize, (r1 - 0.5) * 0.2 * uSize), 1.0);
  float life = 1.0 - smoothstep(1.0 + r2 * 0.6, 2.0 + r2 * 0.6, uAge);
  float flick = 0.6 + 0.4 * sin(uAge * (14.0 + r3 * 20.0) + r1 * 6.28);
  gl_PointSize = clamp((0.05 + 0.07 * r3) * uSize * uPx / max(gl_Position.w, 0.001), 2.0, uMaxPx);
  vCol = vec4(mix(vec3(1.0, 0.42, 0.50), vec3(1.0, 0.82, 0.62), r2), life * mix(1.0, flick, step(0.8, uAge)));
}
`;

export const PHOTO_VERT = `${HEAD}
layout(location = 0) in vec2 aPos;     // -1..1 grid
uniform mat4 uVP;
uniform vec3 uCenter;
uniform vec3 uAxisX;
uniform vec3 uAxisY;
uniform vec2 uBend;
out vec2 vUv;
void main() {
  vUv = vec2(aPos.x, -aPos.y) * 0.5 + 0.5;
  vec3 p = uCenter + uAxisX * aPos.x + uAxisY * aPos.y;
  // prints flex a little as they fly past
  p.z -= dot(aPos * aPos, abs(uBend));
  p.xy -= uBend * dot(aPos, aPos) * 0.18;
  gl_Position = uVP * vec4(p, 1.0);
}
`;

export const PHOTO_FRAG = `${HEAD}${NOISE}
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uAtlas;
uniform sampler2D uTex;
uniform vec4 uCell;         // atlas offset, scale
uniform float uMix;         // 0 atlas, 1 full photo
uniform vec2 uHalf;         // half size, world units
uniform float uReveal;
uniform float uDim;
uniform float uHover;
uniform vec2 uLight;
uniform float uSeed;
uniform float uTime;
void main() {
  vec2 uv = clamp(vUv, 0.0, 1.0);
  vec2 p = (vUv * 2.0 - 1.0) * uHalf;
  float rad = 0.045;
  vec2 q = abs(p) - uHalf + rad;
  float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - rad;
  float aa = max(fwidth(sd), 1e-4);
  float mask = 1.0 - smoothstep(-aa, aa * 0.3, sd);

  vec3 col = texture(uAtlas, uCell.xy + mix(vec2(0.008), vec2(0.992), uv) * uCell.zw).rgb;
  if (uMix > 0.0) col = mix(col, texture(uTex, uv).rgb, uMix);

  // a soft sheen that follows the pointer, and a hairline edge
  float sheen = exp(-pow(dot(vUv - 0.5 - uLight * 0.7, normalize(vec2(0.8, -0.6))) * 3.2, 2.0));
  col += sheen * (0.035 + 0.06 * uHover);
  col = mix(col, vec3(1.0, 0.86, 0.82), smoothstep(-0.012 - aa, -0.012 + aa, sd) * (0.22 + 0.5 * uHover));
  col *= uDim;

  // settles out of stardust: grains, then a glowing edge, then the photo
  if (uReveal < 1.0) {
    float n = noise(vUv * uHalf * 9.0 + uSeed) * 0.6 + noise(vUv * uHalf * 30.0 - uSeed) * 0.28
            + 0.12 * hash(floor(vUv * uHalf * 180.0));
    n = n * 0.7 + 0.3 * length(vUv - 0.5) * 1.4;
    float edge = uReveal * 1.35 - 0.15 - n;
    float body = smoothstep(0.0, 0.05, edge);
    float glow = exp(-abs(edge) * 16.0) * (1.0 - smoothstep(0.85, 1.0, uReveal));
    float grain = step(0.80, hash(floor(vUv * uHalf * 120.0) + floor(uTime * 9.0))) * exp(-abs(edge) * 6.0);
    vec3 ember = mix(vec3(1.0, 0.45, 0.45), vec3(1.0, 0.80, 0.55), n);
    float a = body * mask;
    float g = (glow * 0.85 + grain * 0.8 * (1.0 - uReveal)) * mask * smoothstep(0.0, 0.12, uReveal);
    outColor = vec4(col * a + ember * g, a);
    return;
  }
  outColor = vec4(col * mask, mask);
}
`;
