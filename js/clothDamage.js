// ============================================================================
// 2D Fighter Clothing Destruction Compositor (240x200 offscreen canvas)
// Renders base sprite frame + 4-stage battle tears, scorch marks, bandages,
// cracked glasses glint, hem notches, and fluttering cloth strips.
// ============================================================================

import { CELL_W, CELL_H } from './roster.js';

export class FighterSpriteRenderer {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = CELL_W;
    this.canvas.height = CELL_H;
    this.ctx = this.canvas.getContext('2d');
    this._lastKey = '';
    this.dirty = true;
  }

  invalidate() {
    this._lastKey = '';
    this.dirty = true;
  }

  /**
   * Redraws the 240x200 fighter canvas only when frame, clothing damage, or flash state changes.
   * Returns true if redrawn, false if cache matched or sheet not ready.
   */
  updateFrame(sheetImg, sx, sy, clothTier, spec, hitFlash, invulnBlink, nowSec) {
    if (!sheetImg || !sheetImg.complete || sheetImg.naturalWidth <= 0) {
      return false;
    }

    const flutterTick = clothTier >= 3 ? Math.floor(nowSec * 12) : 0;
    const key = `${sheetImg.src}|${sx}|${sy}|${clothTier}|${hitFlash ? 1 : 0}|${invulnBlink ? 1 : 0}|${flutterTick}`;
    if (key === this._lastKey) {
      return false;
    }
    this._lastKey = key;

    const ctx = this.ctx;
    ctx.clearRect(0, 0, CELL_W, CELL_H);

    ctx.save();
    if (invulnBlink) {
      ctx.globalAlpha = 0.58;
    }
    ctx.drawImage(sheetImg, sx, sy, CELL_W, CELL_H, 0, 0, CELL_W, CELL_H);
    ctx.restore();

    if (clothTier >= 1) {
      this._applyClothDamage(ctx, clothTier, spec, nowSec);
    }

    if (hitFlash) {
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillRect(0, 0, CELL_W, CELL_H);
      ctx.restore();
    }

    this.dirty = true;
    return true;
  }

  _applyClothDamage(ctx, tier, spec, nowSec) {
    // 1. Tattered hem notches cut out cleanly around lower torso/jacket edges (Tier 2+)
    if (tier >= 2) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      const notches = [
        [78, 138, 86, 144, 76, 149],
        [162, 134, 152, 141, 164, 147],
        [86, 152, 95, 157, 84, 162],
        [154, 150, 144, 155, 156, 161]
      ];
      const count = tier >= 3 ? notches.length : 2;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const [x1, y1, x2, y2, x3, y3] = notches[i];
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x3, y3);
        ctx.closePath();
      }
      ctx.fill();
      ctx.restore();
    }

    // 2. All tears, scorch marks, bandages, and glasses cracks clipped strictly inside sprite silhouette
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';

    // Subtle soot & scuff patches on torso
    ctx.fillStyle = tier >= 3 ? 'rgba(15, 23, 42, 0.34)' : tier >= 2 ? 'rgba(15, 23, 42, 0.24)' : 'rgba(15, 23, 42, 0.16)';
    ctx.beginPath();
    ctx.ellipse(104, 128, 16, 11, -0.35, 0, Math.PI * 2);
    ctx.ellipse(136, 140, 14, 9, 0.4, 0, Math.PI * 2);
    ctx.fill();

    // Jagged dark rip seams + warm fray highlight
    const drawRip = (x1, y1, x2, y2, width = 3) => {
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Dark tear gap
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = width + 2;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(mx - 3, my + 2);
      ctx.lineTo(mx + 4, my - 2);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Inner torn skin/undershirt flash
      ctx.strokeStyle = tier >= 2 ? '#fed7aa' : '#e2e8f0';
      ctx.lineWidth = Math.max(1.2, width - 0.5);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(mx - 3, my + 2);
      ctx.lineTo(mx + 4, my - 2);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };

    // Tier 1 tears
    drawRip(92, 112, 116, 126, 2.2);
    drawRip(126, 134, 146, 146, 2.0);

    // Tier 2 deeper diagonal tears + battle bandage wrap + cracked glasses glint
    if (tier >= 2) {
      drawRip(90, 128, 126, 110, 3.0);
      drawRip(102, 142, 142, 126, 2.8);

      // Diagonal athletic bandage strip across chest
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.82)';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(92, 108);
      ctx.lineTo(146, 142);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(92, 105);
      ctx.lineTo(146, 139);
      ctx.stroke();

      // Cracked glasses glint for glasses characters
      if (spec && spec.hasGlasses) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(126, 65);
        ctx.lineTo(132, 71);
        ctx.lineTo(129, 76);
        ctx.moveTo(132, 71);
        ctx.lineTo(138, 70);
        ctx.stroke();
      }
    }

    // Tier 3 heavy cross-bandages, deep scorches, desperation rim glow
    if (tier >= 3) {
      drawRip(84, 118, 136, 146, 3.4);
      drawRip(112, 104, 144, 124, 2.8);

      // Second cross bandage
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(144, 110);
      ctx.lineTo(94, 142);
      ctx.stroke();

      // Desperation amber/crimson battle rim tint
      const pulse = 0.22 + Math.sin(nowSec * 12) * 0.08;
      ctx.fillStyle = `rgba(244, 63, 94, ${pulse.toFixed(2)})`;
      ctx.fillRect(68, 92, 104, 80);
    }

    ctx.restore();

    // 3. Tier 3 fluttering torn-cloth strips trailing behind the torso
    if (tier >= 3) {
      const clothColor = (spec && spec.clothColors && spec.clothColors[0]) || '#475569';
      const wave1 = Math.sin(nowSec * 14) * 5;
      const wave2 = Math.cos(nowSec * 11) * 4;
      ctx.save();
      ctx.fillStyle = clothColor;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(86, 128);
      ctx.quadraticCurveTo(64, 128 + wave1, 48, 136 - wave2);
      ctx.lineTo(54, 143 - wave2);
      ctx.quadraticCurveTo(68, 136 + wave1, 86, 135);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(88, 144);
      ctx.quadraticCurveTo(66, 147 - wave2, 52, 156 + wave1);
      ctx.lineTo(58, 161 + wave1);
      ctx.quadraticCurveTo(70, 152 - wave2, 88, 150);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
}
