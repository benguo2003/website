import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '@fontsource-variable/bodoni-moda/wght-italic.css';
import './six.css';
import { createScene, preloadFiles } from './scene';
import { FINALE, INTRO, PHOTOS, TOGETHER_SINCE, YEARS } from './story';

const FADE_MS = 700;
const CRUISE_SPEED = 1.05;        // trail units per second when playing
const VH_PER_UNIT = 0.4;          // scroll distance per trail unit, in screen heights
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const reducedMotion = !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

export function preload() {
  if (document.fonts) document.fonts.load("italic 400 80px 'Bodoni Moda Variable'").catch(() => {});
  return preloadFiles(PHOTOS);
}

function photoDate(p) {
  if (!p) return '';
  if (!p.date) return String(p.year);
  const [y, m] = p.date.split('-');
  return `${MONTHS[m - 1]} ${y}`;
}

function daysTogether() {
  if (!TOGETHER_SINCE) return null;
  const [y, m, d] = TOGETHER_SINCE.split('-').map(Number);
  const now = new Date();
  return Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(y, m - 1, d)) / 86400000);
}

const Icon = ({ d, size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d.map((p) => <path key={p} d={p} />)}
  </svg>
);

// plain version for browsers without WebGL2
function PhotoList() {
  return (
    <div className="six-plain">
      {YEARS.map((y) => (
        <section key={y.year}>
          <h2>{y.year}</h2>
          <p>{y.line}</p>
          <div>
            {PHOTOS.filter((p) => p.year === y.year).map((p) => (
              <img key={p.id} src={`${process.env.PUBLIC_URL}/six/${p.id}.webp`} alt={photoDate(p)} loading="lazy" style={{ aspectRatio: p.aspect }} />
            ))}
          </div>
        </section>
      ))}
      <h2>{FINALE.title}</h2>
      <p>{FINALE.signoff}</p>
    </div>
  );
}

function Anniversary({ open, hoverRef, onShown, onHidden, onClose }) {
  const rootRef = useRef(null);
  const scrollRef = useRef(null);
  const trackRef = useRef(null);
  const canvasHostRef = useRef(null);
  const introRef = useRef(null);
  const finaleRef = useRef(null);
  const dateRef = useRef(null);
  const titleRefs = useRef([]);
  const tickRefs = useRef([]);
  const sceneRef = useRef(null);
  const cruiseRef = useRef({ on: false, pos: 0 });
  const callbacksRef = useRef({});
  callbacksRef.current = { onShown, onHidden, onClose };

  const [plain, setPlain] = useState(false);
  const [shown, setShown] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [focus, setFocus] = useState(-1);
  const focusRef = useRef(-1);
  const days = useMemo(daysTogether, []);

  const showPhoto = useCallback((i) => {
    focusRef.current = i;
    setFocus(i);
    if (sceneRef.current) sceneRef.current.focus(i);
  }, []);

  const setCruise = useCallback((on) => {
    const el = scrollRef.current;
    cruiseRef.current = { on, pos: el ? el.scrollTop : 0 };
    setPlaying(on);
  }, []);

  const unitPx = () => window.innerHeight * VH_PER_UNIT;

  const goTo = useCallback((u, smooth = true) => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: u * unitPx(), behavior: smooth && !reducedMotion ? 'smooth' : 'auto' });
  }, []);

  // ── fade in / out ──
  useEffect(() => {
    if (open) {
      const raf = requestAnimationFrame(() => setShown(true));
      const t = setTimeout(() => callbacksRef.current.onShown(), FADE_MS + 60);
      return () => { cancelAnimationFrame(raf); clearTimeout(t); };
    }
    setShown(false);
    setCruise(false);
    const t = setTimeout(() => callbacksRef.current.onHidden(), FADE_MS + 60);
    return () => clearTimeout(t);
  }, [open, setCruise]);

  useEffect(() => {
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = 'hidden';
    if (scrollRef.current) scrollRef.current.focus({ preventScroll: true });
    return () => { html.style.overflow = before; hoverRef.current = false; };
  }, [hoverRef]);

  // ── scene ──
  useEffect(() => {
    if (plain) return undefined;
    // a fresh canvas each time: a disposed one can't get a new WebGL context
    const canvas = document.createElement('canvas');
    canvasHostRef.current.appendChild(canvas);

    let lastDate = null;
    let lastYear = -1;
    let finaleOn = false;
    let prev = performance.now();

    const onFrame = (f) => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - prev) / 1000);
      prev = now;

      const cruise = cruiseRef.current;
      const el = scrollRef.current;
      if (cruise.on && focusRef.current < 0) {
        // own the position: scrollTop rounds away small steps
        cruise.pos += dt * CRUISE_SPEED * unitPx();
        el.scrollTop = cruise.pos;
        if (cruise.pos >= el.scrollHeight - el.clientHeight) setCruise(false);
      }

      hoverRef.current = f.hover;
      el.style.cursor = f.hover ? 'pointer' : '';

      const intro = introRef.current;
      const io = clamp01((f.entry - 0.45) / 0.4) * clamp01(1 - (f.u - 0.35) / 0.9);
      intro.style.opacity = io;
      intro.style.visibility = io > 0 ? 'visible' : 'hidden';
      intro.style.transform = `translate3d(0, ${(-f.u * f.unit * 0.35).toFixed(1)}px, 0)`;

      f.titles.forEach((t, i) => {
        const node = titleRefs.current[i];
        const vis = clamp01((t.k - 0.45) / 0.35) * clamp01(f.u / 0.6) * (focusRef.current >= 0 ? 0.12 : 1);
        const off = t.x < -500 || t.x > window.innerWidth + 500 || t.y < -400 || t.y > window.innerHeight + 400;
        if (off || vis <= 0) { node.style.visibility = 'hidden'; return; }
        // sharpen as it reaches the middle of the screen
        const d = Math.hypot(t.x - window.innerWidth / 2, t.y - window.innerHeight / 2) / f.unit;
        node.style.visibility = 'visible';
        node.style.opacity = vis * clamp01(1.75 - d * 0.75);
        node.style.transform = `translate3d(${t.x.toFixed(1)}px, ${t.y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${t.k.toFixed(4)})`;
      });

      const date = f.q > 0.12 && focusRef.current < 0 ? '' : photoDate(f.photo);
      if (date !== lastDate) {
        lastDate = date;
        dateRef.current.textContent = date;
      }
      const year = f.photo || f.u > 1 ? f.year : -1;
      if (year !== lastYear) {
        lastYear = year;
        tickRefs.current.forEach((n, i) => {
          n.classList.toggle('past', i <= year);
          if (i === year) n.setAttribute('aria-current', 'true');
          else n.removeAttribute('aria-current');
        });
      }

      const on = f.q > 0.8;
      if (on !== finaleOn) {
        finaleOn = on;
        finaleRef.current.classList.toggle('visible', on);
        rootRef.current.classList.toggle('at-finale', on);
      }
    };

    const scene = createScene(canvas, { photos: PHOTOS, years: YEARS, reducedMotion, onFrame, onFail: () => setPlain(true) });
    if (!scene) {
      canvas.remove();
      setPlain(true);
      return undefined;
    }
    sceneRef.current = scene;

    const el = scrollRef.current;
    const setUnit = () => {
      const unit = unitPx();
      trackRef.current.style.height = `${scene.maxU * unit + el.clientHeight}px`;
      rootRef.current.style.setProperty('--unit', `${(window.innerHeight / Math.max(2.9, 1.8 / (window.innerWidth / window.innerHeight))).toFixed(2)}px`);
    };
    let at = 0;
    const onScroll = () => {
      at = el.scrollTop / unitPx();
      scene.setTarget(at);
    };
    const onResize = () => {
      const keep = at;
      scene.resize();
      setUnit();
      el.scrollTop = keep * unitPx();
      cruiseRef.current.pos = el.scrollTop;
    };
    setUnit();
    el.scrollTop = 0;
    scene.start();
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    return () => {
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      scene.dispose();
      canvas.remove();
      sceneRef.current = null;
    };
  }, [plain, hoverRef, setCruise]);

  // ── input ──
  const step = useCallback((by) => {
    const n = PHOTOS.length;
    const next = (focusRef.current + by + n) % n;
    showPhoto(next);
    // keep the trail in step so closing lands where you left off
    goTo(sceneRef.current.items[next].s, false);
  }, [goTo, showPhoto]);

  useEffect(() => {
    const onKey = (e) => {
      if (!open) return;
      const viewing = focusRef.current >= 0;
      if (e.key === 'Escape') {
        if (viewing) showPhoto(-1);
        else callbacksRef.current.onClose();
      } else if (viewing && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        e.preventDefault();
        step(e.key === 'ArrowRight' ? 1 : -1);
      } else if (e.key === 'Enter' && e.target === scrollRef.current && sceneRef.current) {
        showPhoto(viewing ? -1 : sceneRef.current.nearest());
      } else if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(e.key)) {
        if (cruiseRef.current.on && !(e.key === ' ' && e.target.closest('button'))) setCruise(false);
        if (viewing && e.key !== ' ') showPhoto(-1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setCruise, showPhoto, step]);

  const swipe = useRef(null);
  const onPointerDown = (e) => { swipe.current = { x: e.clientX, y: e.clientY }; };
  const onPointerMove = (e) => {
    if (sceneRef.current && e.pointerType === 'mouse') sceneRef.current.setPointer(e.clientX, e.clientY);
  };
  const onWheel = () => {
    if (cruiseRef.current.on) setCruise(false);
    if (focusRef.current >= 0) showPhoto(-1);
  };
  const onTouchMove = () => { if (cruiseRef.current.on) setCruise(false); };
  const onPointerUp = (e) => {
    const from = swipe.current;
    if (focusRef.current >= 0 && from && Math.abs(e.clientX - from.x) > 50) {
      swipe.current = null;
      step(e.clientX < from.x ? 1 : -1);
    }
  };
  const onClick = (e) => {
    const scene = sceneRef.current;
    const from = swipe.current;
    if (!scene || !from || Math.hypot(e.clientX - from.x, e.clientY - from.y) > 10) return;
    if (focusRef.current >= 0) { showPhoto(-1); return; }
    const i = scene.pick(e.clientX, e.clientY);
    if (i >= 0) showPhoto(i);
    else scene.heartAt(e.clientX, e.clientY);
  };

  const viewing = focus >= 0;

  return (
    <div
      ref={rootRef}
      className={`six${shown ? ' shown' : ''}${viewing ? ' viewing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={FINALE.title}
    >
      <div ref={canvasHostRef} className="six-canvas" aria-hidden="true" />

      {!plain && (
        <div className="six-world">
          {YEARS.map((y, i) => (
            <div key={y.year} className="six-year" ref={(n) => { titleRefs.current[i] = n; }}>
              <span className="six-year-lap">{y.label}</span>
              <span className="six-year-number">{y.year}</span>
              <span className="six-year-line">{y.line}</span>
            </div>
          ))}
        </div>
      )}

      {!plain && (
        <div ref={introRef} className="six-intro">
          <div>
            <p className="six-greeting">{INTRO.greeting}</p>
            <h1>{INTRO.names[0]} <i>&amp;</i> {INTRO.names[1]}</h1>
            <p className="six-intro-line">{INTRO.line}</p>
            <p className="six-hint"><span>Scroll to travel</span><Icon size={14} d={['M12 5v14', 'M6 13l6 6 6-6']} /></p>
          </div>
        </div>
      )}

      <div
        ref={scrollRef}
        className="six-scroll"
        tabIndex={-1}
        onWheel={onWheel}
        onTouchMove={onTouchMove}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => sceneRef.current && sceneRef.current.setPointer(-1, -1)}
        onClick={onClick}
      >
        {plain ? <PhotoList /> : <div ref={trackRef} />}
      </div>

      {!plain && (
        <div ref={finaleRef} className="six-finale">
          <div>
            <h2>{FINALE.title}</h2>
            <p>{FINALE.line}</p>
            {days !== null && <p className="six-days">{days.toLocaleString()} days and counting.</p>}
            <p className="six-signoff">{FINALE.signoff}</p>
            <button type="button" className="six-pill" onClick={() => goTo(0, false)}>
              <Icon d={['M3 12a9 9 0 1 0 3-6.7', 'M3 4v5h5']} /> Go around again
            </button>
          </div>
        </div>
      )}

      <button type="button" className="six-pill six-back" onClick={onClose}>
        <Icon d={['M19 12H5', 'M11 18l-6-6 6-6']} /> Home
      </button>

      {!plain && (
        <div className="six-bar">
          <span ref={dateRef} className="six-date" aria-live="polite" />
          <nav className="six-ticks" aria-label="Years">
            {YEARS.map((y, i) => (
              <button
                key={y.year}
                type="button"
                ref={(n) => { tickRefs.current[i] = n; }}
                aria-label={String(y.year)}
                onClick={() => { setCruise(false); showPhoto(-1); goTo(sceneRef.current.titles[i].s); }}
              >
                <span>{y.year}</span>
              </button>
            ))}
          </nav>
          <button type="button" className="six-play" aria-label={playing ? 'Pause' : 'Play'} onClick={() => setCruise(!playing)}>
            {playing ? <Icon d={['M9 5v14', 'M15 5v14']} /> : <Icon d={['M7 4.5v15l12-7.5z']} />}
          </button>
        </div>
      )}

      {viewing && (
        <div className="six-viewer">
          <button type="button" className="six-round prev" aria-label="Previous photo" onClick={() => step(-1)}><Icon size={20} d={['M15 5l-7 7 7 7']} /></button>
          <button type="button" className="six-round next" aria-label="Next photo" onClick={() => step(1)}><Icon size={20} d={['M9 5l7 7-7 7']} /></button>
          <button type="button" className="six-round close" aria-label="Close photo" onClick={() => showPhoto(-1)}><Icon size={20} d={['M6 6l12 12', 'M18 6L6 18']} /></button>
        </div>
      )}
    </div>
  );
}

export default Anniversary;
