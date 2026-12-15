// ============================================================================
// Political Brawl v3.0.0 — Main Game Loop, 2D/3D Integration,
// Interactive Scene Props, All 4 Destruction Systems & Anti-Infinite Combat
// ============================================================================

import {
  APP_VERSION, BUILD_DATE,
  W, H, GROUND_Y, GRAVITY, CELL_W, CELL_H,
  MAX_LIGHT_CHAIN, MAX_COMBO_HITS, ACTIVE_ESCAPE_COST,
  STAGES, ROSTER_ORDER, ROSTER, DIFF_CONFIG, CLOTH_TIER_LABELS, PROP_DEFS
} from './roster.js';
import { SFX } from './sfx.js';
import { FighterSpriteRenderer } from './clothDamage.js';
import { createScene3D } from './scene3d.js';

(() => {
  'use strict';

  // =========================================================================
  // 1. DOM REFERENCES & 3D SCENE INITIALIZATION
  // =========================================================================
  const glCanvas = document.getElementById('gl-canvas');
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  const imgTitle = document.getElementById('asset-title-bg');
  const imgStage = document.getElementById('asset-stage-bg');

  let scene3d = null;
  try {
    scene3d = createScene3D(glCanvas);
  } catch (err) {
    console.warn('WebGL 3D initialization unavailable, falling back to 2D canvas:', err);
    scene3d = null;
  }

  const ui = {
    screenTitle: document.getElementById('screen-title'),
    screenPause: document.getElementById('screen-pause'),
    screenResult: document.getElementById('screen-result'),
    modalHelp: document.getElementById('modal-help'),
    btnPause: document.getElementById('btn-pause'),
    btnHome: document.getElementById('btn-home'),
    btnMute: document.getElementById('btn-mute'),
    recordBadge: document.getElementById('record-badge'),
    charGrid: document.getElementById('char-grid'),
    charStatsBadge: document.getElementById('char-stats-badge'),
    charDesc: document.getElementById('char-desc'),
    cpuSelect: document.getElementById('cpu-select'),
    stageDesc: document.getElementById('stage-desc'),
    diffDesc: document.getElementById('diff-desc'),
    helpRosterList: document.getElementById('help-roster-list'),
    resultBadge: document.getElementById('result-badge'),
    resultTitle: document.getElementById('result-title'),
    resultSub: document.getElementById('result-sub'),
    statCombo: document.getElementById('stat-combo'),
    statDmg: document.getElementById('stat-dmg'),
    statSpecial: document.getElementById('stat-special')
  };

  let selectedChar = 'veg';
  let selectedCpu = 'random';
  let activeCpuId = 'aura';
  let selectedStage = 'liuhe3d';
  let selectedDiff = 'normal';
  let roundsToWin = 2;
  let record = { wins: 0, losses: 0 };
  let nextPropId = 1;
  let nextProjId = 1;

  try {
    const saved = localStorage.getItem('political_brawl_record');
    if (saved) record = JSON.parse(saved);
  } catch (_) {}

  function saveRecord() {
    try { localStorage.setItem('political_brawl_record', JSON.stringify(record)); } catch (_) {}
    ui.recordBadge.textContent = `戰績：${record.wins} 勝 ${record.losses} 敗`;
  }

  function isUsing3D() {
    return selectedStage === 'liuhe3d' && !!scene3d;
  }

  // Input state
  const keys = {
    left: false, right: false, up: false, down: false,
    light: false, heavy: false, special: false, super: false, dash: false, useProp: false
  };
  const keyPressed = {
    up: false, down: false, light: false, heavy: false, special: false, super: false, dash: false, useProp: false
  };

  // Ambient floating ballots (for 2D classic stage)
  const ballots = Array.from({ length: 8 }, (_, i) => ({
    x: (i * 170 + 80) % W,
    y: Math.random() * 480 + 40,
    vx: (Math.random() - 0.5) * 28,
    vy: 14 + Math.random() * 18,
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 1.6,
    scale: 0.7 + Math.random() * 0.45
  }));

  // Game Runtime State
  const game = {
    mode: 'title', // 'title' | 'intro' | 'fighting' | 'round_end' | 'match_over'
    paused: false,
    round: 1,
    timer: 99,
    phaseTimer: 0,
    propSpawnTimer: 10,
    bannerText: '',
    bannerSub: '',
    cutIn: null,
    hitstop: 0,
    shake: 0,
    p1: null,
    cpu: null,
    props: [],
    projectiles: [],
    particles: [],
    shockwaves: [],
    popups: [],
    stats: { maxCombo: 0, dmgDealt: 0, specialsUsed: 0 },
    aiTimer: 0,
    aiIntent: 'idle',
    rafId: null,
    lastTs: 0,
    lastDt: 0.016
  };

  // =========================================================================
  // 2. FIGHTER FACTORY & DESTRUCTION HELPERS
  // =========================================================================
  function createFighter(specId, isPlayer, x) {
    const spec = ROSTER[specId] || ROSTER.veg;
    const sheet = document.getElementById(spec.sheetId);
    return {
      spec,
      isPlayer,
      sheet,
      spriteRenderer: new FighterSpriteRenderer(),
      x,
      y: GROUND_Y,
      vx: 0,
      vy: 0,
      facing: isPlayer ? 1 : -1,
      hp: spec.hp,
      maxHp: spec.hp,
      displayHp: spec.hp,
      sp: 35,
      maxSp: 100,
      clothHp: 100,
      clothTier: 0, // 0: intact, 1: light tear, 2: heavy tear, 3: tattered +12% ATK
      atkBuffTimer: 0,
      heldProp: null, // { kind, uses, hp, maxHp }
      wins: 0,
      state: 'idle',
      stateTime: 0,
      stateDur: 0,
      hitDealt: false,
      animFrame: 0,
      invuln: 0,
      dashCd: 0,
      lightCd: 0,
      lightSpamCount: 0,
      lightSpamTimer: 0,
      hitCombo: 0,
      hitComboResetTimer: 0,
      lightHitCount: 0,
      cpuEscapeChecked: false,
      comboCount: 0,
      comboTimer: 0,
      afterimages: []
    };
  }

  function resolveCpuId() {
    if (selectedCpu !== 'random' && ROSTER[selectedCpu]) {
      return selectedCpu;
    }
    const pool = ROSTER_ORDER.filter(id => id !== selectedChar);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function spawnProp(kind, x, y = GROUND_Y) {
    const def = PROP_DEFS[kind];
    if (!def) return null;
    const pr = {
      id: nextPropId++,
      kind,
      x: Math.max(120, Math.min(W - 120, x)),
      y,
      vx: 0,
      vy: 0,
      hp: def.hp,
      maxHp: def.hp,
      uses: def.uses || 1,
      state: 'ground',
      owner: null,
      rot: 0,
      hitOnce: false
    };
    game.props.push(pr);
    return pr;
  }

  function resetRound() {
    const p1Wins = game.p1 ? game.p1.wins : 0;
    const cpuWins = game.cpu ? game.cpu.wins : 0;

    game.p1 = createFighter(selectedChar, true, 330);
    game.cpu = createFighter(activeCpuId, false, 950);
    game.p1.wins = p1Wins;
    game.cpu.wins = cpuWins;

    game.props = [];
    game.projectiles = [];
    game.particles = [];
    game.shockwaves = [];
    game.popups = [];
    game.timer = 99;
    game.propSpawnTimer = 10.5;
    game.hitstop = 0;
    game.shake = 0;
    game.cutIn = null;
    game.mode = 'intro';
    game.phaseTimer = 1.6;
    game.bannerText = `ROUND ${game.round}`;
    game.bannerSub = `${game.p1.spec.name} VS ${game.cpu.spec.name}`;

    if (scene3d) scene3d.resetDestruction();

    // Starter props in the street
    spawnProp('stool', 235);
    spawnProp('papaya', 495);
    spawnProp('gas', 775);
    spawnProp('signshield', 1035);

    SFX.bell();
  }

  function startMatch() {
    SFX.click();
    game.round = 1;
    game.p1 = null;
    game.cpu = null;
    game.paused = false;
    activeCpuId = resolveCpuId();
    game.stats = { maxCombo: 0, dmgDealt: 0, specialsUsed: 0 };

    ui.screenTitle.classList.add('hidden');
    ui.screenPause.classList.add('hidden');
    ui.screenResult.classList.add('hidden');
    ui.btnPause.classList.remove('hidden');
    ui.btnHome.classList.remove('hidden');
    if (glCanvas) glCanvas.style.display = isUsing3D() ? 'block' : 'none';
    resetRound();
  }

  function returnToTitle() {
    SFX.click();
    game.mode = 'title';
    game.paused = false;
    if (glCanvas) glCanvas.style.display = 'none';
    ui.screenTitle.classList.remove('hidden');
    ui.screenPause.classList.add('hidden');
    ui.screenResult.classList.add('hidden');
    ui.btnPause.classList.add('hidden');
    ui.btnHome.classList.add('hidden');
  }

  function addPopup(x, y, text, color = '#fde047', size = 28) {
    game.popups.push({ x, y, text, color, size, life: 0.9, maxLife: 0.9, vy: -75 });
  }

  function spawnShockwave(x, y, color = '#22d3ee', maxRadius = 155) {
    game.shockwaves.push({ x, y, color, radius: 22, maxRadius, life: 0.34, maxLife: 0.34 });
    if (isUsing3D()) {
      scene3d.spawnShockRing3D(x, y, parseInt(color.replace('#', ''), 16) || 0x22d3ee, maxRadius / 55);
    }
  }

  function spawnParticles(x, y, color, count = 12, speed = 260, shape = 'circle') {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.85) * speed;
      game.particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        size: 4 + Math.random() * 7,
        color,
        shape,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7
      });
    }
  }

  function damageTerrainAt(x, amount) {
    if (!isUsing3D()) return;
    const res = scene3d.damageTerrain(x, amount);
    if (res && res.changed) {
      SFX.terrainCrack();
      addPopup(res.gameX, GROUND_Y - 70, res.label, res.state === 'collapsed' ? '#f97316' : '#fbbf24', 24);
    }
  }

  function damageStallsAt(x, radius, amount) {
    if (!isUsing3D()) return;
    const events = scene3d.damageStallsNear(x, radius, amount);
    for (const ev of events) {
      if (ev.collapsed) {
        SFX.woodSmash();
        addPopup(ev.gameX, GROUND_Y - 210, `${ev.name} 攤位全毀！`, '#fb923c', 24);
        if (ev.dropProp && game.props.length < 6) {
          const dropped = spawnProp(ev.dropProp, ev.gameX, GROUND_Y - 120);
          if (dropped) dropped.vy = -220;
        }
      } else if (ev.damaged) {
        SFX.woodSmash();
        addPopup(ev.gameX, GROUND_Y - 190, `${ev.name} 看板傾倒！`, '#fde047', 20);
      }
    }
  }

  function shatterProp(pr, label = null) {
    const def = PROP_DEFS[pr.kind];
    if (isUsing3D() && def) {
      scene3d.spawnDebris(pr.x, pr.y - 30, def.debrisColor, 10, def.debrisKind);
    }
    if (def && (def.kind === 'wok' || def.kind === 'gas')) {
      SFX.metalClang();
    } else {
      SFX.woodSmash();
    }
    spawnParticles(pr.x, pr.y - 40, def ? def.ringColor : '#fde047', 12, 260, 'spark');
    if (label) addPopup(pr.x, pr.y - 100, label, '#fca5a5', 22);
  }

  function applyClothDamage(defender, clothDmg) {
    if (defender.hp <= 0) return;
    defender.clothHp = Math.max(0, defender.clothHp - clothDmg);
    const hpPct = defender.hp / defender.maxHp;
    const hpTier = hpPct <= 0.22 ? 3 : hpPct <= 0.46 ? 2 : hpPct <= 0.75 ? 1 : 0;
    const chTier = defender.clothHp <= 18 ? 3 : defender.clothHp <= 45 ? 2 : defender.clothHp <= 75 ? 1 : 0;
    const nextTier = Math.max(defender.clothTier, hpTier, chTier);

    if (nextTier > defender.clothTier) {
      defender.clothTier = nextTier;
      SFX.clothRip();
      const colors = defender.spec.clothColors || ['#475569', '#f8fafc'];
      if (isUsing3D()) {
        for (const hex of colors) {
          scene3d.spawnDebris(defender.x, defender.y - 80, parseInt(hex.replace('#', ''), 16), 8, 'cloth');
        }
      }
      spawnParticles(defender.x, defender.y - 95, colors[0], 12, 260, 'paper');
      const msg = nextTier === 1
        ? '衣衫微破！'
        : nextTier === 2
        ? '服裝大破！'
        : '爆衣覺醒！ATK+12%';
      const col = nextTier === 3 ? '#fb7185' : nextTier === 2 ? '#fb923c' : '#fde047';
      addPopup(defender.x, defender.y - 195, msg, col, nextTier === 3 ? 28 : 23);
    }
  }

  function triggerGasExplosion(x, y, owner) {
    SFX.explosion();
    game.shake = 22;
    game.hitstop = 0.08;
    if (isUsing3D()) {
      scene3d.spawnExplosion3D(x, y);
      scene3d.knockLanternsNear(x, 290);
    }
    spawnShockwave(x, y, '#f97316', 235);
    spawnParticles(x, y - 35, '#fb923c', 26, 420, 'star');
    addPopup(x, y - 135, '瓦斯大爆炸!!', '#fb7185', 32);

    const def = PROP_DEFS.gas;
    damageTerrainAt(x, def.terrainDmg);
    damageTerrainAt(x - 165, 45);
    damageTerrainAt(x + 165, 45);
    damageStallsAt(x, 265, def.stallDmg);

    // Damage fighters within blast radius
    for (const target of [game.p1, game.cpu]) {
      if (!target || target.state === 'ko' || target.invuln > 0) continue;
      const dist = Math.hypot(target.x - x, (target.y - 80) - y);
      if (dist <= def.blastRadius) {
        const ratio = Math.max(0.55, 1 - (dist / def.blastRadius) * 0.45);
        const dmg = Math.round(def.blastDmg * ratio);
        const pushDir = target.x >= x ? 1 : -1;
        const attacker = owner || (target === game.p1 ? game.cpu : game.p1);
        const fakeAttacker = { ...attacker, facing: pushDir };
        applyHit(fakeAttacker, target, dmg, 440, -370, true, false, 'explosive', def.clothDmg);
      }
    }

    // Chain-trigger or destroy nearby ground props
    for (let i = game.props.length - 1; i >= 0; i--) {
      const other = game.props[i];
      if (other.state !== 'ground') continue;
      if (Math.abs(other.x - x) <= def.blastRadius * 0.85) {
        game.props.splice(i, 1);
        if (other.kind === 'gas') {
          triggerGasExplosion(other.x, other.y, owner);
        } else {
          shatterProp(other);
        }
      }
    }
  }

  function pickupOrUseProp(f) {
    if (!f || f.state === 'hit' || f.state === 'ko') return false;
    if (['light', 'heavy', 'special', 'super'].includes(f.state)) return false;

    // 1. If already holding a prop -> throw it forward!
    if (f.heldProp) {
      const held = f.heldProp;
      f.heldProp = null;
      const def = PROP_DEFS[held.kind];
      const thrown = {
        id: nextPropId++,
        kind: held.kind,
        x: f.x + f.facing * 56,
        y: f.y - 94,
        vx: f.facing * 720,
        vy: -170,
        hp: held.hp,
        maxHp: held.maxHp,
        uses: held.uses,
        state: 'thrown',
        owner: f,
        rot: 0,
        hitOnce: false
      };
      game.props.push(thrown);
      f.state = 'light';
      f.stateTime = 0;
      f.stateDur = 0.24;
      f.hitDealt = true; // don't also deal unarmed punch
      SFX.whoosh();
      addPopup(f.x, f.y - 170, `投擲 ${def.shortName}！`, def.ringColor, 22);
      return true;
    }

    // 2. Otherwise search nearest ground prop within 95px
    let bestIdx = -1;
    let bestDist = 96;
    for (let i = 0; i < game.props.length; i++) {
      const pr = game.props[i];
      if (pr.state !== 'ground') continue;
      const d = Math.abs(pr.x - f.x);
      if (d <= bestDist && Math.abs(pr.y - f.y) <= 95) {
        bestDist = d;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) return false;

    const pr = game.props[bestIdx];
    const def = PROP_DEFS[pr.kind];
    game.props.splice(bestIdx, 1);

    if (def.type === 'heal') {
      f.hp = Math.min(f.maxHp, f.hp + def.healHp);
      if (def.bonusSp) f.sp = Math.min(f.maxSp, f.sp + def.bonusSp);
      if (def.buffDur) f.atkBuffTimer = def.buffDur;
      SFX.gulp();
      spawnParticles(f.x, f.y - 80, '#4ade80', 18, 280, 'star');
      const msg = def.buffDur
        ? `+${def.healHp} HP ・ 攻擊強化！`
        : `+${def.healHp} HP ・ 氣力+${def.bonusSp || 0}`;
      addPopup(f.x, f.y - 180, `${def.shortName} ${msg}`, '#4ade80', 24);
      return true;
    }

    f.heldProp = {
      kind: pr.kind,
      uses: pr.uses,
      hp: pr.hp,
      maxHp: pr.maxHp
    };
    SFX.pickup();
    spawnParticles(f.x, f.y - 75, def.ringColor, 10, 200, 'spark');
    addPopup(f.x, f.y - 175, `拾取 ${def.name}！`, def.ringColor, 23);
    return true;
  }

  // =========================================================================
  // 3. COMBAT SYSTEM (WITH ANTI-INFINITE PROTECTION)
  // =========================================================================
  function triggerActiveEscape(defender, attacker) {
    defender.sp = Math.max(0, defender.sp - ACTIVE_ESCAPE_COST);
    defender.state = 'idle';
    defender.stateTime = 0;
    defender.stateDur = 0;
    defender.invuln = 0.45;
    defender.hitCombo = 0;
    defender.lightHitCount = 0;
    defender.vx = -defender.facing * 240;
    if (attacker) {
      attacker.vx = -attacker.facing * 360;
    }
    SFX.escape();
    spawnShockwave(defender.x, defender.y - 95, '#38bdf8', 165);
    spawnParticles(defender.x, defender.y - 95, '#67e8f9', 16, 300, 'spark');
    addPopup(defender.x, defender.y - 180, '受身反擊！', '#38bdf8', 26);
  }

  function startAttack(f, type) {
    if (f.state === 'hit' || f.state === 'ko') return;
    if (['light', 'heavy', 'special', 'super'].includes(f.state)) return;

    if (type === 'special') {
      if (f.sp < 30) {
        if (f.isPlayer) addPopup(f.x, f.y - 165, '氣力不足 (需 30)', '#94a3b8', 20);
        return;
      }
      f.lightSpamCount = 0;
      f.sp -= 30;
      f.state = 'special';
      f.stateTime = 0;
      f.stateDur = 0.56;
      f.hitDealt = false;
      f.vx *= 0.2;
      if (f.isPlayer) game.stats.specialsUsed++;
      SFX.wave(f.spec.projStyle);
      addPopup(f.x, f.y - 175, f.spec.specialName, f.spec.accentLight, 24);
      return;
    }

    if (type === 'super') {
      if (f.sp < 100) {
        if (f.isPlayer) addPopup(f.x, f.y - 165, '奧義需集滿 100 氣！', '#f87171', 20);
        return;
      }
      f.lightSpamCount = 0;
      f.sp = 0;
      f.state = 'super';
      f.stateTime = 0;
      f.stateDur = 0.78;
      f.hitDealt = false;
      f.invuln = 0.45;
      f.vx = 0;
      if (f.isPlayer) game.stats.specialsUsed++;
      game.cutIn = { name: f.spec.name, move: f.spec.superName, color: f.spec.accent, timer: 0.95 };
      game.hitstop = 0.14;
      game.shake = 14;
      SFX.superCast();
      spawnParticles(f.x, f.y - 95, f.spec.accentLight, 26, 380, f.spec.particleShape || 'star');
      return;
    }

    if (type === 'light') {
      if (f.lightCd > 0) return;
      f.state = 'light';
      f.stateTime = 0;
      f.stateDur = 0.28;
      f.hitDealt = false;
      f.vx = f.facing * 95;
      f.lightSpamCount++;
      f.lightSpamTimer = 1.15;
      if (f.lightSpamCount >= MAX_LIGHT_CHAIN) {
        f.lightCd = 0.36;
        f.lightSpamCount = 0;
      }
      SFX.whoosh();
      return;
    }

    if (type === 'heavy') {
      f.lightSpamCount = 0;
      f.state = 'heavy';
      f.stateTime = 0;
      f.stateDur = 0.52;
      f.hitDealt = false;
      f.vx = f.facing * (f.spec.heavyLunge || 210);
      if (f.spec.heavyJump && f.y >= GROUND_Y - 2) {
        f.vy = f.spec.heavyJump;
      }
      SFX.whoosh();
      const heldDef = f.heldProp ? PROP_DEFS[f.heldProp.kind] : null;
      const moveLabel = heldDef && heldDef.type === 'weapon' ? `${heldDef.shortName}重砸！` : f.spec.heavyName;
      addPopup(f.x, f.y - 170, moveLabel, f.spec.accentLight, 22);
    }
  }

  function applyHit(attacker, defender, dmg, knockX, knockY, isHeavy, isSuper = false, attackType = 'light', clothDmgOverride = null) {
    if (defender.state === 'ko' || defender.invuln > 0) return;

    // Attack buff from Tier 3 cloth desperation (+12%) & snack buff (+20%)
    let atkMult = 1;
    if (attacker && attacker.clothTier >= 3) atkMult *= 1.12;
    if (attacker && attacker.atkBuffTimer > 0) atkMult *= 1.20;
    const rawDmg = Math.round(dmg * atkMult);

    const hasShieldProp = defender.heldProp && defender.heldProp.kind === 'signshield';
    const isBlocking = defender.state === 'block' && defender.y >= GROUND_Y - 5 && !isSuper;
    let finalDmg = rawDmg;

    if (isBlocking) {
      const reduction = hasShieldProp ? 0.95 : (defender.spec.blockReduction || 0.75);
      finalDmg = Math.max(hasShieldProp ? 4 : 8, Math.round(rawDmg * (1 - reduction)));
      defender.hp = Math.max(0, defender.hp - finalDmg);
      defender.vx = attacker.facing * knockX * 0.35;
      defender.sp = Math.min(defender.maxSp, defender.sp + 10);
      if (attacker && typeof attacker.sp === 'number') {
        attacker.sp = Math.min(attacker.maxSp, attacker.sp + 6);
      }
      if (defender.x <= 125 || defender.x >= W - 125) {
        if (attacker) attacker.vx -= attacker.facing * 210;
      }

      if (hasShieldProp) {
        SFX.metalClang();
        defender.heldProp.hp -= Math.max(18, Math.round(rawDmg * 0.55));
        if (defender.heldProp.hp <= 0) {
          if (isUsing3D()) scene3d.spawnDebris(defender.x, defender.y - 70, 0x22d3ee, 14, 'wood');
          defender.heldProp = null;
          SFX.woodSmash();
          addPopup(defender.x, defender.y - 185, '招牌盾碎裂！', '#fca5a5', 24);
        } else {
          addPopup(defender.x, defender.y - 155, `鐵盾擋 -${finalDmg}`, '#22d3ee', 22);
        }
      } else {
        SFX.block();
        addPopup(defender.x, defender.y - 155, `防禦 -${finalDmg}`, '#38bdf8', 22);
      }
      spawnParticles((attacker.x + defender.x) / 2, defender.y - 95, '#38bdf8', 10, 220);
      game.hitstop = 0.04;
    } else {
      defender.hitCombo++;
      defender.hitComboResetTimer = 0.42;
      defender.cpuEscapeChecked = false;
      if (attackType === 'light') {
        defender.lightHitCount++;
      } else {
        defender.lightHitCount = 0;
      }

      const scale = isSuper
        ? Math.max(0.75, 1 - (defender.hitCombo - 1) * 0.06)
        : Math.max(0.45, 1 - (defender.hitCombo - 1) * 0.12);

      // Collapsed crater bonus damage on heavy slams
      const craterBonus = (isHeavy && isUsing3D() && scene3d.getTerrainStateAt(defender.x) !== 'intact') ? 16 : 0;
      finalDmg = Math.max(12, Math.round(rawDmg * scale) + craterBonus);

      defender.hp = Math.max(0, defender.hp - finalDmg);
      defender.state = defender.hp <= 0 ? 'ko' : 'hit';
      defender.stateTime = 0;
      defender.stateDur = (isHeavy || isSuper)
        ? 0.56
        : (defender.lightHitCount >= 2 ? 0.20 : 0.24);
      defender.vx = attacker.facing * knockX;
      defender.vy = knockY;

      if (defender.x <= 125 || defender.x >= W - 125) {
        if (attacker) attacker.vx -= attacker.facing * 180;
      }

      if (attacker && typeof attacker.sp === 'number') {
        attacker.sp = Math.min(attacker.maxSp, attacker.sp + (isHeavy ? 18 : 12));
        attacker.comboCount++;
        attacker.comboTimer = 1.65;
      }
      defender.sp = Math.min(defender.maxSp, defender.sp + 14);

      if (attacker && attacker.isPlayer) {
        game.stats.dmgDealt += finalDmg;
        if (attacker.comboCount > game.stats.maxCombo) game.stats.maxCombo = attacker.comboCount;
      }

      if (isHeavy || isSuper) {
        SFX.hitHeavy();
        game.hitstop = isSuper ? 0.11 : 0.075;
        game.shake = isSuper ? 16 : 9;
        const pColor = (attacker && attacker.spec) ? attacker.spec.accentLight : '#fde047';
        const pShape = (attacker && attacker.spec) ? attacker.spec.particleShape : 'star';
        spawnParticles(defender.x, defender.y - 95, pColor, isSuper ? 26 : 16, 340, pShape);

        // Heavy & super impacts crack terrain & jolt stalls
        if (isUsing3D()) {
          damageTerrainAt(defender.x, isSuper ? 55 : 30);
          damageStallsAt(defender.x, isSuper ? 240 : 185, isSuper ? 55 : 28);
          if (isSuper) scene3d.knockLanternsNear(defender.x, 220);
        }
      } else {
        SFX.hitLight();
        game.hitstop = 0.042;
        game.shake = 4;
        spawnParticles(defender.x, defender.y - 95, '#fef08a', 9, 240);
      }

      addPopup(defender.x, defender.y - 160, `-${finalDmg}`, isSuper ? '#fb7185' : isHeavy ? '#fb923c' : '#fde047', isSuper ? 36 : isHeavy ? 30 : 24);

      // Apply Fighter Clothing Damage
      const defaultCloth = isSuper ? 35 : isHeavy ? 18 : attackType === 'special' ? 16 : 6;
      applyClothDamage(defender, clothDmgOverride !== null ? clothDmgOverride : defaultCloth);

      // Anti-infinite protection
      if (defender.hp > 0) {
        if (attackType === 'light' && defender.lightHitCount >= MAX_LIGHT_CHAIN) {
          defender.vx = attacker.facing * 480;
          defender.vy = -250;
          defender.stateDur = 0.34;
          defender.invuln = 0.62;
          if (attacker) attacker.vx = -attacker.facing * 220;
          defender.hitCombo = 0;
          defender.lightHitCount = 0;
          SFX.escape();
          spawnShockwave(defender.x, defender.y - 95, '#22d3ee', 155);
          addPopup(defender.x, defender.y - 195, '受身脫離！', '#22d3ee', 26);
        } else if (!isSuper && defender.hitCombo >= MAX_COMBO_HITS) {
          defender.vx = attacker.facing * 540;
          defender.vy = -290;
          defender.stateDur = 0.38;
          defender.invuln = 0.68;
          if (attacker) attacker.vx = -attacker.facing * 280;
          defender.hitCombo = 0;
          defender.lightHitCount = 0;
          SFX.escape();
          spawnShockwave(defender.x, defender.y - 95, '#38bdf8', 180);
          addPopup(defender.x, defender.y - 195, '連段保護！', '#38bdf8', 28);
        }
      }
    }

    if (defender.hp <= 0 && game.mode === 'fighting') {
      triggerKO(attacker && attacker.spec ? attacker : (defender === game.p1 ? game.cpu : game.p1), defender);
    }
  }

  function triggerKO(winner, loser) {
    loser.state = 'ko';
    loser.stateTime = 0;
    loser.vx = (winner.x <= loser.x ? 1 : -1) * 420;
    loser.vy = -440;
    winner.wins++;
    game.hitstop = 0.25;
    game.shake = 18;
    SFX.ko();
    damageTerrainAt(loser.x, 55);
    game.mode = 'round_end';
    game.phaseTimer = 2.4;
    game.bannerText = 'K.O.!!';
    game.bannerSub = `${winner.spec.name} 拿下第 ${game.round} 回合！`;
  }

  function spawnWaveProjectile(f, isSuper) {
    const baseSpeed = f.spec.projSpeed || 640;
    const speed = isSuper ? baseSpeed + 180 : baseSpeed;
    const bonusR = f.spec.projRadiusBonus || 0;
    game.projectiles.push({
      id: nextProjId++,
      owner: f,
      x: f.x + f.facing * 92,
      y: f.y - 92,
      vx: f.facing * speed,
      radius: (isSuper ? 68 : 42) + bonusR,
      dmg: isSuper ? 210 : 95,
      isSuper,
      style: f.spec.projStyle,
      color: f.spec.projColor,
      glow: f.spec.projGlow,
      life: 1.8,
      hitOnce: false
    });
  }

  // =========================================================================
  // 4. CPU AI CONTROLLER (PROP-AWARE + ANTI-INFINITE AWARE)
  // =========================================================================
  function updateAI(dt) {
    const cpu = game.cpu;
    const p1 = game.p1;
    const cfg = DIFF_CONFIG[selectedDiff];

    if (cpu.state === 'hit' || cpu.state === 'ko' || ['light', 'heavy', 'special', 'super', 'dash'].includes(cpu.state)) {
      return;
    }

    const dx = p1.x - cpu.x;
    const dist = Math.abs(dx);
    const dir = dx >= 0 ? 1 : -1;

    const incomingProj = game.projectiles.find(
      pr => pr.owner === p1 && Math.abs(pr.x - cpu.x) < 250 && Math.sign(pr.vx) === -dir
    );

    game.aiTimer -= dt;
    if (game.aiTimer <= 0) {
      game.aiTimer = cfg.react * (0.75 + Math.random() * 0.55);

      if (incomingProj) {
        const r = Math.random();
        if (r < cfg.blockChance * 0.85) {
          game.aiIntent = 'block';
        } else if (r < cfg.blockChance + 0.35 && cpu.y >= GROUND_Y - 2) {
          cpu.vy = cpu.spec.jumpVel;
          cpu.vx = dir * cpu.spec.speed * 0.7;
          SFX.jump();
          game.aiIntent = 'approach';
        } else {
          game.aiIntent = 'idle';
        }
        return;
      }

      // Throw gas immediately if accidentally picked up!
      if (cpu.heldProp && cpu.heldProp.kind === 'gas') {
        cpu.facing = dir;
        pickupOrUseProp(cpu);
        return;
      }

      // Seek heal item when injured
      if (cpu.hp / cpu.maxHp < 0.68 && !cpu.heldProp && Math.random() < cfg.propChance) {
        const healProp = game.props.find(
          pr => pr.state === 'ground' && PROP_DEFS[pr.kind].type === 'heal' && Math.abs(pr.x - cpu.x) <= 300
        );
        if (healProp) {
          if (Math.abs(healProp.x - cpu.x) <= 85) {
            pickupOrUseProp(cpu);
            return;
          }
          game.aiIntent = healProp.x > cpu.x ? 'move_right' : 'move_left';
          return;
        }
      }

      // Opportunistic weapon/shield pickup
      if (!cpu.heldProp && Math.random() < cfg.propChance * 0.55) {
        const nearProp = game.props.find(
          pr => pr.state === 'ground' && PROP_DEFS[pr.kind].type !== 'explosive' && Math.abs(pr.x - cpu.x) <= 170
        );
        if (nearProp) {
          if (Math.abs(nearProp.x - cpu.x) <= 85) {
            pickupOrUseProp(cpu);
            return;
          }
          game.aiIntent = nearProp.x > cpu.x ? 'move_right' : 'move_left';
          return;
        }
      }

      // React to player attacking up close
      if (['light', 'heavy', 'special', 'super'].includes(p1.state) && dist < 215) {
        const shieldBoost = (cpu.heldProp && cpu.heldProp.kind === 'signshield') ? 0.2 : 0;
        if (Math.random() < cfg.blockChance + shieldBoost) {
          game.aiIntent = 'block';
          return;
        }
      }

      // Super opportunity
      if (cpu.sp >= 100 && dist < 560 && Math.random() < cfg.superChance) {
        startAttack(cpu, 'super');
        game.aiIntent = 'idle';
        return;
      }

      // Throw held weapon from mid-range occasionally
      if (cpu.heldProp && PROP_DEFS[cpu.heldProp.kind].type === 'weapon' && dist > 260 && dist < 620 && Math.random() < 0.3) {
        cpu.facing = dir;
        pickupOrUseProp(cpu);
        return;
      }

      // Close range combat
      if (dist < 165) {
        const r = Math.random();
        if (r < cfg.aggro * 0.45 && cpu.lightCd <= 0) {
          startAttack(cpu, 'light');
        } else if (r < cfg.aggro * 0.90) {
          startAttack(cpu, 'heavy');
        } else if (r < cfg.aggro + 0.12 && cpu.sp >= 30) {
          startAttack(cpu, 'special');
        } else {
          game.aiIntent = 'retreat';
        }
        return;
      }

      // Mid-to-far range
      if (dist >= 165 && dist < 440) {
        const r = Math.random();
        if (cpu.sp >= 30 && r < cfg.specialChance) {
          startAttack(cpu, 'special');
        } else if (r < cfg.aggro) {
          game.aiIntent = 'approach';
          if (selectedDiff === 'hard' && cpu.dashCd <= 0 && Math.random() < 0.35) {
            cpu.lightSpamCount = 0;
            cpu.state = 'dash';
            cpu.stateTime = 0;
            cpu.stateDur = 0.2;
            cpu.dashCd = 1.0;
            cpu.vx = dir * 720;
            SFX.dash();
          }
        } else {
          game.aiIntent = 'idle';
        }
        return;
      }

      // Far range
      if (cpu.sp >= 30 && Math.random() < cfg.specialChance * 0.85) {
        startAttack(cpu, 'special');
      } else {
        game.aiIntent = 'approach';
      }
    }

    const craterSlow = isUsing3D() && scene3d.getTerrainStateAt(cpu.x) === 'collapsed' ? 0.84 : 1.0;
    if (game.aiIntent === 'block') {
      cpu.lightSpamCount = 0;
      cpu.state = 'block';
      cpu.vx *= 0.7;
    } else if (game.aiIntent === 'move_left') {
      cpu.state = cpu.y < GROUND_Y - 2 ? 'jump' : 'walk';
      cpu.vx = -cpu.spec.speed * 0.92 * craterSlow;
    } else if (game.aiIntent === 'move_right') {
      cpu.state = cpu.y < GROUND_Y - 2 ? 'jump' : 'walk';
      cpu.vx = cpu.spec.speed * 0.92 * craterSlow;
    } else if (game.aiIntent === 'approach') {
      cpu.state = cpu.y < GROUND_Y - 2 ? 'jump' : 'walk';
      cpu.vx = dir * cpu.spec.speed * 0.92 * craterSlow;
    } else if (game.aiIntent === 'retreat') {
      cpu.state = cpu.y < GROUND_Y - 2 ? 'jump' : 'walk';
      cpu.vx = -dir * cpu.spec.speed * 0.75 * craterSlow;
    } else {
      if (cpu.y >= GROUND_Y - 2) cpu.state = 'idle';
      cpu.vx *= 0.78;
    }
  }

  // =========================================================================
  // 5. UPDATE LOOP
  // =========================================================================
  function damageGroundPropsInRange(attacker, reach) {
    for (let i = game.props.length - 1; i >= 0; i--) {
      const pr = game.props[i];
      if (pr.state !== 'ground') continue;
      if (Math.sign(pr.x - attacker.x) === attacker.facing && Math.abs(pr.x - attacker.x) <= reach && Math.abs(pr.y - attacker.y) < 110) {
        pr.hp -= attacker.state === 'heavy' ? 45 : 26;
        if (pr.hp <= 0) {
          game.props.splice(i, 1);
          if (pr.kind === 'gas') {
            triggerGasExplosion(pr.x, pr.y, attacker);
          } else {
            shatterProp(pr, '物件破壞！');
          }
        } else {
          spawnParticles(pr.x, pr.y - 30, '#fde047', 6, 180, 'spark');
        }
      }
    }
  }

  function updateFighter(f, opp, dt) {
    if (game.mode === 'fighting' && f.state !== 'ko') {
      f.sp = Math.min(f.maxSp, f.sp + dt * 5.2);
    }

    if (f.displayHp > f.hp) {
      f.displayHp = Math.max(f.hp, f.displayHp - dt * 360);
    }

    if (f.invuln > 0) f.invuln -= dt;
    if (f.dashCd > 0) f.dashCd -= dt;
    if (f.lightCd > 0) f.lightCd -= dt;
    if (f.atkBuffTimer > 0) f.atkBuffTimer -= dt;
    if (f.lightSpamTimer > 0) {
      f.lightSpamTimer -= dt;
      if (f.lightSpamTimer <= 0) f.lightSpamCount = 0;
    }
    if (f.state !== 'hit' && f.hitComboResetTimer > 0) {
      f.hitComboResetTimer -= dt;
      if (f.hitComboResetTimer <= 0) {
        f.hitCombo = 0;
        f.lightHitCount = 0;
      }
    }
    if (f.comboTimer > 0) {
      f.comboTimer -= dt;
      if (f.comboTimer <= 0) f.comboCount = 0;
    }

    // Active Escape ("受身反擊") during multi-hit stun
    if (game.mode === 'fighting' && f.state === 'hit' && f.sp >= ACTIVE_ESCAPE_COST) {
      if (f.isPlayer && f.hitCombo >= 2 && (keyPressed.dash || keyPressed.down)) {
        triggerActiveEscape(f, opp);
        return;
      }
      if (!f.isPlayer && f.hitCombo >= 3 && !f.cpuEscapeChecked) {
        f.cpuEscapeChecked = true;
        if (Math.random() < DIFF_CONFIG[selectedDiff].escapeChance) {
          triggerActiveEscape(f, opp);
          return;
        }
      }
    }

    if (['idle', 'walk', 'block'].includes(f.state)) {
      f.facing = opp.x >= f.x ? 1 : -1;
    }

    // Player inputs
    if (f.isPlayer && game.mode === 'fighting' && f.state !== 'hit' && f.state !== 'ko') {
      const attacking = ['light', 'heavy', 'special', 'super', 'dash'].includes(f.state);

      if (keyPressed.useProp && !attacking) {
        pickupOrUseProp(f);
      } else if (keyPressed.super && !attacking) {
        startAttack(f, 'super');
      } else if (keyPressed.special && !attacking) {
        startAttack(f, 'special');
      } else if (keyPressed.heavy && !attacking) {
        startAttack(f, 'heavy');
      } else if (keyPressed.light && !attacking) {
        startAttack(f, 'light');
      } else if (keyPressed.dash && !attacking && f.dashCd <= 0) {
        f.lightSpamCount = 0;
        f.state = 'dash';
        f.stateTime = 0;
        f.stateDur = 0.2;
        f.dashCd = 0.85;
        f.invuln = 0.16;
        const dashDir = keys.left ? -1 : keys.right ? 1 : f.facing;
        f.vx = dashDir * 760;
        SFX.dash();
        spawnParticles(f.x, f.y - 20, '#cbd5e1', 7, 160);
      } else if (!attacking) {
        if (keys.down && f.y >= GROUND_Y - 2) {
          f.lightSpamCount = 0;
          f.state = 'block';
          f.vx *= 0.72;
        } else {
          let move = 0;
          if (keys.left) move -= 1;
          if (keys.right) move += 1;
          const craterSlow = isUsing3D() && scene3d.getTerrainStateAt(f.x) === 'collapsed' ? 0.84 : 1.0;
          f.vx = move * f.spec.speed * craterSlow;
          if (keyPressed.up && f.y >= GROUND_Y - 2) {
            f.vy = f.spec.jumpVel;
            f.state = 'jump';
            SFX.jump();
            spawnParticles(f.x, GROUND_Y, '#cbd5e1', 6, 120);
          } else if (f.y >= GROUND_Y - 2) {
            f.state = move !== 0 ? 'walk' : 'idle';
          }
        }
      }
    }

    // State timers & hit frames
    f.stateTime += dt;

    if (f.state === 'dash') {
      if (Math.random() < 0.7) {
        f.afterimages.push({ x: f.x, y: f.y, facing: f.facing, life: 0.18 });
      }
      if (f.stateTime >= f.stateDur) {
        f.state = f.y < GROUND_Y - 2 ? 'jump' : 'idle';
        f.vx *= 0.35;
      }
    } else if (f.state === 'light') {
      f.vx *= 0.84;
      if (!f.hitDealt && f.stateTime >= 0.07 && f.stateTime <= 0.16) {
        const heldDef = f.heldProp ? PROP_DEFS[f.heldProp.kind] : null;
        const isWeapon = heldDef && heldDef.type === 'weapon';
        const reach = 135 + (f.spec.reachBonus || 0) + (isWeapon ? 26 : 0);
        damageGroundPropsInRange(f, reach);
        if (Math.sign(opp.x - f.x) === f.facing && Math.abs(opp.x - f.x) <= reach && Math.abs(opp.y - f.y) < 110) {
          f.hitDealt = true;
          if (isWeapon) {
            if (heldDef.kind === 'wok') SFX.metalClang(); else SFX.woodSmash();
            applyHit(f, opp, 74, 230, -110, false, false, 'light', 14);
            f.heldProp.uses--;
            if (f.heldProp.uses <= 0) {
              if (isUsing3D()) scene3d.spawnDebris(f.x + f.facing * 50, f.y - 80, heldDef.debrisColor, 10, heldDef.debrisKind);
              addPopup(f.x, f.y - 185, `${heldDef.shortName}碎裂！`, '#fca5a5', 22);
              f.heldProp = null;
            }
          } else {
            applyHit(f, opp, 55, 190, -80, false, false, 'light');
          }
        }
      }
      if (f.stateTime >= f.stateDur) f.state = f.y < GROUND_Y - 2 ? 'jump' : 'idle';
    } else if (f.state === 'heavy') {
      f.vx *= 0.88;
      if (!f.hitDealt && f.stateTime >= 0.19 && f.stateTime <= 0.38) {
        const heldDef = f.heldProp ? PROP_DEFS[f.heldProp.kind] : null;
        const isWeapon = heldDef && heldDef.type === 'weapon';
        const reach = (f.spec.heavyReach || 165) + (f.spec.reachBonus || 0) + (isWeapon ? heldDef.reachBonus : 0);
        damageGroundPropsInRange(f, reach);
        if (Math.sign(opp.x - f.x) === f.facing && Math.abs(opp.x - f.x) <= reach && Math.abs(opp.y - f.y) < 125) {
          f.hitDealt = true;
          if (isWeapon) {
            if (heldDef.kind === 'wok') SFX.metalClang(); else SFX.woodSmash();
            applyHit(f, opp, heldDef.dmg, 370, -310, true, false, 'heavy', heldDef.clothDmg);
            f.heldProp.uses--;
            if (f.heldProp.uses <= 0) {
              if (isUsing3D()) scene3d.spawnDebris(f.x + f.facing * 60, f.y - 80, heldDef.debrisColor, 12, heldDef.debrisKind);
              addPopup(f.x, f.y - 185, `${heldDef.shortName}碎裂！`, '#fca5a5', 22);
              f.heldProp = null;
            }
          } else {
            applyHit(f, opp, f.spec.heavyDmg || 118, 340, -290, true, false, 'heavy');
          }
        } else if (!f.hitDealt && f.stateTime >= 0.34) {
          // Ground slam on whiff still cracks terrain & jolts nearby stalls!
          f.hitDealt = true;
          if (isUsing3D()) {
            damageTerrainAt(f.x + f.facing * 95, 22);
            damageStallsAt(f.x + f.facing * 95, 160, 18);
          }
        }
      }
      if (f.stateTime >= f.stateDur) f.state = f.y < GROUND_Y - 2 ? 'jump' : 'idle';
    } else if (f.state === 'special' || f.state === 'super') {
      f.vx *= 0.8;
      const fireAt = f.state === 'super' ? 0.28 : 0.22;
      if (!f.hitDealt && f.stateTime >= fireAt) {
        f.hitDealt = true;
        spawnWaveProjectile(f, f.state === 'super');
      }
      if (f.stateTime >= f.stateDur) f.state = f.y < GROUND_Y - 2 ? 'jump' : 'idle';
    } else if (f.state === 'hit') {
      f.vx *= 0.9;
      if (f.stateTime >= f.stateDur && f.y >= GROUND_Y - 2) {
        f.state = 'idle';
        f.invuln = Math.max(f.invuln, 0.14);
        if (!f.isPlayer) game.aiTimer = 0.04;
      }
    } else if (f.state === 'ko') {
      f.vx *= 0.93;
    }

    // Physics integration
    f.x += f.vx * dt;
    f.vy += GRAVITY * dt;
    f.y += f.vy * dt;

    if (f.y >= GROUND_Y) {
      if (f.vy > 320) {
        spawnParticles(f.x, GROUND_Y, '#cbd5e1', 7, 140);
      }
      f.y = GROUND_Y;
      f.vy = 0;
      if (f.state === 'jump') f.state = 'idle';
    }

    f.x = Math.max(85, Math.min(W - 85, f.x));

    for (let i = f.afterimages.length - 1; i >= 0; i--) {
      f.afterimages[i].life -= dt;
      if (f.afterimages[i].life <= 0) f.afterimages.splice(i, 1);
    }
  }

  function updateProps(dt) {
    for (let i = game.props.length - 1; i >= 0; i--) {
      const pr = game.props[i];
      const def = PROP_DEFS[pr.kind];

      if (pr.state === 'thrown') {
        pr.x += pr.vx * dt;
        pr.vy += GRAVITY * 0.65 * dt;
        pr.y += pr.vy * dt;
        pr.rot += Math.sign(pr.vx) * 9 * dt;

        const target = pr.owner === game.p1 ? game.cpu : game.p1;
        if (target && !pr.hitOnce && Math.abs(pr.x - target.x) < 58 && Math.abs(pr.y - (target.y - 85)) < 85) {
          pr.hitOnce = true;
          game.props.splice(i, 1);
          if (pr.kind === 'gas') {
            triggerGasExplosion(pr.x, pr.y, pr.owner);
          } else {
            if (pr.kind === 'wok' || pr.kind === 'signshield') SFX.metalClang(); else SFX.woodSmash();
            applyHit(pr.owner, target, def.throwDmg, 360, -240, true, false, 'heavy', def.clothDmg);
            shatterProp(pr);
          }
          continue;
        }

        // Thrown prop hits ground or exits stage
        if (pr.y >= GROUND_Y) {
          pr.y = GROUND_Y;
          if (pr.kind === 'gas') {
            game.props.splice(i, 1);
            triggerGasExplosion(pr.x, GROUND_Y, pr.owner);
            continue;
          }
          damageTerrainAt(pr.x, 20);
          damageStallsAt(pr.x, 150, 22);
          if (def.type === 'weapon' && pr.uses > 1 && pr.hp > 20) {
            pr.state = 'ground';
            pr.vx = 0;
            pr.vy = 0;
            pr.hp -= 20;
            pr.uses--;
            SFX.woodSmash();
          } else {
            game.props.splice(i, 1);
            shatterProp(pr);
          }
          continue;
        }

        if (pr.x < -80 || pr.x > W + 80) {
          game.props.splice(i, 1);
        }
      } else if (pr.y < GROUND_Y) {
        // Falling dropped prop from stall collapse
        pr.vy += GRAVITY * 0.7 * dt;
        pr.y += pr.vy * dt;
        if (pr.y >= GROUND_Y) {
          pr.y = GROUND_Y;
          pr.vy = 0;
        }
      }
    }
  }

  function updateProjectiles(dt) {
    for (let i = game.projectiles.length - 1; i >= 0; i--) {
      const pr = game.projectiles[i];
      pr.x += pr.vx * dt;
      pr.life -= dt;

      if (Math.random() < 0.75) {
        const trailShape = pr.style === 'fortune' || pr.style === 'tariff'
          ? 'coin'
          : pr.style === 'saber'
          ? 'heart'
          : pr.style === 'sop'
          ? 'paper'
          : 'circle';
        game.particles.push({
          x: pr.x - Math.sign(pr.vx) * 20,
          y: pr.y + (Math.random() - 0.5) * pr.radius,
          vx: -pr.vx * 0.15,
          vy: (Math.random() - 0.5) * 60,
          size: pr.isSuper ? 8 : 5,
          color: pr.glow,
          shape: trailShape,
          life: 0.25,
          maxLife: 0.25
        });
      }

      // Check collision with ground gas cylinders / props
      for (let pi = game.props.length - 1; pi >= 0; pi--) {
        const prop = game.props[pi];
        if (prop.state !== 'ground') continue;
        if (Math.abs(pr.x - prop.x) < pr.radius + 34 && Math.abs(pr.y - (prop.y - 40)) < pr.radius + 45) {
          prop.hp -= pr.isSuper ? 70 : 40;
          if (prop.hp <= 0) {
            game.props.splice(pi, 1);
            if (prop.kind === 'gas') {
              triggerGasExplosion(prop.x, prop.y, pr.owner);
            } else {
              shatterProp(prop);
            }
          }
          if (!pr.isSuper) {
            game.projectiles.splice(i, 1);
            pr.hitOnce = true;
            break;
          }
        }
      }
      if (pr.hitOnce) continue;

      const target = pr.owner === game.p1 ? game.cpu : game.p1;
      if (!pr.hitOnce && Math.abs(pr.x - target.x) < pr.radius + 42 && Math.abs(pr.y - (target.y - 90)) < pr.radius + 70) {
        pr.hitOnce = true;
        applyHit(
          pr.owner,
          target,
          pr.dmg,
          pr.isSuper ? 440 : 280,
          pr.isSuper ? -360 : -170,
          true,
          pr.isSuper,
          pr.isSuper ? 'super' : 'special'
        );
        game.projectiles.splice(i, 1);
        continue;
      }

      if (pr.life <= 0 || pr.x < -120 || pr.x > W + 120) {
        game.projectiles.splice(i, 1);
      }
    }

    // Projectile clash
    if (game.projectiles.length >= 2) {
      for (let i = 0; i < game.projectiles.length; i++) {
        for (let j = i + 1; j < game.projectiles.length; j++) {
          const a = game.projectiles[i], b = game.projectiles[j];
          if (a.owner !== b.owner && Math.abs(a.x - b.x) < a.radius + b.radius) {
            spawnParticles((a.x + b.x) / 2, (a.y + b.y) / 2, '#ffffff', 18, 300, 'star');
            SFX.block();
            if (!a.isSuper && !b.isSuper) {
              game.projectiles.splice(j, 1);
              game.projectiles.splice(i, 1);
              return;
            }
          }
        }
      }
    }
  }

  function update(dt) {
    game.lastDt = dt;

    for (const b of ballots) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += b.vrot * dt;
      if (b.y > H + 30) { b.y = -30; b.x = Math.random() * W; }
      if (b.x < -30) b.x = W + 30;
      if (b.x > W + 30) b.x = -30;
    }

    if (game.mode === 'title' || game.paused) return;

    if (game.cutIn) {
      game.cutIn.timer -= dt;
      if (game.cutIn.timer <= 0) game.cutIn = null;
    }

    if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 38);

    if (game.hitstop > 0) {
      game.hitstop -= dt;
      return;
    }

    for (let i = game.shockwaves.length - 1; i >= 0; i--) {
      const sw = game.shockwaves[i];
      sw.life -= dt;
      const prog = 1 - Math.max(0, sw.life / sw.maxLife);
      sw.radius = 22 + (sw.maxRadius - 22) * prog;
      if (sw.life <= 0) game.shockwaves.splice(i, 1);
    }
    for (let i = game.particles.length - 1; i >= 0; i--) {
      const p = game.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 520 * dt;
      p.life -= dt;
      if (p.life <= 0) game.particles.splice(i, 1);
    }
    for (let i = game.popups.length - 1; i >= 0; i--) {
      const p = game.popups[i];
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) game.popups.splice(i, 1);
    }

    if (game.mode === 'intro') {
      game.phaseTimer -= dt;
      if (game.phaseTimer < 0.6) {
        game.bannerText = '開票開打！';
        game.bannerSub = 'FIGHT!';
      }
      if (game.phaseTimer <= 0) {
        game.mode = 'fighting';
        game.bannerText = '';
      }
      updateFighter(game.p1, game.cpu, dt);
      updateFighter(game.cpu, game.p1, dt);
      return;
    }

    if (game.mode === 'fighting') {
      game.timer -= dt;
      if (game.timer <= 0) {
        game.timer = 0;
        const p1Pct = game.p1.hp / game.p1.maxHp;
        const cpuPct = game.cpu.hp / game.cpu.maxHp;
        const winner = p1Pct >= cpuPct ? game.p1 : game.cpu;
        winner.wins++;
        game.mode = 'round_end';
        game.phaseTimer = 2.4;
        game.bannerText = '時間到！';
        game.bannerSub = `${winner.spec.name} 票數領先獲勝！`;
        SFX.bell();
      }

      // Periodic prop respawn in street
      game.propSpawnTimer -= dt;
      if (game.propSpawnTimer <= 0) {
        game.propSpawnTimer = 11.0;
        if (game.props.length < 5) {
          const kinds = ['stool', 'wok', 'signshield', 'papaya', 'snack', 'gas'];
          const kind = kinds[Math.floor(Math.random() * kinds.length)];
          const rx = 200 + Math.random() * (W - 400);
          const pr = spawnProp(kind, rx, GROUND_Y - 220);
          if (pr) {
            pr.vy = 120;
            addPopup(rx, GROUND_Y - 190, `空投 ${PROP_DEFS[kind].shortName}！`, PROP_DEFS[kind].ringColor, 20);
          }
        }
      }

      updateAI(dt);
      updateFighter(game.p1, game.cpu, dt);
      updateFighter(game.cpu, game.p1, dt);

      const sep = game.cpu.x - game.p1.x;
      const minSep = 84;
      if (Math.abs(sep) < minSep && Math.abs(game.cpu.y - game.p1.y) < 90) {
        const push = (minSep - Math.abs(sep)) * 0.5;
        const dir = sep >= 0 ? 1 : -1;
        game.p1.x = Math.max(85, game.p1.x - dir * push);
        game.cpu.x = Math.min(W - 85, game.cpu.x + dir * push);
      }

      updateProps(dt);
      updateProjectiles(dt);
    } else if (game.mode === 'round_end') {
      updateFighter(game.p1, game.cpu, dt);
      updateFighter(game.cpu, game.p1, dt);
      updateProps(dt);
      game.phaseTimer -= dt;
      if (game.phaseTimer <= 0) {
        if (game.p1.wins >= roundsToWin || game.cpu.wins >= roundsToWin) {
          finishMatch();
        } else {
          game.round++;
          resetRound();
        }
      }
    }

    for (const k in keyPressed) keyPressed[k] = false;
  }

  function finishMatch() {
    game.mode = 'match_over';
    const playerWon = game.p1.wins >= roundsToWin;
    if (playerWon) record.wins++; else record.losses++;
    saveRecord();

    ui.resultBadge.textContent = playerWon ? 'VICTORY' : 'DEFEAT';
    ui.resultBadge.className = playerWon
      ? 'inline-block px-3 py-1 rounded-full text-xs font-black bg-amber-400 text-amber-950 mb-2'
      : 'inline-block px-3 py-1 rounded-full text-xs font-black bg-rose-500 text-white mb-2';
    ui.resultTitle.textContent = playerWon ? '大獲全勝！高票當選！' : '惜敗！下次再戰！';
    ui.resultSub.textContent = playerWon
      ? `${game.p1.spec.name} 擊敗 ${game.cpu.spec.name}（${DIFF_CONFIG[selectedDiff].label} AI），稱霸${STAGES[selectedStage].shortName}！`
      : `${game.cpu.spec.name}（${DIFF_CONFIG[selectedDiff].label} AI）暫居上風，再來一場翻盤吧！`;

    ui.statCombo.textContent = `${game.stats.maxCombo} HITS`;
    ui.statDmg.textContent = `${game.stats.dmgDealt}`;
    ui.statSpecial.textContent = `${game.stats.specialsUsed}`;
    ui.screenResult.classList.remove('hidden');
  }

  // =========================================================================
  // 6. RENDERING (3D NIGHT MARKET + 2D HUD / FALLBACK)
  // =========================================================================
  function getSpriteCoords(f, nowSec) {
    let row = 0;
    let col = 0;

    if (f.state === 'idle') {
      row = 0;
      col = Math.floor(nowSec * 3.5) % 3;
    } else if (f.state === 'walk' || f.state === 'jump' || f.state === 'dash') {
      row = 0;
      col = Math.floor(nowSec * 9) % 2;
    } else if (f.state === 'block') {
      row = 0;
      col = 1;
    } else if (f.state === 'light') {
      row = 1;
      const p = f.stateTime / Math.max(0.01, f.stateDur);
      col = p < 0.35 ? 0 : p < 0.78 ? 1 : 0;
    } else if (f.state === 'heavy') {
      row = 1;
      const p = f.stateTime / Math.max(0.01, f.stateDur);
      col = p < 0.32 ? 0 : p < 0.62 ? 1 : 2;
    } else if (f.state === 'special' || f.state === 'super') {
      row = 2;
      const p = f.stateTime / Math.max(0.01, f.stateDur);
      col = p < 0.30 ? 0 : p < 0.55 ? 1 : 2;
    } else if (f.state === 'hit') {
      row = 3;
      col = f.stateTime < 0.16 ? 0 : 1;
    } else if (f.state === 'ko') {
      row = 3;
      col = f.y < GROUND_Y - 10 ? 1 : 2;
    }

    return { sx: col * CELL_W, sy: row * CELL_H };
  }

  function updateFighterCanvas(f, nowSec) {
    if (!f) return;
    const { sx, sy } = getSpriteCoords(f, nowSec);
    const hitFlash = f.state === 'hit' && Math.floor(nowSec * 30) % 2 === 0;
    const invulnBlink = f.invuln > 0 && f.state !== 'ko' && Math.floor(nowSec * 22) % 2 === 0;
    f.spriteRenderer.updateFrame(f.sheet, sx, sy, f.clothTier, f.spec, hitFlash, invulnBlink, nowSec);
  }

  function drawFighter2D(f, nowSec) {
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.38)';
    ctx.beginPath();
    const hOff = Math.max(0, GROUND_Y - f.y);
    const shScale = Math.max(0.45, 1 - hOff / 420);
    ctx.ellipse(f.x, GROUND_Y + 6, 56 * shScale, 14 * shScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (f.invuln > 0 && f.state !== 'ko') {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.ellipse(f.x, f.y - 95, 58, 88, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const bob = f.state === 'walk' ? Math.abs(Math.sin(nowSec * 14)) * -8 : 0;
    ctx.save();
    ctx.translate(f.x, f.y + bob);
    ctx.scale(f.facing, 1);
    ctx.drawImage(f.spriteRenderer.canvas, 0, 0, CELL_W, CELL_H, -122, -198, 244, 204);
    ctx.restore();

    if (f.state === 'block') {
      ctx.save();
      ctx.strokeStyle = f.heldProp && f.heldProp.kind === 'signshield' ? '#22d3ee' : '#38bdf8';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(f.x + f.facing * 42, f.y - 92, 28, 80, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.font = '900 13px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    const tag = f.isPlayer ? '▼ 1P' : '▼ CPU';
    ctx.fillStyle = f.isPlayer ? '#fde047' : '#38bdf8';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.strokeText(tag, f.x, f.y - 192);
    ctx.fillText(tag, f.x, f.y - 192);
    ctx.restore();
  }

  function drawProps2D(nowSec) {
    for (const pr of game.props) {
      const def = PROP_DEFS[pr.kind];
      ctx.save();
      ctx.translate(pr.x, pr.y - 26);
      ctx.rotate(pr.rot || 0);
      ctx.fillStyle = def.ringColor;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-24, -24, 48, 48, 10);
      ctx.fill();
      ctx.stroke();
      ctx.font = '900 12px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(def.shortName, 0, 0);
      ctx.restore();
    }
  }

  function drawProjectiles2D(nowSec) {
    for (const pr of game.projectiles) {
      ctx.save();
      ctx.translate(pr.x, pr.y);
      const grad = ctx.createRadialGradient(0, 0, 6, 0, 0, pr.radius * 1.4);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.5, pr.glow);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, pr.radius * 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawProjectedLabelsAndPrompts() {
    const use3D = isUsing3D();

    // Overhead 1P / CPU tags in 3D space + Pickup [E] prompts above nearby props
    if (use3D) {
      for (const f of [game.p1, game.cpu]) {
        if (!f) continue;
        const pos = scene3d.projectToScreen(f.x, f.y - 188, f.isPlayer ? 0.08 : 0);
        if (pos.visible) {
          ctx.save();
          ctx.font = '900 14px "Noto Sans TC", sans-serif';
          ctx.textAlign = 'center';
          const tag = f.isPlayer ? '▼ 1P' : '▼ CPU';
          ctx.fillStyle = f.isPlayer ? '#fde047' : '#38bdf8';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 4;
          ctx.strokeText(tag, pos.x, pos.y);
          ctx.fillText(tag, pos.x, pos.y);
          ctx.restore();
        }
      }
    }

    // Floating [E] prompt over nearby ground props
    for (const pr of game.props) {
      if (pr.state !== 'ground') continue;
      const nearP1 = game.p1 && !game.p1.heldProp && Math.abs(pr.x - game.p1.x) <= 95;
      const def = PROP_DEFS[pr.kind];
      const pt = use3D ? scene3d.projectToScreen(pr.x, pr.y - 78, 0.2) : { x: pr.x, y: pr.y - 74, visible: true };
      if (!pt.visible) continue;
      if (nearP1 || pr.kind === 'gas' || def.type === 'heal') {
        ctx.save();
        ctx.font = nearP1 ? '900 14px "Noto Sans TC", sans-serif' : '800 11px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        const txt = nearP1 ? `[E] ${def.name}` : def.shortName;
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#0f172a';
        ctx.fillStyle = nearP1 ? '#fde047' : def.ringColor;
        ctx.strokeText(txt, pt.x, pt.y);
        ctx.fillText(txt, pt.x, pt.y);
        ctx.restore();
      }
    }
  }

  function drawHUD() {
    const p1 = game.p1;
    const cpu = game.cpu;
    if (!p1 || !cpu) return;

    const barW = 460;
    const barH = 26;
    const topY = 24;

    function drawBar(x, y, w, h, pct, trailPct, fillGrad, mirror) {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 8);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 2, w - 4, h - 4, 6);
      ctx.clip();

      const innerW = w - 4;
      ctx.fillStyle = '#fde047';
      const tw = innerW * Math.max(0, Math.min(1, trailPct));
      ctx.fillRect(mirror ? x + 2 : x + 2 + (innerW - tw), y + 2, tw, h - 4);

      ctx.fillStyle = fillGrad;
      const hw = innerW * Math.max(0, Math.min(1, pct));
      ctx.fillRect(mirror ? x + 2 : x + 2 + (innerW - hw), y + 2, hw, h - 4);
      ctx.restore();

      ctx.stroke();
      ctx.restore();
    }

    const g1 = ctx.createLinearGradient(70, topY, 70 + barW, topY);
    g1.addColorStop(0, '#ef4444');
    g1.addColorStop(0.5, '#f59e0b');
    g1.addColorStop(1, '#22c55e');
    drawBar(70, topY, barW, barH, p1.hp / p1.maxHp, p1.displayHp / p1.maxHp, g1, false);

    const g2 = ctx.createLinearGradient(W - 70 - barW, topY, W - 70, topY);
    g2.addColorStop(0, '#22c55e');
    g2.addColorStop(0.5, '#f59e0b');
    g2.addColorStop(1, '#ef4444');
    drawBar(W - 70 - barW, topY, barW, barH, cpu.hp / cpu.maxHp, cpu.displayHp / cpu.maxHp, g2, true);

    function drawSpBar(x, y, w, sp, maxSp, mirror, ready) {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeStyle = ready ? '#fde047' : '#94a3b8';
      ctx.lineWidth = ready ? 2.5 : 2;
      ctx.beginPath();
      ctx.roundRect(x, y, w, 13, 6);
      ctx.fill();
      const fw = (w - 4) * (sp / maxSp);
      ctx.fillStyle = ready ? '#f43f5e' : '#38bdf8';
      ctx.beginPath();
      ctx.roundRect(mirror ? x + 2 : x + 2 + (w - 4 - fw), y + 2, fw, 9, 4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    drawSpBar(70, topY + 32, 310, p1.sp, p1.maxSp, false, p1.sp >= 100);
    drawSpBar(W - 70 - 310, topY + 32, 310, cpu.sp, cpu.maxSp, true, cpu.sp >= 100);

    ctx.save();
    ctx.font = '900 18px "Noto Sans TC", sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#0f172a';

    ctx.textAlign = 'left';
    ctx.fillStyle = '#fef08a';
    const p1Label = `1P ${p1.spec.name}${p1.sp >= 100 ? '  ★奧義就緒 [U]' : ''}`;
    ctx.strokeText(p1Label, 72, topY + 67);
    ctx.fillText(p1Label, 72, topY + 67);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#a7f3d0';
    const cpuLabel = `CPU (${DIFF_CONFIG[selectedDiff].label}) ${cpu.spec.name}`;
    ctx.strokeText(cpuLabel, W - 72, topY + 67);
    ctx.fillText(cpuLabel, W - 72, topY + 67);

    // Clothing durability + held prop badges under names
    ctx.font = '800 12px "Noto Sans TC", sans-serif';
    ctx.lineWidth = 3;

    const p1Cloth = CLOTH_TIER_LABELS[p1.clothTier];
    const p1Held = p1.heldProp
      ? ` ｜ 持有：${PROP_DEFS[p1.heldProp.kind].shortName}(${p1.heldProp.kind === 'signshield' ? Math.max(0, Math.round(p1.heldProp.hp)) : p1.heldProp.uses}) [E]丟`
      : '';
    const p1Buff = p1.atkBuffTimer > 0 ? ' ｜ 美食ATK+20%' : '';
    const p1Sub = `${p1Cloth.label}${p1Held}${p1Buff}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = p1Cloth.color;
    ctx.strokeText(p1Sub, 72, topY + 87);
    ctx.fillText(p1Sub, 72, topY + 87);

    const cpuCloth = CLOTH_TIER_LABELS[cpu.clothTier];
    const cpuHeld = cpu.heldProp
      ? ` ｜ 持有：${PROP_DEFS[cpu.heldProp.kind].shortName}`
      : '';
    const cpuSub = `${cpuCloth.label}${cpuHeld}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = cpuCloth.color;
    ctx.strokeText(cpuSub, W - 72, topY + 87);
    ctx.fillText(cpuSub, W - 72, topY + 87);

    // Win pips
    for (let i = 0; i < roundsToWin; i++) {
      ctx.beginPath();
      ctx.arc(510 - i * 24, topY + 42, 8, 0, Math.PI * 2);
      ctx.fillStyle = i < p1.wins ? '#fde047' : 'rgba(15,23,42,0.75)';
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(W - 510 + i * 24, topY + 42, 8, 0, Math.PI * 2);
      ctx.fillStyle = i < cpu.wins ? '#38bdf8' : 'rgba(15,23,42,0.75)';
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Center Timer Box
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(W / 2 - 44, 14, 88, 62, 12);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '900 34px "Inter", sans-serif';
    ctx.fillStyle = game.timer <= 15 ? '#fb7185' : '#fef08a';
    ctx.fillText(String(Math.ceil(game.timer)).padStart(2, '0'), W / 2, 54);
    ctx.font = '800 11px "Noto Sans TC", sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(`ROUND ${game.round}`, W / 2, 70);

    // Combo Counter
    if (p1.comboCount >= 2) {
      ctx.textAlign = 'left';
      ctx.font = '900 36px "Inter", "Noto Sans TC", sans-serif';
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 6;
      ctx.strokeText(`${p1.comboCount} HITS!`, 70, 152);
      ctx.fillText(`${p1.comboCount} HITS!`, 70, 152);
    }
    if (cpu.comboCount >= 2) {
      ctx.textAlign = 'right';
      ctx.font = '900 36px "Inter", "Noto Sans TC", sans-serif';
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 6;
      ctx.strokeText(`${cpu.comboCount} HITS!`, W - 70, 152);
      ctx.fillText(`${cpu.comboCount} HITS!`, W - 70, 152);
    }
    ctx.restore();
  }

  function render(nowMs) {
    const nowSec = nowMs * 0.001;
    ctx.clearRect(0, 0, W, H);

    if (game.mode === 'title') {
      if (imgTitle && imgTitle.complete && imgTitle.naturalWidth > 0) {
        ctx.drawImage(imgTitle, 0, 0, W, H);
      } else {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, W, H);
      }
      return;
    }

    updateFighterCanvas(game.p1, nowSec);
    updateFighterCanvas(game.cpu, nowSec);

    const use3D = isUsing3D();
    if (use3D) {
      scene3d.updateAndRender(
        game,
        game.p1 ? game.p1.spriteRenderer : null,
        game.cpu ? game.cpu.spriteRenderer : null,
        game.lastDt,
        nowSec
      );
    } else {
      ctx.save();
      if (game.shake > 0) {
        ctx.translate((Math.random() - 0.5) * game.shake * 2, (Math.random() - 0.5) * game.shake * 2);
      }
      if (imgStage && imgStage.complete && imgStage.naturalWidth > 0) {
        ctx.drawImage(imgStage, 0, 0, W, H);
      } else {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(0, 0, W, H);
      }
      for (const b of ballots) {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        ctx.scale(b.scale, b.scale);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.65)';
        ctx.lineWidth = 1.5;
        ctx.fillRect(-12, -16, 24, 32);
        ctx.strokeRect(-12, -16, 24, 32);
        ctx.restore();
      }
      drawProps2D(nowSec);
      if (game.cpu) drawFighter2D(game.cpu, nowSec);
      if (game.p1) drawFighter2D(game.p1, nowSec);
      drawProjectiles2D(nowSec);
      ctx.restore();
    }

    // Super flash dim
    if (game.cutIn) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
      ctx.fillRect(0, 0, W, H);
    }

    // 2D overlay shockwaves & particles (work smoothly in both 2D & 3D)
    for (const sw of game.shockwaves) {
      const pt = use3D ? scene3d.projectToScreen(sw.x, sw.y, 0.25) : { x: sw.x, y: sw.y, visible: true };
      if (!pt.visible) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, sw.life / sw.maxLife);
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const p of game.particles) {
      const pt = use3D ? scene3d.projectToScreen(p.x, p.y, 0.2) : { x: p.x, y: p.y, visible: true };
      if (!pt.visible) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawProjectedLabelsAndPrompts();

    // Floating Damage / Callout Popups
    for (const pop of game.popups) {
      const pt = use3D ? scene3d.projectToScreen(pop.x, pop.y, 0.25) : { x: pop.x, y: pop.y, visible: true };
      if (!pt.visible) continue;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
      ctx.font = `900 ${pop.size}px "Noto Sans TC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#0f172a';
      ctx.fillStyle = pop.color;
      ctx.strokeText(pop.text, pt.x, pt.y);
      ctx.fillText(pop.text, pt.x, pt.y);
      ctx.restore();
    }

    if (game.cutIn) {
      ctx.save();
      const y = H * 0.34;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fillRect(0, y - 48, W, 96);
      ctx.fillStyle = game.cutIn.color;
      ctx.fillRect(0, y - 50, W, 5);
      ctx.fillRect(0, y + 45, W, 5);
      ctx.textAlign = 'center';
      ctx.font = '900 44px "Noto Sans TC", sans-serif';
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 6;
      ctx.strokeText(game.cutIn.move, W / 2, y + 14);
      ctx.fillText(game.cutIn.move, W / 2, y + 14);
      ctx.restore();
    }

    drawHUD();

    if (game.bannerText) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '900 76px "Noto Sans TC", "Inter", sans-serif';
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#0f172a';
      ctx.fillStyle = '#fde047';
      ctx.strokeText(game.bannerText, W / 2, H * 0.46);
      ctx.fillText(game.bannerText, W / 2, H * 0.46);
      if (game.bannerSub) {
        ctx.font = '900 28px "Noto Sans TC", sans-serif';
        ctx.lineWidth = 6;
        ctx.fillStyle = '#ffffff';
        ctx.strokeText(game.bannerSub, W / 2, H * 0.54);
        ctx.fillText(game.bannerSub, W / 2, H * 0.54);
      }
      ctx.restore();
    }
  }

  function resizeCanvas() {
    canvas.width = W;
    canvas.height = H;
    render(performance.now());
  }

  function loop(ts) {
    if (!game.lastTs) game.lastTs = ts;
    const dt = Math.min(0.04, (ts - game.lastTs) / 1000);
    game.lastTs = ts;
    update(dt);
    render(ts);
    game.rafId = requestAnimationFrame(loop);
  }

  // =========================================================================
  // 7. ROSTER UI BUILDER, INPUT & EVENT BINDINGS
  // =========================================================================
  function drawFighterPortrait(canvasEl, spec) {
    const img = document.getElementById(spec.sheetId);
    if (!img || !img.complete || img.naturalWidth <= 0) return;
    const pctx = canvasEl.getContext('2d');
    pctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
    pctx.drawImage(img, 24, 18, 192, 168, 0, 0, canvasEl.width, canvasEl.height);
  }

  function refreshAllPortraits() {
    document.querySelectorAll('canvas[data-portrait]').forEach((c) => {
      const spec = ROSTER[c.dataset.portrait];
      if (spec) drawFighterPortrait(c, spec);
    });
  }

  function selectChar(id, playSfx = true) {
    if (!ROSTER[id]) return;
    if (playSfx) SFX.click();
    selectedChar = id;
    const spec = ROSTER[id];

    document.querySelectorAll('.char-pick').forEach((btn) => {
      const bid = btn.dataset.char;
      const bspec = ROSTER[bid];
      if (bid === id) {
        btn.style.borderColor = bspec.accent;
        btn.style.backgroundColor = bspec.accent + '36';
        btn.style.boxShadow = `0 0 12px ${bspec.accent}66`;
        btn.classList.remove('border-slate-700', 'bg-slate-900', 'text-slate-300');
        btn.classList.add('text-white');
      } else {
        btn.style.borderColor = '';
        btn.style.backgroundColor = '';
        btn.style.boxShadow = '';
        btn.classList.remove('text-white');
        btn.classList.add('border-slate-700', 'bg-slate-900', 'text-slate-300');
      }
    });

    ui.charStatsBadge.textContent = `HP ${spec.hp} ・ 速度 ${spec.speed} ・ ${spec.heavyName} / ${spec.specialName}`;
    ui.charDesc.innerHTML = `<strong style="color:${spec.accentLight}">${spec.name}（${spec.title}）</strong>：${spec.desc} <span class="text-slate-400">｜ 奧義：${spec.superName}</span>`;
  }

  function buildRosterUI() {
    ui.charGrid.innerHTML = '';
    ui.helpRosterList.innerHTML = '';

    ROSTER_ORDER.forEach((id) => {
      const spec = ROSTER[id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `pick-${id}`;
      btn.dataset.char = id;
      btn.className = 'char-pick flex items-center gap-1.5 px-1.5 py-1 rounded-lg border-2 border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 transition cursor-pointer';

      const pCanvas = document.createElement('canvas');
      pCanvas.width = 48;
      pCanvas.height = 48;
      pCanvas.dataset.portrait = id;
      pCanvas.className = 'w-7 h-7 sm:w-9 sm:h-9 shrink-0 rounded bg-slate-800/90 border border-slate-700';

      const labelWrap = document.createElement('div');
      labelWrap.className = 'min-w-0 text-left';
      labelWrap.innerHTML = `<div class="text-[10px] sm:text-[11px] font-black leading-tight truncate">${spec.name}</div><div class="text-[9px] text-slate-400 truncate hidden sm:block">${spec.title}</div>`;

      btn.appendChild(pCanvas);
      btn.appendChild(labelWrap);
      btn.addEventListener('click', () => selectChar(id, true));
      ui.charGrid.appendChild(btn);

      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = `${spec.name}（${spec.title}）`;
      ui.cpuSelect.appendChild(opt);

      const row = document.createElement('div');
      row.className = 'bg-slate-900/90 border border-slate-800 rounded-lg p-2';
      row.innerHTML = `<div><strong style="color:${spec.accentLight}">${spec.name}</strong> <span class="text-[11px] text-slate-400">(HP ${spec.hp})</span></div><div class="text-[11px] text-slate-300 mt-0.5">重擊「${spec.heavyName.replace('！', '')}」・氣功「${spec.specialName.replace('！', '')}」・奧義「${spec.superName.replace('！', '')}」</div>`;
      ui.helpRosterList.appendChild(row);
    });

    ROSTER_ORDER.forEach((id) => {
      const img = document.getElementById(ROSTER[id].sheetId);
      if (img) img.addEventListener('load', refreshAllPortraits);
    });
    if (imgTitle) imgTitle.addEventListener('load', () => render(performance.now()));
    if (imgStage) imgStage.addEventListener('load', () => render(performance.now()));

    selectChar(selectedChar, false);
    refreshAllPortraits();
  }

  function mapKey(e) {
    const k = e.key.toLowerCase();
    if (k === 'a' || e.key === 'ArrowLeft') return 'left';
    if (k === 'd' || e.key === 'ArrowRight') return 'right';
    if (k === 'w' || e.key === 'ArrowUp' || e.code === 'Space') return 'up';
    if (k === 's' || e.key === 'ArrowDown') return 'down';
    if (k === 'j') return 'light';
    if (k === 'k') return 'heavy';
    if (k === 'l') return 'special';
    if (k === 'u') return 'super';
    if (k === 'e') return 'useProp';
    if (e.key === 'Shift') return 'dash';
    return null;
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'm' || e.key === 'M') {
      const m = SFX.toggleMute();
      ui.btnMute.textContent = m ? '音效：關' : '音效：開';
      return;
    }
    if ((e.key === 'p' || e.key === 'P' || e.key === 'Escape') && (game.mode === 'fighting' || game.mode === 'intro')) {
      togglePause();
      return;
    }
    if (e.key === 'Enter' && game.mode === 'title') {
      startMatch();
      return;
    }
    const action = mapKey(e);
    if (!action) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) || e.key === ' ') {
      e.preventDefault();
    }
    if (!keys[action] && action in keyPressed) keyPressed[action] = true;
    keys[action] = true;
  });

  window.addEventListener('keyup', (e) => {
    const action = mapKey(e);
    if (action) keys[action] = false;
  });

  document.querySelectorAll('#controls-bar [data-key]').forEach((btn) => {
    const action = btn.dataset.key;
    const press = (ev) => {
      ev.preventDefault();
      btn.classList.add('active');
      if (!keys[action] && action in keyPressed) keyPressed[action] = true;
      keys[action] = true;
    };
    const release = (ev) => {
      ev.preventDefault();
      btn.classList.remove('active');
      keys[action] = false;
    };
    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointerleave', release);
    btn.addEventListener('pointercancel', release);
  });

  function togglePause() {
    if (game.mode !== 'fighting' && game.mode !== 'intro') return;
    game.paused = !game.paused;
    SFX.click();
    ui.screenPause.classList.toggle('hidden', !game.paused);
    ui.btnPause.textContent = game.paused ? '繼續' : '暫停';
  }

  ui.cpuSelect.addEventListener('change', (e) => {
    SFX.click();
    selectedCpu = e.target.value;
  });

  // Stage selection
  document.querySelectorAll('.stage-pick').forEach((btn) => {
    btn.addEventListener('click', () => {
      SFX.click();
      selectedStage = btn.dataset.stage;
      document.querySelectorAll('.stage-pick').forEach((b) => {
        b.className = b.dataset.stage === selectedStage
          ? 'stage-pick px-1.5 py-1 rounded-lg text-[11px] font-black border-2 border-rose-400 bg-rose-500/20 text-rose-200 transition'
          : 'stage-pick px-1.5 py-1 rounded-lg text-[11px] font-black border-2 border-slate-700 bg-slate-800 text-slate-300 transition';
      });
      if (ui.stageDesc && STAGES[selectedStage]) {
        ui.stageDesc.textContent = STAGES[selectedStage].desc;
      }
    });
  });

  // Difficulty selection
  document.querySelectorAll('.diff-pick').forEach((btn) => {
    btn.addEventListener('click', () => {
      SFX.click();
      selectedDiff = btn.dataset.diff;
      document.querySelectorAll('.diff-pick').forEach((b) => {
        b.className = b.dataset.diff === selectedDiff
          ? 'diff-pick px-1.5 py-1 rounded-lg text-xs font-black border-2 border-sky-400 bg-sky-500/20 text-sky-200 transition'
          : 'diff-pick px-1.5 py-1 rounded-lg text-xs font-black border-2 border-slate-700 bg-slate-800 text-slate-300 transition';
      });
      ui.diffDesc.textContent = DIFF_CONFIG[selectedDiff].desc;
    });
  });

  // Rounds selection
  document.querySelectorAll('.round-pick').forEach((btn) => {
    btn.addEventListener('click', () => {
      SFX.click();
      roundsToWin = Number(btn.dataset.rounds);
      document.querySelectorAll('.round-pick').forEach((b) => {
        b.className = Number(b.dataset.rounds) === roundsToWin
          ? 'round-pick px-2 py-1 rounded-lg text-xs font-black border-2 border-emerald-400 bg-emerald-500/20 text-emerald-200 transition'
          : 'round-pick px-2 py-1 rounded-lg text-xs font-black border-2 border-slate-700 bg-slate-800 text-slate-300 transition';
      });
    });
  });

  document.getElementById('btn-start').addEventListener('click', startMatch);
  document.getElementById('btn-rematch').addEventListener('click', startMatch);
  document.getElementById('btn-pause-restart').addEventListener('click', startMatch);
  document.getElementById('btn-resume').addEventListener('click', togglePause);
  ui.btnPause.addEventListener('click', togglePause);
  ui.btnHome.addEventListener('click', returnToTitle);
  document.getElementById('btn-pause-home').addEventListener('click', returnToTitle);
  document.getElementById('btn-result-home').addEventListener('click', returnToTitle);

  ui.btnMute.addEventListener('click', () => {
    const m = SFX.toggleMute();
    ui.btnMute.textContent = m ? '音效：關' : '音效：開';
  });

  function openHelp() { SFX.click(); ui.modalHelp.classList.remove('hidden'); }
  function closeHelp() { SFX.click(); ui.modalHelp.classList.add('hidden'); }
  document.getElementById('btn-help').addEventListener('click', openHelp);
  document.getElementById('btn-title-help').addEventListener('click', openHelp);
  document.getElementById('btn-close-help').addEventListener('click', closeHelp);

  function syncVersionBadges() {
    const appBadge = document.getElementById('app-version-badge');
    const titleBadge = document.getElementById('title-version-badge');
    const helpBadge = document.getElementById('help-version-badge');
    if (appBadge) {
      appBadge.textContent = APP_VERSION;
      appBadge.title = `發佈日期：${BUILD_DATE}`;
    }
    if (titleBadge) titleBadge.textContent = `WEB ARCADE EDITION ${APP_VERSION} ・ 2D角色 × 3D六合夜市`;
    if (helpBadge) helpBadge.textContent = APP_VERSION;
  }

  window.__POLITICAL_BRAWL__ = {
    version: APP_VERSION,
    getRosterOrder: () => ROSTER_ORDER.slice(),
    getState: () => ({
      version: APP_VERSION,
      stage: selectedStage,
      is3d: isUsing3D(),
      mode: game.mode,
      round: game.round,
      p1: game.p1 ? {
        id: game.p1.spec.id, hp: game.p1.hp, maxHp: game.p1.maxHp, sp: Math.round(game.p1.sp),
        x: Math.round(game.p1.x), state: game.p1.state, invuln: +game.p1.invuln.toFixed(2),
        lightCd: +game.p1.lightCd.toFixed(2), clothTier: game.p1.clothTier, clothHp: game.p1.clothHp,
        heldProp: game.p1.heldProp ? game.p1.heldProp.kind : null
      } : null,
      cpu: game.cpu ? {
        id: game.cpu.spec.id, hp: game.cpu.hp, maxHp: game.cpu.maxHp, sp: Math.round(game.cpu.sp),
        x: Math.round(game.cpu.x), state: game.cpu.state, invuln: +game.cpu.invuln.toFixed(2),
        hitCombo: game.cpu.hitCombo, lightHitCount: game.cpu.lightHitCount,
        clothTier: game.cpu.clothTier, clothHp: game.cpu.clothHp,
        heldProp: game.cpu.heldProp ? game.cpu.heldProp.kind : null
      } : null,
      props: game.props.map(p => ({ id: p.id, kind: p.kind, x: Math.round(p.x), state: p.state })),
      stalls: scene3d ? scene3d.getStallSummary() : [],
      terrain: scene3d ? scene3d.getTerrainSummary() : [],
      popups: game.popups.map(p => p.text),
      projectiles: game.projectiles.length
    })
  };

  function boot() {
    syncVersionBadges();
    saveRecord();
    buildRosterUI();
    resizeCanvas();
    if (game.rafId) cancelAnimationFrame(game.rafId);
    game.rafId = requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resizeCanvas);
  if (document.readyState === 'complete') {
    boot();
  } else {
    window.addEventListener('load', boot);
  }
})();
