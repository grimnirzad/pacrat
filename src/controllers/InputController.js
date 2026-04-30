// InputController.js
// The Controller in MVC. Owns every input source (keyboard, mobile D-pad,
// whatever comes next) and translates raw events into two high-level intents:
//
//   onDirection(dir) — player wants to move/turn
//   onStart()        — player pressed the start/restart key
//
// Game assigns these callbacks after construction. InputController doesn't
// hold a reference to Game, Pacman, or anything downstream — it just fires
// events. This is what lets us swap input sources (add gamepad support,
// disable keyboard for a demo mode) without touching model code.
import { DIR } from '../const/direction.js';

// Keys that map to directions. Arrow keys and WASD both supported — WASD
// because left-hand-only is comfortable for long sessions, arrows because
// that's what people reach for first.
const KEY_TO_DIR = {
  ArrowLeft:  DIR.LEFT,
  ArrowRight: DIR.RIGHT,
  ArrowUp:    DIR.UP,
  ArrowDown:  DIR.DOWN,
  a:          DIR.LEFT,
  d:          DIR.RIGHT,
  w:          DIR.UP,
  s:          DIR.DOWN,
};

// Minimum px distance a finger must travel to count as a swipe.
const SWIPE_THRESHOLD = 20;

// How long the edge glow stays visible (ms)
const GLOW_DURATION = 300;

export class InputController {
  constructor({ buttons = null } = {}) {
    this.onDirection = () => {};
    this.onStart = () => {};
    this.onGodMode = () => {};
    this.onPause = () => {};

    this.#createGlowOverlays();
    this.#bindKeyboard();
    this.#bindSwipe();
    this.#bindClickZones();
    if (buttons) this.#bindButtons(buttons);
  }

  // ── Glow overlays ────────────────────────────────────────────────────────
  // Four thin div strips pinned to each edge of the viewport. Normally
  // invisible; flash bright when the player inputs that direction.

  #glows = {};
  #glowTimers = {};

  #createGlowOverlays() {
    const edges = {
      [DIR.UP]:    { top: '0',    left: '0',  width: '100%', height: '18px' },
      [DIR.DOWN]:  { bottom: '0', left: '0',  width: '100%', height: '18px' },
      [DIR.LEFT]:  { top: '0',    left: '0',  width: '18px', height: '100%' },
      [DIR.RIGHT]: { top: '0',    right: '0', width: '18px', height: '100%' },
    };

    for (const [dir, pos] of Object.entries(edges)) {
      const el = document.createElement('div');
      Object.assign(el.style, {
        position:      'fixed',
        pointerEvents: 'none',
        zIndex:        '9998',
        opacity:       '0',
        transition:    `opacity ${GLOW_DURATION}ms ease-out`,
        background:    this.#glowGradient(dir),
        ...pos,
      });
      document.body.appendChild(el);
      this.#glows[dir] = el;
    }
  }

  #glowGradient(dir) {
    // Bright yellow-white core fading inward
    const c = 'rgba(255,230,80,0.85)';
    const t = 'transparent';
    switch (dir) {
      case DIR.UP:    return `linear-gradient(to bottom, ${c}, ${t})`;
      case DIR.DOWN:  return `linear-gradient(to top,    ${c}, ${t})`;
      case DIR.LEFT:  return `linear-gradient(to right,  ${c}, ${t})`;
      case DIR.RIGHT: return `linear-gradient(to left,   ${c}, ${t})`;
    }
  }

  #flashGlow(dir) {
    const el = this.#glows[dir];
    if (!el) return;
    clearTimeout(this.#glowTimers[dir]);
    el.style.transition = 'none';
    el.style.opacity = '1';
    void el.offsetWidth; // force reflow so transition fires cleanly
    el.style.transition = `opacity ${GLOW_DURATION}ms ease-out`;
    this.#glowTimers[dir] = setTimeout(() => {
      el.style.opacity = '0';
    }, 60); // brief flash then fade out
  }

  // ── Direction helper ─────────────────────────────────────────────────────

  #fire(dir) {
    this.#flashGlow(dir);
    this.onDirection(dir);
  }

  // ── Keyboard ─────────────────────────────────────────────────────────────

  #bindKeyboard() {
    document.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        this.onStart();
        return;
      }
      if (e.key === 'g' || e.key === 'G') { this.onGodMode(); return; }
      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        e.preventDefault();
        this.onPause();
        return;
      }
      const dir = KEY_TO_DIR[e.key];
      if (dir) { e.preventDefault(); this.#fire(dir); }
    });
  }

  // ── Swipe ────────────────────────────────────────────────────────────────

  #bindSwipe() {
    let startX = null;
    let startY = null;

    document.addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      startX = t.clientX;
      startY = t.clientY;
    }, { passive: true });

    document.addEventListener('touchend', (e) => {
      if (startX === null) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;
      startX = null;
      startY = null;

      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      if (absDx < SWIPE_THRESHOLD && absDy < SWIPE_THRESHOLD) {
        // Tap — treat as start
        this.onStart();
        return;
      }

      const dir = absDx > absDy
        ? (dx > 0 ? DIR.RIGHT : DIR.LEFT)
        : (dy > 0 ? DIR.DOWN  : DIR.UP);

      this.onStart();
      this.#fire(dir);
    }, { passive: true });
  }

  // ── Click / touch zones ───────────────────────────────────────────────────
  // Divide the screen into four triangular quadrants from the centre.
  // Whichever triangle the click falls in determines the direction.
  // Every pixel of the screen is a valid input — no dead zones.

  #bindClickZones() {
    document.addEventListener('click', (e) => {
      // Ignore clicks on buttons / interactive elements so menus still work
      if (e.target.closest('button, a, input, select')) return;

      const cx = window.innerWidth  / 2;
      const cy = window.innerHeight / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;

      const dir = Math.abs(dx) > Math.abs(dy)
        ? (dx > 0 ? DIR.RIGHT : DIR.LEFT)
        : (dy > 0 ? DIR.DOWN  : DIR.UP);

      this.onStart();
      this.#fire(dir);
    });
  }

  // ── D-pad buttons (kept for flexibility) ─────────────────────────────────

  #bindButtons({ up, down, left, right }) {
    const bind = (el, dir) => {
      if (!el) return;
      el.addEventListener('click', () => {
        this.onStart();
        this.#fire(dir);
      });
    };
    bind(up,    DIR.UP);
    bind(down,  DIR.DOWN);
    bind(left,  DIR.LEFT);
    bind(right, DIR.RIGHT);
  }
}
