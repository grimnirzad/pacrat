// Renderer.js
// Canvas rendering. One public method (draw) that takes a snapshot of
// the model layer and paints the frame. Owns ctx, owns its own frame
// counter for time-based visuals (dot pulsing, frightened blink cadence),
// reads everything else directly off the model objects.

import { TILE } from '../models/Maze.js';
import { FRIGHT_WARN_FRAMES } from '../controllers/ModeScheduler.js';

const CELL = 20;
const WALL_COLOR   = '#1a1aff';
const WALL_GLOW    = '#2233ff';
const DOT_COLOR    = '#FFD4A0';
const PACMAN_COLOR = '#FFD700';

export class Renderer {
  constructor(canvas) {
    this.#canvas = canvas;
    this.#ctx = canvas.getContext('2d');
  }

  #canvas; #ctx;
  #frame = 0;

  draw(scene) {
    this.#frame++;
    this.#clear();
    this.#drawMaze(scene.maze);
    this.#drawPacman(scene.pacman);
    for (const g of scene.ghosts) {
      this.#drawGhost(g, scene.modeScheduler, scene.pacman);
    }
  }

  // ================================================================
  //  MAZE
  // ================================================================

  #clear() {
    this.#ctx.fillStyle = '#000';
    this.#ctx.fillRect(0, 0, this.#canvas.width, this.#canvas.height);
  }

  #drawMaze(maze) {
    const ctx = this.#ctx;
    for (let r = 0; r < maze.rows; r++) {
      for (let c = 0; c < maze.cols; c++) {
        const x = c * CELL, y = r * CELL;
        const t = maze.tileAt(c, r);
        if (t === TILE.WALL) {
          ctx.fillStyle = WALL_COLOR;
          ctx.fillRect(x, y, CELL, CELL);
          ctx.fillStyle = WALL_GLOW;
          ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
          ctx.fillStyle = WALL_COLOR;
          ctx.fillRect(x + 3, y + 3, CELL - 6, CELL - 6);
        } else if (t === TILE.DOT) {
          ctx.fillStyle = DOT_COLOR;
          ctx.beginPath();
          ctx.arc(x + CELL / 2, y + CELL / 2, 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (t === TILE.PELLET) {
          const pulse = 5 + Math.sin(this.#frame * 0.2) * 1;
          ctx.fillStyle = DOT_COLOR;
          ctx.shadowColor = DOT_COLOR;
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.arc(x + CELL / 2, y + CELL / 2, pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }
    }
  }

  // ================================================================
  //  PACMAN
  // ================================================================

  #drawPacman(pacman) {
    const ctx = this.#ctx;
    const px = pacman.x * CELL + CELL / 2;
    const py = pacman.y * CELL + CELL / 2;
    const r = CELL / 2 - 1;

    if (pacman.dead) {
      const pct = Math.min(pacman.deathTimer / 60, 1);
      const sweep = Math.PI * (1 + pct);
      ctx.fillStyle = PACMAN_COLOR;
      ctx.shadowColor = PACMAN_COLOR;
      ctx.shadowBlur = 15;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, r, 0, sweep);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      return;
    }

    let angle = 0;
    const [dx, dy] = pacman.dir;
    if (dx === 1)       angle = 0;
    else if (dx === -1) angle = Math.PI;
    else if (dy === -1) angle = -Math.PI / 2;
    else if (dy === 1)  angle = Math.PI / 2;

    const mouth = pacman.mouthPhase * Math.PI;
    ctx.fillStyle = PACMAN_COLOR;
    ctx.shadowColor = PACMAN_COLOR;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.arc(px, py, r, angle + mouth, angle + Math.PI * 2 - mouth);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // ================================================================
  //  GHOSTS
  // ================================================================

  #drawGhost(ghost, modeScheduler, pacman) {
    const ctx = this.#ctx;
    const gx = ghost.x * CELL + CELL / 2;
    const gy = ghost.y * CELL + CELL / 2;
    const r  = CELL / 2 - 1;

    const visualState = this.#resolveGhostVisualState(ghost, modeScheduler);

    if (visualState === 'eaten') {
      this.#drawGhostEyesOnly(gx, gy, pacman, ghost);
      return;
    }

    const bodyColor = this.#resolveGhostBodyColor(ghost, visualState);
    ctx.fillStyle   = bodyColor;
    ctx.shadowColor = bodyColor;
    ctx.shadowBlur  = visualState === 'normal' ? 12 : 5;
    this.#drawGhostBody(gx, gy, r);
    ctx.shadowBlur  = 0;

    if (visualState === 'normal') {
      this.#drawCharacter(ghost.name, gx, gy, ghost.color, pacman, ghost);
    } else {
      this.#drawFrightenedFace(gx, gy);
    }
  }

  #resolveGhostVisualState(ghost, modeScheduler) {
    if (ghost.lifeState === 'eaten') return 'eaten';
    if (!ghost.frightened) return 'normal';
    if (modeScheduler.frightTimer < FRIGHT_WARN_FRAMES) return 'frightened-ending';
    return 'frightened';
  }

  #resolveGhostBodyColor(ghost, visualState) {
    if (visualState === 'frightened') return '#0000CC';
    if (visualState === 'frightened-ending') {
      return Math.floor(this.#frame / 12) % 2 === 0 ? '#fff' : '#0000CC';
    }
    return ghost.color;
  }

  #drawGhostBody(gx, gy, r) {
    const ctx = this.#ctx;
    ctx.beginPath();
    ctx.arc(gx, gy - 2, r, Math.PI, 0);
    const bottom = gy - 2 + r;
    const waves  = 3;
    for (let i = 0; i <= waves; i++) {
      const wx = (gx - r) + (i * (r * 2 / waves));
      const wy = i % 2 === 0 ? bottom : bottom - 5;
      ctx.lineTo(wx, wy);
    }
    ctx.lineTo(gx - r, gy - 2);
    ctx.closePath();
    ctx.fill();
  }

  // ================================================================
  //  CHARACTER-SPECIFIC FACES
  // ================================================================

  #drawCharacter(name, gx, gy, color, pacman, ghost) {
    switch (name) {
      case 'blinky': this.#drawWarrior(gx, gy, color, pacman, ghost); break;
      case 'pinky':  this.#drawThief(gx, gy, color, pacman, ghost);   break;
      case 'inky':   this.#drawMage(gx, gy, color, pacman, ghost);    break;
      case 'clyde':  this.#drawHealer(gx, gy, color, pacman, ghost);  break;
      default:       this.#drawGhostEyes(gx, gy, pacman, ghost);      break;
    }
  }

  // ---- Warrior (Blinky/red) — horned helmet, angry brow ----
  #drawWarrior(gx, gy, color, pacman, ghost) {
    const ctx = this.#ctx;
    const dark = '#880000';

    // Helmet band
    ctx.fillStyle = dark;
    ctx.fillRect(gx - 8, gy - 12, 16, 5);

    // Horns
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.moveTo(gx - 8, gy - 12); ctx.lineTo(gx - 12, gy - 20); ctx.lineTo(gx - 4, gy - 12); ctx.fill();
    ctx.beginPath(); ctx.moveTo(gx + 8, gy - 12); ctx.lineTo(gx + 12, gy - 20); ctx.lineTo(gx + 4,  gy - 12); ctx.fill();

    // Eyes
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(gx - 4, gy - 5, 3, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(gx + 4, gy - 5, 3, 4, 0, 0, Math.PI * 2); ctx.fill();
    this.#drawPupils(gx, gy - 5, pacman, ghost);

    // Angry brow
    ctx.strokeStyle = dark;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(gx - 8, gy - 10); ctx.lineTo(gx - 1, gy - 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(gx + 8, gy - 10); ctx.lineTo(gx + 1, gy - 8); ctx.stroke();
  }

  // ---- Thief (Pinky/pink) — dark hood, eye mask ----
  #drawThief(gx, gy, color, pacman, ghost) {
    const ctx = this.#ctx;

    // Hood
    ctx.fillStyle = '#883399';
    ctx.beginPath();
    ctx.moveTo(gx - 9, gy - 12);
    ctx.quadraticCurveTo(gx, gy - 24, gx + 9, gy - 12);
    ctx.fill();

    // Mask
    ctx.fillStyle = '#1a0020';
    ctx.fillRect(gx - 9, gy - 9, 18, 6);

    // Eyes peering above mask
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(gx - 4, gy - 10, 3, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(gx + 4, gy - 10, 3, 3, 0, 0, Math.PI * 2); ctx.fill();
    this.#drawPupils(gx, gy - 10, pacman, ghost, 1.2);

    // Smirk
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(gx - 3, gy - 1); ctx.quadraticCurveTo(gx + 1, gy + 3, gx + 5, gy); ctx.stroke();
  }

  // ---- Mage (Inky/cyan) — pointy hat, star ----
  #drawMage(gx, gy, color, pacman, ghost) {
    const ctx = this.#ctx;

    // Hat brim
    ctx.fillStyle = '#006688';
    ctx.fillRect(gx - 10, gy - 14, 20, 4);

    // Hat cone
    ctx.fillStyle = '#006688';
    ctx.beginPath(); ctx.moveTo(gx, gy - 26); ctx.lineTo(gx - 9, gy - 14); ctx.lineTo(gx + 9, gy - 14); ctx.fill();

    // Star on hat
    ctx.fillStyle = '#ffee00';
    this.#drawStar(gx, gy - 21, 3);

    // Eyes — wide and curious
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(gx - 4, gy - 6, 4, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(gx + 4, gy - 6, 4, 4, 0, 0, Math.PI * 2); ctx.fill();
    this.#drawPupils(gx, gy - 6, pacman, ghost);

    // Raised eyebrow
    ctx.strokeStyle = '#006688';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(gx - 8, gy - 11); ctx.quadraticCurveTo(gx - 4, gy - 14, gx, gy - 11); ctx.stroke();
  }

  // ---- Healer (Clyde/orange) — halo, cross, gentle eyes ----
  #drawHealer(gx, gy, color, pacman, ghost) {
    const ctx = this.#ctx;

    // Halo
    ctx.strokeStyle = '#ffee00';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(gx, gy - 18, 9, 3, 0, 0, Math.PI * 2); ctx.stroke();

    // Cross on body
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(gx - 2, gy - 4, 4, 10);
    ctx.fillRect(gx - 5, gy - 1, 10, 3);

    // Rosy cheeks
    ctx.fillStyle = 'rgba(255,150,100,0.45)';
    ctx.beginPath(); ctx.ellipse(gx - 8, gy - 3, 3, 2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(gx + 8, gy - 3, 3, 2, 0, 0, Math.PI * 2); ctx.fill();

    // Gentle eyes
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(gx - 4, gy - 7, 3, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(gx + 4, gy - 7, 3, 4, 0, 0, Math.PI * 2); ctx.fill();
    this.#drawPupils(gx, gy - 7, pacman, ghost);

    // Smile
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(gx - 4, gy - 3); ctx.quadraticCurveTo(gx, gy, gx + 4, gy - 3); ctx.stroke();
  }

  // ================================================================
  //  SHARED HELPERS
  // ================================================================

  #drawPupils(gx, eyeY, pacman, ghost, r = 1.5) {
    const ctx  = this.#ctx;
    const dx   = pacman.x - ghost.x;
    const dy   = pacman.y - ghost.y;
    const len  = Math.sqrt(dx * dx + dy * dy) || 1;
    const ex   = dx / len, ey = dy / len;
    ctx.fillStyle = '#00f';
    ctx.beginPath(); ctx.arc(gx - 4 + ex * 1.5, eyeY + ey * 1.5, r, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(gx + 4 + ex * 1.5, eyeY + ey * 1.5, r, 0, Math.PI * 2); ctx.fill();
  }

  #drawStar(cx, cy, r) {
    const ctx = this.#ctx;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const outerAngle = (i * 4 * Math.PI) / 5 - Math.PI / 2;
      const innerAngle = outerAngle + (2 * Math.PI) / 10;
      const ox = cx + r * Math.cos(outerAngle);
      const oy = cy + r * Math.sin(outerAngle);
      const ix = cx + (r * 0.4) * Math.cos(innerAngle);
      const iy = cy + (r * 0.4) * Math.sin(innerAngle);
      i === 0 ? ctx.moveTo(ox, oy) : ctx.lineTo(ox, oy);
      ctx.lineTo(ix, iy);
    }
    ctx.closePath();
    ctx.fill();
  }

  #drawGhostEyes(gx, gy, pacman, ghost) {
    const ctx = this.#ctx;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(gx - 4, gy - 4, 3, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(gx + 4, gy - 4, 3, 4, 0, 0, Math.PI * 2); ctx.fill();
    this.#drawPupils(gx, gy - 4, pacman, ghost);
  }

  #drawFrightenedFace(gx, gy) {
    const ctx = this.#ctx;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(gx - 3, gy - 3, 2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(gx + 3, gy - 3, 2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const mx = (gx - 5) + (i * 2.5);
      const my = i % 2 === 0 ? gy + 1 : gy + 3;
      i === 0 ? ctx.moveTo(mx, my) : ctx.lineTo(mx, my);
    }
    ctx.stroke();
  }

  #drawGhostEyesOnly(gx, gy, pacman, ghost) {
    const ctx = this.#ctx;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(gx - 4, gy - 2, 3, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(gx + 4, gy - 2, 3, 4, 0, 0, Math.PI * 2); ctx.fill();
    this.#drawPupils(gx, gy - 2, pacman, ghost);
  }
}
