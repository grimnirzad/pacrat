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

const SWIPE_THRESHOLD = 20;
const GLOW_DURATION   = 350; // ms fade-out

// Colours for each edge flash (matches game palette)
const GLOW_COLOURS = {
  [DIR.UP]:    '#FFD700',
  [DIR.DOWN]:  '#FFD700',
  [DIR.LEFT]:  '#FFD700',
  [DIR.RIGHT]: '#FFD700',
};

export class InputController {
  constructor({ buttons = null } = {}) {
    this.onDirection = () => {};
    this.onStart     = () => {};
    this.onGodMode   = () => {};
    this.onPause     = () => {};

    this.#createGlowOverlays();
    this.#bindKeyboard();
    this.#bindSwipe();
    this.#bindClickZones();
    if (buttons) this.#bindButtons(buttons);
  }

  // ── Glow overlays ────────────────────────────────────────────────────────
  // Four thin strips pinned to the viewport edges. Each flashes a golden
  // glow when the player fires that direction. Using fixed position + high
  // z-index guarantees they sit above the canvas regardless of stacking.

  #glows       = {};
  #glowTimers  = {};

  #createGlowOverlays() {
    const SIZE = '28px';
    const defs = {
      [DIR.UP]:    { top:'0',    left:'0', width:'100%', height:SIZE,
                     bg: (c) => `linear-gradient(to bottom, ${c}, transparent)` },
      [DIR.DOWN]:  { bottom:'0', left:'0', width:'100%', height:SIZE,
                     bg: (c) => `linear-gradient(to top,    ${c}, transparent)` },
      [DIR.LEFT]:  { top:'0',    left:'0', width:SIZE,   height:'100%',
                     bg: (c) => `linear-gradient(to right,  ${c}, transparent)` },
      [DIR.RIGHT]: { top:'0',   right:'0', width:SIZE,   height:'100%',
                     bg: (c) => `linear-gradient(to left,   ${c}, transparent)` },
    };

    for (const [dir, def] of Object.entries(defs)) {
      const el = document.createElement('div');
      const colour = GLOW_COLOURS[dir];
      Object.assign(el.style, {
        position:      'fixed',
        pointerEvents: 'none',
        zIndex:        '999999',   // above everything including canvas
        opacity:       '0',
        top:           def.top    ?? '',
        bottom:        def.bottom ?? '',
        left:          def.left   ?? '',
        right:         def.right  ?? '',
        width:         def.width,
        height:        def.height,
        background:    def.bg(colour),
        transition:    `opacity ${GLOW_DURATION}ms ease-out`,
      });
      document.body.appendChild(el);
      this.#glows[dir] = el;
    }
  }

  #flashGlow(dir) {
    const el = this.#glows[dir];
    if (!el) return;
    // Kill any running fade so the flash restarts cleanly
    clearTimeout(this.#glowTimers[dir]);
    el.style.transition = 'none';
    el.style.opacity    = '1';
    void el.offsetWidth;                          // force reflow
    el.style.transition = `opacity ${GLOW_DURATION}ms ease-out`;
    this.#glowTimers[dir] = setTimeout(() => el.style.opacity = '0', 80);
  }

  // ── Internal direction dispatcher ────────────────────────────────────────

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
      const t   = e.changedTouches[0];
      const dx  = t.clientX - startX;
      const dy  = t.clientY - startY;
      startX = startY = null;

      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      if (absDx < SWIPE_THRESHOLD && absDy < SWIPE_THRESHOLD) {
        this.onStart();   // tap = start/restart
        return;
      }

      const dir = absDx > absDy
        ? (dx > 0 ? DIR.RIGHT : DIR.LEFT)
        : (dy > 0 ? DIR.DOWN  : DIR.UP);

      this.onStart();
      this.#fire(dir);
    }, { passive: true });
  }

  // ── Click / tap zones ────────────────────────────────────────────────────
  // Screen divided into four triangles from centre — every pixel is valid.

  #bindClickZones() {
    document.addEventListener('click', (e) => {
      if (e.target.closest('button, a, input, select')) return;

      const dx = e.clientX - window.innerWidth  / 2;
      const dy = e.clientY - window.innerHeight / 2;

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
      el.addEventListener('click', () => { this.onStart(); this.#fire(dir); });
    };
    bind(up,    DIR.UP);
    bind(down,  DIR.DOWN);
    bind(left,  DIR.LEFT);
    bind(right, DIR.RIGHT);
  }
}
