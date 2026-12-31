// WebGL2 scene for the anniversary page.
//
// The photos hang along one long trail that is secretly shaped like a 6. While
// you scroll, the camera flies close to it, so all you see is the next few
// photos; at the end it pulls back and the whole digit comes into view.
//
// Distances are world units. A photo is a bit over 1 unit tall. `u` is the
// position along the trail, and keeps counting through the final pull-back.

import { PATH_DATA, PATH_LENGTH, PATH_SAMPLES, pathAt } from './path';
import { heartbeat } from './constellation';
import {
  FULL_VERT, SKY_FRAG, SKY_COPY_FRAG, STAR_VERT, STAR_FRAG,
  DUST_VERT, GLOW_FRAG, HEART_VERT, PHOTO_VERT, PHOTO_FRAG,
} from './shaders';

const FOV = (40 * Math.PI) / 180;
const FOCAL = 1 / Math.tan(FOV / 2);
const NEAR = 0.05;
const FAR = 400;

const LEAD = 1.9;            // trail before the first year title
const TITLE_GAP = 1.6;       // clear space either side of a year title
const PHOTO_GAP = 0.8;
const SIDE = 0.62;           // photos alternate this far either side of the trail
const TAIL = 1.3;
export const FINALE_LEN = 7; // pull-back, in the same units as the trail
const HEART_POINTS = 220;
const HEART_LIFE = 2.8;
const ENTRY_S = 2.6;

const TINTS = [
  [0.95, 0.55, 0.30],
  [0.45, 0.48, 0.95],
  [0.85, 0.36, 0.42],
  [0.70, 0.34, 0.75],
  [0.30, 0.55, 0.72],
  [0.95, 0.42, 0.55],
];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clamp01 = (v) => clamp(v, 0, 1);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

function rng(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── where everything hangs ──
export function layoutTrail(photos, years) {
  const rand = rng(66);
  const items = [];
  const titles = [];
  let s = LEAD;
  let side = 1;
  years.forEach((y) => {
    s += titles.length ? TITLE_GAP - PHOTO_GAP : 0;
    titles.push({ year: y.year, s });
    s += TITLE_GAP;
    photos.forEach((p, index) => {
      if (p.year !== y.year) return;
      const h = p.aspect >= 1 ? 1.5 / p.aspect ** 0.95 : p.aspect < 0.6 ? 1.42 : 1.3;
      items.push({
        ...p, index, s, side,
        hw: (h * p.aspect) / 2, hh: h / 2,
        z: lerp(-0.75, 0.2, rand()),
        tilt: (rand() - 0.5) * 0.13,
        turn: (rand() - 0.5) * 0.3,
        phase: rand() * 6.28,
        out: SIDE + (rand() - 0.5) * 0.12,
      });
      side = -side;
      s += PHOTO_GAP;
    });
  });
  const length = s - PHOTO_GAP + TAIL;
  const scale = length / PATH_LENGTH;
  const at = (d, off, out = {}) => {
    pathAt(d / length, out);
    out.x = out.x * scale + out.nx * off;
    out.y = out.y * scale + out.ny * off;
    return out;
  };
  // for the ending: the same order, spread evenly so the digit has no gaps
  items.forEach((it, i) => { it.evenS = lerp(0.7, length - 0.7, i / (items.length - 1)); });
  titles.forEach((t) => {
    const p = at(t.s, 0);
    t.x = p.x;
    t.y = p.y;
  });
  return { items, titles, length, scale, at };
}

// ── files ──
const blobs = new Map();
function fetchBlob(name) {
  if (!blobs.has(name)) {
    blobs.set(name, fetch(`${process.env.PUBLIC_URL}/six/${name}`)
      .then((r) => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.blob(); })
      .catch((e) => { blobs.delete(name); throw e; }));
  }
  return blobs.get(name);
}

export function preloadFiles(photos) {
  return Promise.allSettled([fetchBlob('atlas.webp'), ...photos.slice(0, 4).map((p) => fetchBlob(`${p.id}.webp`))]);
}

export function createScene(canvas, { photos, years, reducedMotion, onFrame, onFail }) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return null;

  const trail = layoutTrail(photos, years);
  const { items, titles, length } = trail;
  const maxU = length + FINALE_LEN;
  const byDepth = [...items].sort((a, b) => a.z - b.z);
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const keepLoaded = small ? 12 : 22;

  // ── programs ──
  const shaders = [];
  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    shaders.push(sh);
    return sh;
  };
  const program = (vert, frag) => {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vert));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(p);
    return { p, u: {} };
  };
  const progs = {
    sky: program(FULL_VERT, SKY_FRAG),
    copy: program(FULL_VERT, SKY_COPY_FRAG),
    star: program(STAR_VERT, STAR_FRAG),
    dust: program(DUST_VERT, GLOW_FRAG),
    heart: program(HEART_VERT, GLOW_FRAG),
    photo: program(PHOTO_VERT, PHOTO_FRAG),
  };
  for (const key of Object.keys(progs)) {
    const { p, u } = progs[key];
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.warn(`Anniversary shader "${key}" failed:`, shaders.map((s) => gl.getShaderInfoLog(s)).filter(Boolean).join('\n') || gl.getProgramInfoLog(p));
      return null;
    }
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const { name } = gl.getActiveUniform(p, i);
      u[name] = gl.getUniformLocation(p, name);
    }
  }
  shaders.forEach((s) => gl.deleteShader(s));
  const use = (key) => { gl.useProgram(progs[key].p); return progs[key].u; };

  // ── geometry ──
  const attrib = (loc, data, size, divisor = 0) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(loc, divisor);
  };
  const vao = (fill) => {
    const v = gl.createVertexArray();
    gl.bindVertexArray(v);
    fill();
    gl.bindVertexArray(null);
    return v;
  };
  const rand = rng(2021);
  const gauss = () => (rand() + rand() + rand() + rand() - 2) / 1.15;
  const fill = (n, make) => {
    const out = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) out.set(make(i), i * 4);
    return out;
  };

  const starCount = small ? 500 : 900;
  const starVao = vao(() => attrib(0, fill(starCount, () => [rand(), rand(), rand(), rand()]), 4, 1));

  const dustCount = small ? 5200 : 9500;
  const dustFront = Math.round(dustCount * 0.16);       // drawn over the photos
  const dustVao = vao(() => {
    attrib(0, fill(dustCount, (i) => [rand(), gauss(), i < dustFront ? lerp(0.35, 1.3, rand()) : lerp(-1.5, -0.1, rand()), rand()]), 4);
    attrib(1, fill(dustCount, () => [0.02 + 0.13 * rand() ** 5, 0.0004 + rand() * 0.0011, rand(), rand()]), 4);
  });

  const GRID = 10;
  const quad = [];
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const [a, b, c, d] = [x, x + 1, y, y + 1].map((v) => (v / GRID) * 2 - 1);
      quad.push(a, c, b, c, a, d, a, d, b, c, b, d);
    }
  }
  const photoVao = vao(() => attrib(0, new Float32Array(quad), 2));
  const emptyVao = gl.createVertexArray();

  // ── textures ──
  const newTexture = (filter, wrap = gl.CLAMP_TO_EDGE) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return t;
  };
  gl.activeTexture(gl.TEXTURE0);
  const pathTex = newTexture(gl.NEAREST);
  const pathWorld = new Float32Array(PATH_DATA);
  for (let i = 0; i < PATH_SAMPLES; i++) {
    pathWorld[i * 4] *= trail.scale;
    pathWorld[i * 4 + 1] *= trail.scale;
  }
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, PATH_SAMPLES, 1, 0, gl.RGBA, gl.FLOAT, pathWorld);

  const skyTex = newTexture(gl.LINEAR);
  const skyFbo = gl.createFramebuffer();
  let skyW = 0;
  let skyH = 0;

  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const atlasTex = newTexture(gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([24, 18, 22, 255]));
  let atlasReady = false;
  let disposed = false;
  let lost = false;
  const uploads = [];         // decoded pictures waiting for the GPU, one per frame

  const decode = (name) => fetchBlob(name).then((b) => createImageBitmap(b));
  decode('atlas.webp').then((bmp) => {
    if (disposed) return;
    gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 3);    // smaller levels would bleed between tiles
    gl.generateMipmap(gl.TEXTURE_2D);
    bmp.close();
    atlasReady = true;
  }).catch((e) => { if (!disposed) { console.warn('Anniversary photos failed to load:', e); onFail(); } });

  const unload = (it) => {
    if (it.tex) gl.deleteTexture(it.tex);
    if (it.video) {
      it.video.pause();
      URL.revokeObjectURL(it.video.src);
      it.video.removeAttribute('src');
      it.video.load();
    }
    it.tex = null;
    it.video = null;
    it.load = null;
    it.mix = 0;
  };

  const load = (it) => {
    const token = {};
    it.load = token;
    const stale = () => disposed || it.load !== token;
    const still = () => decode(`${it.id}.webp`).then((bmp) => {
      if (stale()) { bmp.close(); return; }
      uploads.push({ it, token, bmp });
    });
    const job = it.clip
      ? fetchBlob(`${it.id}.mp4`).then((b) => {
        if (stale()) return;
        const v = document.createElement('video');
        v.muted = true;
        v.loop = true;
        v.playsInline = true;
        v.preload = 'auto';
        v.src = URL.createObjectURL(b);
        v.onerror = () => { if (!stale() && it.video === v && v.src) { it.video = null; gl.deleteTexture(it.tex); it.tex = null; it.mix = 0; still().catch(() => {}); } };
        it.video = v;
        it.tex = newTexture(gl.LINEAR);
        it.lastTime = -1;
      }).catch(still)
      : still();
    job.catch(() => { if (!stale()) it.retryAt = performance.now() + 4000; it.load = null; });
  };

  const pumpUpload = () => {
    while (uploads.length) {
      const { it, token, bmp } = uploads.shift();
      if (it.load !== token) { bmp.close(); continue; }
      it.tex = newTexture(gl.LINEAR_MIPMAP_LINEAR);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
      gl.generateMipmap(gl.TEXTURE_2D);
      bmp.close();
      it.ready = true;
      return;
    }
  };

  // keep full-size photos for what's near the camera; everything else uses the atlas
  const stream = (now) => {
    const ahead = velocity >= 0 ? 1.2 : -1.2;
    const wanted = focus >= 0 || q > 0.6
      ? (focus >= 0 ? [items[focus], items[(focus + 1) % items.length], items[(focus + items.length - 1) % items.length]] : [])
      : items.filter((it) => Math.abs(it.s - (u + ahead)) < keepLoaded * 0.5 * PHOTO_GAP);
    wanted.sort((a, b) => Math.abs(a.s - u) - Math.abs(b.s - u));
    let busy = items.filter((it) => it.load && !it.tex).length;
    wanted.forEach((it) => {
      if (!it.load && busy < 4 && !(it.retryAt > now)) { load(it); busy++; }
    });
    const have = items.filter((it) => it.load && it.tex);
    if (have.length > keepLoaded) {
      have.filter((it) => !wanted.includes(it) && it.lift < 0.01)
        .sort((a, b) => Math.abs(b.s - u) - Math.abs(a.s - u))
        .slice(0, have.length - keepLoaded)
        .forEach(unload);
    }
  };

  let sideScale = 1;
  const place = (it, pull) => {
    const p = trail.at(lerp(it.s, it.evenS, pull), it.side * it.out * sideScale, scratch);
    it.x = p.x;
    it.y = p.y;
  };
  const scratch = {};

  // ── camera ──
  // On narrow screens the camera leans toward the photo it's passing, but only when
  // moving slowly: photos alternate sides, so following them at speed would shake the view.
  const STEP = 0.1;
  let lean = [];
  let W = 1;
  let H = 1;
  let dpr = 1;
  let quality = 1;
  let viewH = 3;
  let finalDist = 60;
  let finalX = 0;
  let finalY = 0;

  const buildLean = (amount) => {
    lean = [];
    items.forEach((it) => place(it, 0));
    const stops = [...items.map((it) => ({ s: it.s, x: it.x, y: it.y })), ...titles.map((t) => ({ s: t.s, x: t.x, y: t.y }))];
    const p = {};
    for (let s = 0; s <= length + STEP; s += STEP) {
      trail.at(s, 0, p);
      let sum = 0.05;
      let gx = p.x * sum;
      let gy = p.y * sum;
      stops.forEach((o) => {
        const d = (o.s - s) / 0.5;
        if (Math.abs(d) > 4) return;
        const k = Math.exp(-d * d);
        sum += k;
        gx += o.x * k;
        gy += o.y * k;
      });
      // keep pace with the trail: only take the sideways part of the pull
      const side = (gx / sum - p.x) * p.nx + (gy / sum - p.y) * p.ny;
      lean.push([p.x + p.nx * side * amount, p.y + p.ny * side * amount]);
    }
  };
  const leanAt = (s) => {
    const f = clamp(s / STEP, 0, lean.length - 1.001);
    const i = Math.floor(f);
    const p = trail.at(s, 0, scratch);
    return [
      lerp(p.x, lerp(lean[i][0], lean[i + 1][0], f - i), calm),
      lerp(p.y, lerp(lean[i][1], lean[i + 1][1], f - i), calm),
    ];
  };

  const distFor = (h) => (h * FOCAL) / 2;

  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2) * quality;
    W = w;
    H = h;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const aspect = w / h;
    viewH = Math.max(2.9, 1.8 / aspect);
    sideScale = aspect < 0.8 ? 0.82 : 1;
    buildLean(aspect < 0.8 ? 0.6 : 0);

    // final framing: beside the text on wide screens, above it on tall ones
    const fullH = 1.96 * trail.scale + 2.6;
    const fullW = 1.12 * trail.scale + 2.6;
    let vh;
    if (aspect > 1) {
      vh = Math.max(fullH / 0.92, fullW / (0.46 * aspect));
      finalX = -0.2 * vh * aspect;
      finalY = 0;
    } else {
      vh = Math.max(fullH / 0.54, fullW / (0.92 * aspect));
      finalX = 0;
      finalY = -0.17 * vh;
    }
    finalDist = distFor(vh);

    const sw = Math.max(32, Math.round(w / 5));
    const sh = Math.max(32, Math.round(h / 5));
    if (sw !== skyW || sh !== skyH) {
      skyW = sw;
      skyH = sh;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, skyTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, skyW, skyH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, skyFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, skyTex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
  };

  // ── state ──
  let target = 0;             // where the scrollbar says we are
  let u = 0;
  let q = 0;                  // 0 on the trail, 1 fully pulled back
  let velocity = 0;
  let calm = 1;               // 1 at rest, 0 when scrolling fast
  let clock = 0;
  let started = 0;
  let last = 0;
  let raf = 0;
  let focus = -1;
  let hover = -1;
  let travel = 0;
  let slow = 0;
  let dimK = 0;
  const pointer = { x: -1, y: -1, nx: 0, ny: 0, sx: 0, sy: 0 };
  const hearts = [];
  let autoHearts = 0;
  items.forEach((it) => Object.assign(it, { reveal: 0, mix: 0, hoverK: 0, lift: 0, tex: null, load: null, video: null }));

  const cam = { pos: [0, 0, 1], right: [1, 0, 0], up: [0, 1, 0], fwd: [0, 0, -1], vp: new Float32Array(16) };
  const setCamera = (tx, ty, dist, yaw, pitch, roll) => {
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const f = [-sy * cp, -sp, -cy * cp];
    const r0 = [cy, 0, -sy];
    const u0 = [-sy * sp, cp, -cy * sp];
    const cr = Math.cos(roll);
    const sr = Math.sin(roll);
    const r = r0.map((v, i) => v * cr + u0[i] * sr);
    const up = u0.map((v, i) => v * cr - r0[i] * sr);
    const pos = [tx - f[0] * dist, ty - f[1] * dist, -f[2] * dist];
    const dot = (a) => -(a[0] * pos[0] + a[1] * pos[1] + a[2] * pos[2]);
    const px = FOCAL / (W / H);
    const a = (FAR + NEAR) / (NEAR - FAR);
    const b = (2 * FAR * NEAR) / (NEAR - FAR);
    const m = cam.vp;
    for (let i = 0; i < 3; i++) {
      m[i * 4] = r[i] * px;
      m[i * 4 + 1] = up[i] * FOCAL;
      m[i * 4 + 2] = -f[i] * a;
      m[i * 4 + 3] = f[i];
    }
    m[12] = dot(r) * px;
    m[13] = dot(up) * FOCAL;
    m[14] = -dot(f) * a + b;
    m[15] = dot(f);
    Object.assign(cam, { pos, right: r, up, fwd: f });
  };
  // world point -> css pixels + distance from the camera
  const project = (x, y, z) => {
    const m = cam.vp;
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return {
      x: ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * W,
      y: (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5) * H,
      w,
    };
  };
  const pxPerUnit = (w) => (H * FOCAL) / (2 * w);

  const spawnHeart = (x, y, size) => {
    if (hearts.length > 7) hearts.shift();
    hearts.push({ x, y, z: 0.4, size, born: clock, seed: Math.random() * 100 });
  };

  const tint = [0.9, 0.5, 0.4];

  // ── one frame ──
  const update = (dt, now) => {
    const prevU = u;
    u += (target - u) * (reducedMotion ? 1 : damp(6.5, dt));
    if (Math.abs(target - u) < 0.0004) u = target;
    velocity += ((u - prevU) / dt - velocity) * damp(5, dt);
    calm += (1 - smooth(clamp01(Math.abs(velocity) / 1.6)) - calm) * damp(2.5, dt);
    q = clamp01((u - length) / FINALE_LEN);
    const pull = reducedMotion ? (q > 0.45 ? 1 : 0) : easeInOut(clamp01(q / 0.86));

    pointer.sx += (pointer.nx - pointer.sx) * damp(4, dt);
    pointer.sy += (pointer.ny - pointer.sy) * damp(4, dt);

    const entry = reducedMotion ? 1 : clamp01((clock - started) / ENTRY_S);
    const entryK = 1 - (1 - entry) ** 4;
    const s = Math.min(u, length);
    const [lx, ly] = leanAt(s);
    const near = distFor(viewH);
    const dist = near * (finalDist / near) ** pull * (1 + (1 - entryK) * 1.6);
    const still = reducedMotion ? 0 : 1;
    const drift = still * pull * 0.13;
    const yaw = still * pointer.sx * 0.07 + Math.sin(clock * 0.24) * drift;
    const pitch = still * -pointer.sy * 0.05 + Math.cos(clock * 0.19) * drift * 0.45;
    const roll = still * (Math.sin(s * 0.1) * 0.02 * (1 - pull) + (1 - entryK) * -0.5);
    // move most of the way to the center early on, so the 6 stays framed as it appears
    const slide = smooth(clamp01(pull * 1.15));
    setCamera(lerp(lx, finalX, slide), lerp(ly, finalY, slide), dist, yaw, pitch, roll);

    travel += dt * (still * (1 - entryK) * 95);

    // year colors
    const y = titles.reduce((k, t, i) => (s > t.s - 1.2 ? i : k), 0);
    TINTS[y].forEach((c, i) => { tint[i] += (c - tint[i]) * damp(1.4, dt); });

    dimK += ((focus >= 0 ? 1 : 0) - dimK) * damp(7, dt);

    // photos
    hover = -1;
    let hoverZ = -Infinity;
    const unit = pxPerUnit(near);
    items.forEach((it, i) => {
      place(it, pull);
      const bob = still * Math.sin(clock * 0.55 + it.phase) * 0.018;
      const p = project(it.x, it.y, it.z);
      const k = pxPerUnit(p.w);
      const on = p.x > -it.hw * k && p.x < W + it.hw * k && p.y > -it.hh * k && p.y < H + it.hh * k;
      // the bowl closes right beside the stem, so keep far-off years out of sight until the end
      it.near = Math.max(1 - smooth(clamp01((Math.abs(it.s - u) - 6) / 1.5)), clamp01(pull * 4));
      it.onScreen = on && it.near > 0;
      const inView = p.x > 0.02 * W - it.hw * k * 0.5 && p.x < 0.98 * W + it.hw * k * 0.5
        && p.y > -it.hh * k * 0.4 && p.y < H + it.hh * k * 0.4;
      if (it.reveal < 1 && inView && it.near > 0.5 && atlasReady && entry > 0.35 && u > 0.12) {
        it.reveal = reducedMotion ? 1 : Math.min(1, it.reveal + dt / (pull > 0.2 ? 0.8 : 1.35));
      }
      if (focus < 0 && it.reveal > 0.5 && it.near > 0.5 && pointer.x >= 0 && it.z > hoverZ
        && Math.abs(pointer.x - p.x) < it.hw * k && Math.abs(pointer.y - p.y) < it.hh * k) {
        hover = i;
        hoverZ = it.z;
      }
      it.bob = bob;
      it.lift += ((i === focus ? 1 : 0) - it.lift) * (reducedMotion ? 1 : damp(7.5, dt));
      if (it.lift < 0.0005 && i !== focus) it.lift = 0;
      if (it.tex && it.mix < 1 && (!it.video || it.lastTime >= 0)) it.mix = Math.min(1, it.mix + dt * 3);
    });
    items.forEach((it, i) => { it.hoverK += ((i === hover ? 1 : 0) - it.hoverK) * damp(10, dt); });

    // hearts once the 6 is in view
    if (q > 0.93 && !reducedMotion) {
      if (clock > autoHearts) {
        const a = Math.random() * 6.28;
        spawnHeart(Math.cos(a) * trail.scale * (W > H ? 0.9 : 0.42), Math.sin(a) * trail.scale * 0.95, trail.scale * lerp(0.14, 0.24, Math.random()));
        autoHearts = clock + 1.6 + Math.random() * 1.6;
      }
    } else autoHearts = clock + 0.2;
    while (hearts.length && clock - hearts[0].born > HEART_LIFE) hearts.shift();

    stream(now);
    return { entry, entryK, pull, unit, year: y, near };
  };

  const drawPhoto = (un, it, beat, near, pull) => {
    if (!it.onScreen && it.lift === 0) return;
    if (it.reveal <= 0 && it.lift === 0) return;
    const swell = 1 + it.hoverK * lerp(0.045, 0.35, pull) + beat * 0.07 + pull * 0.12;
    let c = [it.x, it.y + it.bob, it.z + it.hoverK * 0.12];
    const ct = Math.cos(it.tilt);
    const st = Math.sin(it.tilt);
    const cu = Math.cos(it.turn);
    const su = Math.sin(it.turn);
    let ax = [ct * cu * it.hw * swell, st * it.hw * swell, -su * it.hw * swell];
    let ay = [-st * it.hh * swell, ct * it.hh * swell, 0];
    if (it.lift > 0) {
      // ease from the trail to the middle of the screen
      const L = smooth(it.lift);
      const d = near * 0.72;
      const vh = (2 * d) / FOCAL;
      const vw = vh * (W / H);
      const fit = Math.min((0.8 * vh) / (it.hh * 2), (0.92 * vw) / (it.hw * 2));
      const to = cam.pos.map((v, i) => v + cam.fwd[i] * d + cam.up[i] * vh * 0.025);
      c = c.map((v, i) => lerp(v, to[i], L));
      ax = ax.map((v, i) => lerp(v, cam.right[i] * it.hw * fit, L));
      ay = ay.map((v, i) => lerp(v, cam.up[i] * it.hh * fit, L));
    }
    gl.uniform3fv(un.uCenter, c);
    gl.uniform3fv(un.uAxisX, ax);
    gl.uniform3fv(un.uAxisY, ay);
    const flex = reducedMotion ? 0 : clamp(velocity * 0.007, -0.07, 0.07) * (1 - it.lift) * (1 - q);
    const p = trail.at(Math.min(it.s, length), 0, scratch);
    gl.uniform2f(un.uBend, p.ny * flex, -p.nx * flex);
    gl.uniform4f(un.uCell, (it.index % 8) / 8, Math.floor(it.index / 8) / 8, 1 / 8, 1 / 8);
    gl.uniform1f(un.uMix, it.tex ? smooth(it.mix) : 0);
    gl.uniform2f(un.uHalf, it.hw, it.hh);
    gl.uniform1f(un.uReveal, it.lift > 0 ? Math.max(it.reveal, it.lift) : it.reveal * it.near);
    gl.uniform1f(un.uSeed, it.phase * 13);
    const depthDim = lerp(0.78, 1, clamp01((it.z + 0.75) / 0.8));
    gl.uniform1f(un.uDim, lerp(lerp(depthDim, 1, q), 1, it.lift) * lerp(1, lerp(0.13, 1, it.lift), dimK));
    gl.uniform1f(un.uHover, it.hoverK * (1 - it.lift));
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, it.tex || atlasTex);
    gl.drawArrays(gl.TRIANGLES, 0, quad.length / 2);
  };

  const render = ({ entryK, pull, near }) => {
    const cw = canvas.width;
    const ch = canvas.height;
    const px = (ch * FOCAL) / 2;        // device px per unit at distance 1
    const beat = reducedMotion ? 0 : heartbeat(clock) * clamp01((q - 0.8) / 0.15);
    const pulse = q > 0.85 && !reducedMotion ? ((clock * 0.32) % 1.5) - 0.2 : -9;

    pumpUpload();
    items.forEach((it) => {
      const v = it.video;
      if (!v) return;
      const active = (it.onScreen && q < 0.5) || it.lift > 0.01;
      if (active && v.paused) v.play().catch(() => {});
      if (!active && !v.paused) v.pause();
      if (active && v.readyState >= 2 && v.currentTime !== it.lastTime) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, it.tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v);
        it.lastTime = v.currentTime;
      }
    });

    gl.disable(gl.BLEND);
    gl.bindVertexArray(emptyVao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, skyFbo);
    gl.viewport(0, 0, skyW, skyH);
    let un = use('sky');
    gl.uniform2f(un.uPan, cam.pos[0] * 0.055 + pointer.sx * 0.02, cam.pos[1] * 0.055);
    gl.uniform1f(un.uAspect, W / H);
    gl.uniform1f(un.uZoom, 1.5 + pull * 1.1);
    gl.uniform1f(un.uTime, clock);
    gl.uniform3fv(un.uTint, tint);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, cw, ch);
    un = use('copy');
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, skyTex);
    gl.uniform1i(un.uSky, 0);
    gl.uniform1f(un.uDim, entryK * lerp(1, 0.4, dimK));
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    // stars
    un = use('star');
    gl.bindVertexArray(starVao);
    gl.uniformMatrix4fv(un.uVP, false, cam.vp);
    gl.uniform3fv(un.uCam, cam.pos);
    const box = lerp(16, 90, pull);
    gl.uniform3f(un.uBox, box * Math.max(1, W / H), box, box * 1.4);
    const p = trail.at(Math.min(u, length), 0, scratch);
    const streak = reducedMotion ? 0 : clamp(velocity * 0.03, -0.5, 0.5) * (1 - pull);
    gl.uniform3f(un.uStreak, p.ny * streak, -p.nx * streak, reducedMotion ? 0 : (1 - entryK) * 5);
    gl.uniform1f(un.uTravel, travel);
    gl.uniform2f(un.uRes, cw, ch);
    gl.uniform1f(un.uPx, dpr);
    gl.uniform1f(un.uTime, clock);
    gl.uniform1f(un.uAlpha, lerp(0.9, 0.35, dimK));
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, starCount);

    const drawDust = (first, count, alpha) => {
      const d = use('dust');
      gl.bindVertexArray(dustVao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, pathTex);
      gl.uniform1i(d.uPath, 0);
      gl.uniformMatrix4fv(d.uVP, false, cam.vp);
      gl.uniform1f(d.uTime, reducedMotion ? 0 : clock);
      gl.uniform1f(d.uPx, px * (1 + pull * 3.2));
      gl.uniform1f(d.uMaxPx, 90 * dpr);
      gl.uniform1f(d.uWidth, 0.72);
      gl.uniform1f(d.uPulse, pulse);
      gl.uniform1f(d.uBeat, beat);
      gl.uniform1f(d.uSharp, pull);
      gl.uniform1f(d.uAlpha, alpha * entryK * lerp(1, 0.2, dimK));
      gl.drawArrays(gl.POINTS, first, count);
    };
    drawDust(dustFront, dustCount - dustFront, 0.95);

    const photoPass = (list) => {
      const d = use('photo');
      gl.bindVertexArray(photoVao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, atlasTex);
      gl.uniform1i(d.uAtlas, 0);
      gl.uniform1i(d.uTex, 1);
      gl.uniformMatrix4fv(d.uVP, false, cam.vp);
      gl.uniform2f(d.uLight, pointer.sx * 0.5, pointer.sy * 0.5);
      gl.uniform1f(d.uTime, clock);
      list.forEach((it) => drawPhoto(d, it, beat, near, pull));
    };
    photoPass(byDepth.filter((it) => it.lift === 0));
    drawDust(0, dustFront, lerp(0.6, 0.85, pull));
    const lifted = byDepth.filter((it) => it.lift > 0).sort((a, b) => a.lift - b.lift);
    if (lifted.length) photoPass(lifted);

    if (hearts.length) {
      const d = use('heart');
      gl.bindVertexArray(emptyVao);
      gl.uniformMatrix4fv(d.uVP, false, cam.vp);
      gl.uniform1f(d.uPx, px);
      gl.uniform1f(d.uMaxPx, 60 * dpr);
      gl.uniform1f(d.uAlpha, lerp(1, 0.2, dimK));
      hearts.forEach((h) => {
        gl.uniform3f(d.uCenter, h.x, h.y, h.z);
        gl.uniform1f(d.uAge, clock - h.born);
        gl.uniform1f(d.uSize, h.size);
        gl.uniform1f(d.uSeed, h.seed);
        gl.drawArrays(gl.POINTS, 0, HEART_POINTS);
      });
    }
  };

  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    if (lost) return;
    const raw = (now - last) / 1000;
    last = now;
    const dt = clamp(raw, 0.001, 0.1);
    clock += dt;
    // drop resolution a notch if the device can't keep up
    if (clock - started > 4 && raw < 0.5) {
      slow += ((raw > 0.024 ? 1 : 0) - slow) * 0.02;
      if (slow > 0.6 && dpr > 1) {
        quality *= 0.8;
        if (Math.min(window.devicePixelRatio || 1, 2) * quality < 1) quality = 1 / Math.min(window.devicePixelRatio || 1, 2);
        slow = 0;
        resize();
      }
    }
    const info = update(dt, now);
    render(info);
    const it = focus >= 0 ? items[focus] : null;
    // the photo the camera is passing, for the date readout
    const passing = items.reduce((b, o) => (Math.abs(o.s - u) < Math.abs(b.s - u) ? o : b), items[0]);
    onFrame({
      u, q, pull: info.pull, entry: info.entry, year: info.year,
      photo: it || (u > titles[0].s ? passing : null),
      hover: hover >= 0,
      titles: titles.map((t) => {
        const pt = project(t.x, t.y, 0.05);
        return { x: pt.x, y: pt.y, k: info.near / pt.w };
      }),
      unit: info.unit,
    });
  };

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    if (!disposed) onFail();
  });

  resize();
  return {
    items,
    titles,
    maxU,
    length,
    start(at = 0) {
      u = target = at;
      last = performance.now();
      started = clock;
      raf = requestAnimationFrame(frame);
    },
    resize,
    setTarget(v) { target = clamp(v, 0, maxU); },
    setPointer(x, y) {
      pointer.x = x;
      pointer.y = y;
      if (x >= 0) {
        pointer.nx = (x / W) * 2 - 1;
        pointer.ny = (y / H) * 2 - 1;
      }
    },
    // index of the photo under a point, or -1
    pick(x, y) {
      let best = -1;
      items.forEach((it, i) => {
        if (it.reveal < 0.4 || it.near < 0.5) return;
        const p = project(it.x, it.y, it.z);
        const k = pxPerUnit(p.w);
        if (Math.abs(x - p.x) < it.hw * k && Math.abs(y - p.y) < it.hh * k && (best < 0 || it.z > items[best].z)) best = i;
      });
      return best;
    },
    nearest() {
      return items.reduce((b, it, i) => (Math.abs(it.s - u) < Math.abs(items[b].s - u) ? i : b), 0);
    },
    focus(i) { focus = i; },
    // a heart where the visitor clicked
    heartAt(x, y) {
      if (reducedMotion) return;
      const d = Math.hypot(cam.pos[2]);
      const vh = (2 * d) / FOCAL;
      const wx = ((x / W) - 0.5) * vh * (W / H);
      const wy = (0.5 - y / H) * vh;
      const hit = [0, 1].map((i) => cam.pos[i] + cam.fwd[i] * d + cam.right[i] * wx + cam.up[i] * wy);
      spawnHeart(hit[0], hit[1], vh * 0.075);
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      items.forEach(unload);
      uploads.splice(0).forEach((x) => x.bmp.close());
      const ext = gl.getExtension('WEBGL_lose_context');
      if (ext) ext.loseContext();
    },
  };
}
