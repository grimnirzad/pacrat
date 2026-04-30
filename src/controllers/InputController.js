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
// Too low → accidental swipes on tap; too high → sluggish feel.
const SWIPE_THRESHOLD = 20;

export class InputController {
  /**
   * @param buttons — map of direction → DOM element for the mobile D-pad.
   *                  Shape: { up, down, left, right }. Pass null to skip
   *                  mobile bindings (e.g. in a headless test).
   */
  constructor({ buttons = null } = {}) {
    // Callbacks are public fields — Game overwrites them after construction.
    // Default to no-ops so InputController is safe to use before wiring.
    this.onDirection = () => {};
    this.onStart = () => {};
    this.onGodMode = () => {};
    this.onPause = () => {};

    this.#bindKeyboard();
    this.#bindSwipe();
    if (buttons) this.#bindButtons(buttons);
  }

  #bindKeyboard() {
    document.addEventListener('keydown', (e) => {
      // Space is the universal start/restart key. Checking both code and key
      // because some browsers/layouts report one but not the other.
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();   // stop the page from scrolling on space
        this.onStart();
        return;
      }
      if (e.key === 'g' || e.key === 'G') {
        this.onGodMode();
        return;
      }
      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        e.preventDefault();
        this.onPause();
        return;
      }
      const dir = KEY_TO_DIR[e.key];
      if (dir) {
        e.preventDefault();   // arrow keys also scroll the page by default
        this.onDirection(dir);
      }
    });
  }

  #bindSwipe() {
    // Track where the finger landed on touchstart, then on touchend work out
    // which direction the finger moved. Only the dominant axis counts — if
    // the user swipes mostly right with a slight downward drift, it's RIGHT.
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

      // Ignore taps or very short drags — treat as a start/restart tap instead
      if (absDx < SWIPE_THRESHOLD && absDy < SWIPE_THRESHOLD) {
        this.onStart();
        return;
      }

      // Pick the dominant axis, then the sign within that axis
      let dir;
      if (absDx > absDy) {
        dir = dx > 0 ? DIR.RIGHT : DIR.LEFT;
      } else {
        dir = dy > 0 ? DIR.DOWN : DIR.UP;
      }

      this.onStart();       // harmless if game isn't waiting to start
      this.onDirection(dir);
    }, { passive: true });
  }

  #bindButtons({ up, down, left, right }) {
    // Mobile D-pad. Each button fires a direction intent. We also treat a
    // button press as "start" when the game is waiting — Game decides which
    // based on current state. Doing it here would mean InputController needs
    // to know the state, which breaks the separation.
    //
    // Using 'click' not 'touchstart': click works for both mouse and touch,
    // and the 300ms tap delay that used to plague touch UIs is gone on
    // modern browsers with a proper viewport meta tag.
    const bind = (el, dir) => {
      if (!el) return;
      el.addEventListener('click', () => {
        this.onStart();       // harmless if state isn't 'ready'/'over'/'win'
        this.onDirection(dir);
      });
    };
    bind(up,    DIR.UP);
    bind(down,  DIR.DOWN);
    bind(left,  DIR.LEFT);
    bind(right, DIR.RIGHT);
  }
}
