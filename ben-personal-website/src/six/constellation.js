// The hidden "6" on the home page.
//
// Six warm stars sit among the drifting ones. Clicking one lights it and links
// it to the last. Lighting all six pulls the sky together into a glowing 6,
// and clicking that dives through its bowl into the anniversary page.
//
// Draws onto StarField's 2D canvas; StarField owns the frame loop.

import { BOWL, pathAt } from './path';

const COUNT = 6;
const FIRST_YEAR = 2021;
const TWO_PI = Math.PI * 2;
const ROSE = '255, 158, 158';
const GOLD = '255, 208, 150';
const PALE = '255, 240, 230';
const SPRITE = 64;

const HIT = 38;               // click radius around each star
const GATHER_MS = 2300;
const DIVE_MS = 1500;
const DIVE_HANDOFF = 0.62;    // fraction of the dive at which the next page takes over
const SCATTER_MS = 900;

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);
const easeOut = (t) => 1 - (1 - t) ** 3;
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

// two quick beats and a rest, 0..1
export function heartbeat(seconds) {
  const p = (seconds % 1.5) / 1.5;
  const bump = (c, w) => Math.exp(-(((p - c) / w) ** 2));
  return bump(0.12, 0.05) + 0.6 * bump(0.3, 0.06);
}

let sprites = null;
function sprite(color) {
  if (!sprites) {
    sprites = {};
    [ROSE, GOLD, PALE].forEach((c) => {
      const s = document.createElement('canvas');
      s.width = s.height = SPRITE;
      const g = s.getContext('2d');
      const h = SPRITE / 2;
      const grad = g.createRadialGradient(h, h, 0, h, h, h);
      grad.addColorStop(0, `rgba(${PALE},1)`);
      grad.addColorStop(0.12, `rgba(${c},0.9)`);
      grad.addColorStop(0.4, `rgba(${c},0.22)`);
      grad.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = grad;
      g.fillRect(0, 0, SPRITE, SPRITE);
      sprites[c] = s;
    });
  }
  return sprites[color];
}

function stamp(ctx, color, x, y, r, alpha) {
  if (alpha <= 0.004) return;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(sprite(color), x - r, y - r, r * 2, r * 2);
}

// four-point glint
function glint(ctx, x, y, r, alpha) {
  if (alpha <= 0.01) return;
  const k = r * 0.09;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.fillStyle = `rgb(${PALE})`;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + k, y - k, x + r, y);
  ctx.quadraticCurveTo(x + k, y + k, x, y + r);
  ctx.quadraticCurveTo(x - k, y + k, x - r, y);
  ctx.quadraticCurveTo(x - k, y - k, x, y - r);
  ctx.fill();
}

/**
 * onFirst:  the first star was lit (good time to preload the next page)
 * onStage:  true while the 6 has taken over the screen
 * onReady:  the 6 has formed; gets the spot for its button, or null when it goes
 * onEnter:  the dive is far enough along to show the next page
 */
export function createConstellation({ reducedMotion, onFirst, onStage, onReady, onEnter }) {
  let w = 0;
  let h = 0;
  let rects = [];
  let hole = null;            // the black hole's box, once it's there
  let phase = 'idle';         // idle | gather | hold | dive | scatter
  let since = 0;
  let entered = false;
  let stars = [];
  let lit = [];
  let dust = [];
  let sparks = [];
  let layout = { cx: 0, cy: 0, k: 1 };

  const go = (next, now) => { phase = next; since = now; };

  // ── placement ──
  const free = (x, y, pad) => x > 26 && y > 26 && x < w - 26 && y < h - 26
    && (hole ? [...rects, hole] : rects).every((r) => x < r.left - pad || x > r.right + pad || y < r.top - pad || y > r.bottom + pad);

  const findSpot = (others) => {
    let best = null;
    let bestScore = -Infinity;
    for (let i = 0; i < 140; i++) {
      const x = 26 + Math.random() * (w - 52);
      const y = 26 + Math.random() * (h - 52);
      const pad = i < 100 ? 34 : 16;
      if (!free(x, y, pad)) continue;
      // spread out, but with enough noise that it doesn't look like a grid
      const near = others.reduce((m, o) => Math.min(m, Math.hypot(o.x - x, o.y - y)), Math.hypot(w, h) / 3);
      const score = near + Math.random() * 90;
      if (score > bestScore) { bestScore = score; best = { x, y }; }
    }
    return best || { x: 30 + Math.random() * (w - 60), y: h - 34 };
  };

  const makeStars = (now) => {
    stars = [];
    lit = [];
    for (let i = 0; i < COUNT; i++) {
      const p = findSpot(stars);
      stars.push({ ...p, fx: p.x / w, fy: p.y / h, phase: Math.random() * TWO_PI, color: i % 2 ? GOLD : ROSE, litAt: 0, order: -1, born: now + 150 + i * 90 });
    }
  };

  const placeSix = () => {
    // height leaves room for the button underneath
    const size = Math.min(h * 0.66, w * 1.05, 620);
    layout = { cx: w / 2, cy: h * 0.46, k: size / 2 };
  };

  const point = (t, lateral, out) => {
    pathAt(t, out);
    out.sx = layout.cx + (out.x + out.nx * lateral) * layout.k;
    out.sy = layout.cy - (out.y + out.ny * lateral) * layout.k;
    return out;
  };

  const buildDust = () => {
    const n = w < 700 ? 620 : 1250;
    const tmp = {};
    dust = [];
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const lateral = gauss() * 0.085;
      point(t, lateral, tmp);
      // start from one of the six stars, or drift in from anywhere
      const src = i % 3 ? stars[i % COUNT] : { x: Math.random() * w, y: Math.random() * h };
      const a = Math.random() * TWO_PI;
      dust.push({
        t, lateral,
        ox: src.x + Math.cos(a) * 14 * Math.random(), oy: src.y + Math.sin(a) * 14 * Math.random(),
        swirl: (Math.random() - 0.5) * 0.9,
        delay: t * 0.42 + Math.random() * 0.12,
        r: 1.6 + Math.random() ** 3 * 7,
        a: 0.35 + Math.random() * 0.6,
        color: Math.random() < 0.5 ? ROSE : Math.random() < 0.7 ? GOLD : PALE,
        phase: Math.random() * TWO_PI,
        speed: 0.004 + Math.random() * 0.008,
        px: src.x, py: src.y, dx: 0, dy: 0,
      });
    }
  };

  const light = (star, now) => {
    star.litAt = now;
    star.order = lit.length;
    lit.push(star);
    if (!reducedMotion) {
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * TWO_PI + Math.random() * 0.3;
        const v = 40 + Math.random() * 90;
        sparks.push({ x: star.x, y: star.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, born: now, life: 500 + Math.random() * 500, r: 2 + Math.random() * 4, color: star.color });
      }
    }
    if (lit.length === 1) onFirst();
    if (lit.length === COUNT) {
      placeSix();
      buildDust();
      go('gather', now + 750);
      onStage(true);
    }
  };

  const starAt = (x, y) => stars.find((s) => !s.litAt && Math.hypot(s.x - x, s.y - y) < HIT);

  const onSix = (x, y) => {
    const ux = (x - layout.cx) / layout.k;
    const uy = -(y - layout.cy) / layout.k;
    return Math.hypot(ux - BOWL.x, uy - BOWL.y) < BOWL.r + 0.16 || (Math.abs(ux) < 0.72 && Math.abs(uy) < 1.1);
  };

  const dive = (now) => {
    if (phase !== 'hold') return;
    entered = false;
    onReady(null);
    go('dive', now);
  };

  const scatter = (now) => {
    onReady(null);
    onStage(false);
    dust.forEach((d) => {
      const a = Math.random() * TWO_PI;
      d.vx = Math.cos(a) * (60 + Math.random() * 260);
      d.vy = Math.sin(a) * (60 + Math.random() * 260);
    });
    go('scatter', now);
  };

  // ── drawing ──
  const drawLines = (ctx, now, alpha) => {
    if (lit.length < 2 || alpha <= 0) return;
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgb(${ROSE})`;
    for (let i = 1; i < lit.length; i++) {
      const a = lit[i - 1];
      const b = lit[i];
      const p = easeOut(clamp01((now - b.litAt) / 600));
      ctx.globalAlpha = 0.42 * alpha;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x + (a.x - b.x) * p, b.y + (a.y - b.y) * p);
      ctx.stroke();
    }
  };

  const drawIdle = (ctx, now, mouse, alpha) => {
    drawLines(ctx, now, alpha);
    stars.forEach((s) => {
      const age = easeOut(clamp01((now - s.born) / 450));
      if (!age) return;
      const near = s.litAt ? 0 : clamp01(1 - Math.hypot(mouse.x - s.x, mouse.y - s.y) / 130);
      const breathe = 0.5 + 0.5 * Math.sin(now * 0.0021 + s.phase);
      // each one catches the light every few seconds
      const flash = Math.max(0, Math.sin(now * 0.00105 + s.phase)) ** 18;
      if (!s.litAt) {
        // always a four-point sparkle, so it never reads as one of the round drifting stars
        stamp(ctx, s.color, s.x, s.y, (30 + breathe * 7 + near * 14) * age, (0.85 + 0.15 * breathe) * age * alpha);
        glint(ctx, s.x, s.y, (12 + breathe * 2.5 + 7 * flash + near * 6) * age, 0.95 * age * alpha);
        // and a slow ring, like a ping
        const ping = ((now * 0.0004 + s.phase / TWO_PI) % 1);
        if (!reducedMotion) {
          ctx.globalAlpha = (1 - ping) ** 2 * 0.55 * age * alpha;
          ctx.strokeStyle = `rgb(${s.color})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(s.x, s.y, 13 + easeOut(ping) * 22, 0, TWO_PI);
          ctx.stroke();
        }
        return;
      }
      const t = (now - s.litAt) / 1000;
      const pop = Math.exp(-t * 3.2);
      stamp(ctx, s.color, s.x, s.y, 17 + breathe * 3 + pop * 34, (0.95) * alpha);
      glint(ctx, s.x, s.y, 10 + pop * 16 + breathe * 2, 0.95 * alpha);
      if (t < 0.9) {
        ctx.globalAlpha = (1 - t / 0.9) * 0.7 * alpha;
        ctx.strokeStyle = `rgb(${s.color})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 10 + easeOut(t / 0.9) * 46, 0, TWO_PI);
        ctx.stroke();
      }
      // the year it stands for floats up and fades
      if (t < 2.6) {
        const inA = clamp01(t / 0.25) * clamp01((2.6 - t) / 0.9);
        ctx.globalAlpha = inA * alpha;
        ctx.fillStyle = `rgb(${PALE})`;
        ctx.font = '500 14px Inter, sans-serif';
        ctx.textAlign = s.x < 60 ? 'left' : s.x > w - 60 ? 'right' : 'center';
        const lift = s.y < 70 ? 34 + easeOut(clamp01(t / 2)) * 12 : -(20 + easeOut(clamp01(t / 2)) * 12);
        ctx.fillText(String(FIRST_YEAR + s.order), s.x, s.y + lift);
      }
    });
  };

  const drawSparks = (ctx, now, dt) => {
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      const p = (now - s.born) / s.life;
      if (p >= 1) { sparks.splice(i, 1); continue; }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 1 - 2.4 * dt;
      s.vy *= 1 - 2.4 * dt;
      stamp(ctx, s.color, s.x, s.y, s.r * (1 - p * 0.5) * 1.6, 1 - p);
    }
  };

  const tmp = {};
  const drawSix = (ctx, now, dt, mouse) => {
    const el = now - since;
    const secs = now / 1000;
    const holdT = phase === 'gather' ? 0 : 1;
    const beat = reducedMotion || !holdT ? 0 : heartbeat(secs);
    const diveP = phase === 'dive' ? clamp01(el / DIVE_MS) : 0;
    const zoom = 1 + (Math.exp(diveP * diveP * 4.2) - 1) * 0.55;
    const scat = phase === 'scatter' ? clamp01(el / SCATTER_MS) : 0;
    const bx = layout.cx + BOWL.x * layout.k;
    const by = layout.cy - BOWL.y * layout.k;
    const shiftX = (w / 2 - bx) * easeInOut(diveP);
    const shiftY = (h / 2 - by) * easeInOut(diveP);
    const cx = layout.cx;
    const cy = layout.cy;

    // warm light inside the bowl
    const glowIn = phase === 'gather' ? clamp01((el / GATHER_MS - 0.6) / 0.4) : 1 - scat;
    const gr = BOWL.r * layout.k * (1.5 + beat * 0.12) * zoom;
    stamp(ctx, ROSE, bx + shiftX, by + shiftY, gr, glowIn * (0.16 + beat * 0.08 + diveP * 0.5));

    for (let i = 0; i < dust.length; i++) {
      const d = dust[i];
      let x;
      let y;
      let a = d.a * (0.72 + 0.28 * Math.sin(secs * 2.2 + d.phase));
      let r = d.r * (1 + beat * 0.28);
      if (phase === 'gather') {
        const p = reducedMotion ? 1 : easeInOut(clamp01((el / GATHER_MS - d.delay) / 0.46));
        point(d.t, d.lateral, tmp);
        const vx = tmp.sx - d.ox;
        const vy = tmp.sy - d.oy;
        const arc = Math.sin(p * Math.PI) * d.swirl;
        x = d.ox + vx * p - vy * arc;
        y = d.oy + vy * p + vx * arc;
        a *= clamp01(el / 300) * (reducedMotion ? clamp01(el / 600) : 1);
      } else if (phase === 'scatter') {
        x = d.px + d.vx * easeOut(scat);
        y = d.py + d.vy * easeOut(scat);
        a *= 1 - scat;
      } else {
        // flow along the stroke, breathing with the heartbeat, parting around the pointer
        if (!reducedMotion) d.t += d.speed * dt;
        if (d.t > 1) d.t -= 1;
        const ends = clamp01(d.t / 0.03) * clamp01((1 - d.t) / 0.03);
        a *= ends;
        point(d.t, d.lateral * (1 + 0.15 * Math.sin(secs + d.phase)), tmp);
        x = cx + (tmp.sx - cx) * (1 + beat * 0.018);
        y = cy + (tmp.sy - cy) * (1 + beat * 0.018);
        const mx = x - mouse.x;
        const my = y - mouse.y;
        const md = Math.hypot(mx, my);
        const push = phase === 'hold' && mouse.x >= 0 && md < 80 ? (1 - md / 80) * 26 : 0;
        d.dx += ((push ? (mx / (md || 1)) * push : 0) - d.dx) * Math.min(1, dt * 7);
        d.dy += ((push ? (my / (md || 1)) * push : 0) - d.dy) * Math.min(1, dt * 7);
        x += d.dx;
        y += d.dy;
        if (phase === 'dive') {
          x = bx + (x - bx) * zoom + shiftX;
          y = by + (y - by) * zoom + shiftY;
          r *= Math.min(4, 1 + (zoom - 1) * 0.2);
          // stretch into streaks as the dive speeds up
          if (diveP > 0.35 && !reducedMotion) {
            ctx.globalAlpha = Math.min(1, a * 0.8);
            ctx.strokeStyle = `rgb(${d.color})`;
            ctx.lineWidth = Math.min(3, r * 0.3);
            ctx.beginPath();
            ctx.moveTo(d.px, d.py);
            ctx.lineTo(x, y);
            ctx.stroke();
          }
        }
      }
      if (phase !== 'scatter') { d.px = x; d.py = y; }
      if (x > -60 && y > -60 && x < w + 60 && y < h + 60) stamp(ctx, d.color, x, y, r * 1.5, a);
    }

    // the six stars themselves, spaced along the stroke
    if (phase !== 'scatter') {
      lit.forEach((s, i) => {
        point(0.03 + (i / (COUNT - 1)) * 0.94, 0, tmp);
        const p = phase === 'gather' ? easeInOut(clamp01((el / GATHER_MS - i * 0.07) / 0.5)) : 1;
        let x = s.x + (tmp.sx - s.x) * p;
        let y = s.y + (tmp.sy - s.y) * p;
        if (diveP) {
          x = bx + (x - bx) * zoom + shiftX;
          y = by + (y - by) * zoom + shiftY;
        }
        stamp(ctx, s.color, x, y, 26 + beat * 10, 1 - diveP);
        glint(ctx, x, y, 13 + beat * 7, 1 - diveP);
      });
    }
  };

  // move any star that something now covers
  const uncover = () => {
    stars.forEach((s) => {
      if (free(s.x, s.y, 14)) return;
      Object.assign(s, findSpot(stars.filter((o) => o !== s)), { born: performance.now() });
      s.fx = s.x / w;
      s.fy = s.y / h;
    });
  };

  return {
    stage: 1,       // how visible the regular sky should be, 0..1

    resize(nw, nh, contentRects) {
      const first = !w;
      const moved = nw !== w || nh !== h;
      w = nw;
      h = nh;
      rects = contentRects;
      if (first) { makeStars(performance.now()); return; }
      if (!moved) return;
      stars.forEach((s) => {
        s.x = s.fx * w;
        s.y = s.fy * h;
      });
      uncover();
      if (phase !== 'idle') {
        placeSix();
        if (phase === 'hold') onReady({ x: layout.cx, y: layout.cy + layout.k * 1.12 });
      }
    },

    // the page scrolled or its text moved, or the black hole showed up
    setObstacles(contentRects, holeRect) {
      rects = contentRects;
      hole = holeRect;
      if (phase === 'idle') uncover();
    },

    // 0..1: drifting stars fade out close to a hidden one so they don't mix
    clearance(x, y) {
      if (phase !== 'idle') return 1;
      let k = 1;
      for (let i = 0; i < stars.length; i++) {
        const d = Math.hypot(stars[i].x - x, stars[i].y - y);
        if (d < 60) k = Math.min(k, clamp01((d - 30) / 30));
      }
      return k;
    },

    // true when the pointer is over something here worth clicking
    hits(x, y) {
      if (phase === 'idle') return !!starAt(x, y);
      return phase === 'hold' && onSix(x, y);
    },

    // returns true when the click was used
    click(x, y) {
      const now = performance.now();
      if (phase === 'idle') {
        const s = starAt(x, y);
        if (s) light(s, now);
        return !!s;
      }
      if (phase === 'hold') {
        if (onSix(x, y)) dive(now);
        else scatter(now);
      }
      return true;
    },

    enter() { dive(performance.now()); },
    dismiss() { if (phase === 'hold') scatter(performance.now()); },

    // back to six unlit stars (after returning from the anniversary page)
    reset() {
      dust = [];
      sparks = [];
      go('idle', performance.now());
      onReady(null);
      onStage(false);
      if (w) makeStars(performance.now());
    },

    draw(ctx, now, dt, mouse) {
      const staged = phase !== 'idle' && phase !== 'scatter' && now >= since;
      this.stage += ((staged ? 0.12 : 1) - this.stage) * Math.min(1, dt * 3.5);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (phase === 'idle' || now < since) {
        drawIdle(ctx, now, mouse, 1);
      } else {
        const fade = phase === 'gather' ? 1 - clamp01((now - since) / 500) : 0;
        drawLines(ctx, now, fade);
        drawSix(ctx, now, dt, mouse);
      }
      drawSparks(ctx, now, dt);
      ctx.restore();

      const el = now - since;
      if (phase === 'gather' && el >= GATHER_MS) {
        go('hold', now);
        onReady({ x: layout.cx, y: layout.cy + layout.k * 1.12 });
      } else if (phase === 'dive' && !entered && el >= DIVE_MS * DIVE_HANDOFF) {
        entered = true;
        onEnter();
      } else if (phase === 'scatter' && el >= SCATTER_MS) {
        dust = [];
        go('idle', now);
        makeStars(now);
      }
    },
  };
}

