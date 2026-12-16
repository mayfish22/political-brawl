// ============================================================================
// Political Brawl v3.3.0 — Main Loop, Modes (VS CPU / Arcade / 2P),
// Smash 3D Standable Platforms, Just Guard, Air Slam, Parabolic/Burrow Shots,
// Interactive Scene Props, All 4 Destruction Systems & Balanced AI
// ============================================================================

import {
  APP_VERSION, BUILD_DATE,
  W, H, GROUND_Y, GRAVITY, CELL_W, CELL_H,
  MAX_LIGHT_CHAIN, MAX_COMBO_HITS, ACTIVE_ESCAPE_COST,
  GAME_MODES, STAGES, ROSTER_ORDER, ROSTER, DIFF_CONFIG, CLOTH_TIER_LABELS, PROP_DEFS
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
    modeHeaderBadge: document.getElementById('mode-header-badge'),
    screenTitle: document.getElementById('screen-title'),
    screenPause: document.getElementById('screen-pause'),
    screenResult: document.getElementById('screen-result'),
    modalHelp: document.getElementById('modal-help'),
    btnPause: document.getElementById('btn-pause'),
    btnHome: document.getElementById('btn-home'),
    btnMute: document.getElementById('btn-mute'),
    btnTogglePad: document.getElementById('btn-toggle-pad'),
    controlsBar: document.getElementById('controls-bar'),
    recordBadge: document.getElementById('record-badge'),
    gamepadBadge: document.getElementById('gamepad-badge'),
    charGrid: document.getElementById('char-grid'),
    charStatsBadge: document.getElementById('char-stats-badge'),
    charDesc: document.getElementById('char-desc'),
    cpuSelect: document.getElementById('cpu-select'),
    opponentLabel: document.getElementById('opponent-label'),
    diffCard: document.getElementById('diff-card'),
    roundsCard: document.getElementById('rounds-card'),
    modeDesc: document.getElementById('mode-desc'),
    stageDesc: document.getElementById('stage-desc'),
    diffDesc: document.getElementById('diff-desc'),
    p2Hint: document.getElementById('p2-controls-hint'),
    helpRosterList: document.getElementById('help-roster-list'),
    resultBadge: document.getElementById('result-badge'),
    resultTitle: document.getElementById('result-title'),
    resultSub: document.getElementById('result-sub'),
    statCombo: document.getElementById('stat-combo'),
    statDmg: document.getElementById('stat-dmg'),
    statSpecial: document.getElementById('stat-special'),
    btnRematch: document.getElementById('btn-rematch')
  };

  let selectedMode = 'vs_cpu'; // 'vs_cpu' | 'arcade' | 'vs_2p'
  let selectedChar = 'veg';
  let selectedCpu = 'random';
  let activeCpuId = 'aura';
  let selectedStage = 'liuhe3d';
  let selectedDiff = 'normal';
  let roundsToWin = 2;
  let nextPropId = 1;
  let nextProjId = 1;

  // Arcade 5-Stage Gauntlet State
  let arcadeStage = 1;
  let arcadeQueue = [];
  let arcadeCarryHpPct = 1.0;
  let arcadeCarryClothTier = 0;
  const ARCADE_DIFFS = ['easy', 'easy', 'normal', 'normal', 'hard'];

  let record = {
    wins: 0,
    losses: 0,
    bestStreak: 0,
    currentStreak: 0,
    maxCombo: 0,
    stallsBroken: 0,
    gasBlasts: 0,
    clearedChars: []
  };

  try {
    const savedV2 = localStorage.getItem('political_brawl_record_v2');
    if (savedV2) {
      const parsed = JSON.parse(savedV2) || {};
      record = {
        wins: Number(parsed.wins) || 0,
        losses: Number(parsed.losses) || 0,
        bestStreak: Number(parsed.bestStreak) || 0,
        currentStreak: Number(parsed.currentStreak) || 0,
        maxCombo: Number(parsed.maxCombo) || 0,
        stallsBroken: Number(parsed.stallsBroken) || 0,
        gasBlasts: Number(parsed.gasBlasts) || 0,
        clearedChars: Array.isArray(parsed.clearedChars) ? parsed.clearedChars : []
      };
    } else {
      const legacy = localStorage.getItem('political_brawl_record');
      if (legacy) {
        const parsed = JSON.parse(legacy) || {};
        record.wins = Number(parsed.wins) || 0;
        record.losses = Number(parsed.losses) || 0;
      }
    }
  } catch (_) {}

  function saveRecord() {
    try { localStorage.setItem('political_brawl_record_v2', JSON.stringify(record)); } catch (_) {}
    if (ui.recordBadge) {
      ui.recordBadge.textContent = `戰績 ${record.wins}勝 ${record.losses}敗｜連勝最高 ${record.bestStreak}｜👑 ${record.clearedChars.length}/10`;
    }
  }

  function is2PMode() {
    return selectedMode === 'vs_2p';
  }

  function isArcadeMode() {
    return selectedMode === 'arcade';
  }

  function activeDiff() {
    if (isArcadeMode()) {
      return ARCADE_DIFFS[Math.max(0, Math.min(4, arcadeStage - 1))];
    }
    return selectedDiff;
  }

  function isUsing3D() {
    return !!(STAGES[selectedStage] && STAGES[selectedStage].is3d && scene3d);
  }

  function getActivePlatforms() {
    if (!isUsing3D() || !STAGES[selectedStage]?.hasPlatforms) return [];
    return scene3d.getPlatforms().filter(p => p.active);
  }

  // Dual Input Buffers (1P + Local 2P, 120ms action buffer + Bluetooth Gamepad API)
  const INPUT_BUFFER_MS = 120;
  function createKeyState() {
    return {
      left: false, right: false, up: false, down: false,
      light: false, heavy: false, special: false, super: false, dash: false, useProp: false
    };
  }
  function createPressedState() {
    return {
      up: 0, down: 0, light: 0, heavy: 0, special: 0, super: 0, dash: 0, useProp: 0
    };
  }

  const keys1 = createKeyState();
  const keyPressed1 = createPressedState();
  const keys2 = createKeyState();
  const keyPressed2 = createPressedState();

  const gpKeys1 = createKeyState();
  const gpKeys2 = createKeyState();
  const gpPrev1 = createKeyState();
  const gpPrev2 = createKeyState();
  const mergedBuf1 = createKeyState();
  const mergedBuf2 = createKeyState();
  const gpStartPrev = [false, false];
  let gpSingle2PTarget = 2; // In 2P mode with 1 controller, assign controller to 2P by default

  function triggerAction(pBuf, action) {
    if (pBuf && action in pBuf) {
      pBuf[action] = Math.max(1, performance.now());
    }
  }

  function hasBuffered(pBuf, action, nowMs) {
    if (!pBuf) return false;
    const ts = pBuf[action];
    return ts > 0 && (nowMs - ts) <= INPUT_BUFFER_MS;
  }

  function consumeBuffered(pBuf, action, nowMs) {
    if (!hasBuffered(pBuf, action, nowMs)) return false;
    pBuf[action] = 0;
    return true;
  }

  function clearPressed(pBuf) {
    if (!pBuf) return;
    for (const k in pBuf) pBuf[k] = 0;
  }

  function clearAllInputs() {
    for (const k in keys1) keys1[k] = false;
    for (const k in keys2) keys2[k] = false;
    for (const k in gpKeys1) gpKeys1[k] = false;
    for (const k in gpKeys2) gpKeys2[k] = false;
    clearPressed(keyPressed1);
    clearPressed(keyPressed2);
  }

  function mergedKeys(kb, gp) {
    const out = kb === keys1 ? mergedBuf1 : mergedBuf2;
    for (const k in kb) out[k] = !!(kb[k] || (gp && gp[k]));
    return out;
  }

  function updateGamepadBadge(padCount) {
    if (!ui.gamepadBadge) return;
    if (!padCount) {
      ui.gamepadBadge.classList.add('hidden');
      return;
    }
    ui.gamepadBadge.classList.remove('hidden');
    if (padCount >= 2 && is2PMode()) {
      ui.gamepadBadge.textContent = '🎮 雙手把連線';
      ui.gamepadBadge.title = '1P 與 2P 皆已連結手把';
    } else if (is2PMode()) {
      ui.gamepadBadge.textContent = `🎮 手把→${gpSingle2PTarget}P`;
      ui.gamepadBadge.title = '點擊可切換單手把控制 1P 或 2P';
    } else {
      ui.gamepadBadge.textContent = padCount > 1 ? `🎮 手把×${padCount}` : '🎮 手把連線';
      ui.gamepadBadge.title = '藍芽/USB 手把已啟用';
    }
  }

  function readGamepadState(pad, targetKeys, targetPressed, prevKeys, startIdx) {
    if (!pad) return;
    const btn = (idx) => {
      const b = pad.buttons && pad.buttons[idx];
      return !!(b && (b.pressed || b.value > 0.5));
    };
    const ax0 = pad.axes && pad.axes.length > 0 ? pad.axes[0] : 0;
    const ax1 = pad.axes && pad.axes.length > 1 ? pad.axes[1] : 0;

    const next = {
      left: ax0 < -0.38 || btn(14),
      right: ax0 > 0.38 || btn(15),
      up: ax1 < -0.52 || btn(12),
      down: ax1 > 0.45 || btn(13),
      light: btn(2),
      heavy: btn(3),
      special: btn(1),
      super: btn(0) || btn(7),
      dash: btn(5) || btn(6),
      useProp: btn(4)
    };

    for (const k in next) {
      targetKeys[k] = next[k];
      if (next[k] && !prevKeys[k] && k in targetPressed) {
        triggerAction(targetPressed, k);
      }
      prevKeys[k] = next[k];
    }

    const startDown = btn(9);
    if (startDown && !gpStartPrev[startIdx]) {
      if (game.mode === 'fighting' || game.mode === 'intro') {
        togglePause();
      } else if (game.mode === 'title') {
        const helpOpen = ui.modalHelp && !ui.modalHelp.classList.contains('hidden');
        if (!helpOpen) startMatch();
      }
    }
    gpStartPrev[startIdx] = startDown;
  }

  function pollGamepads() {
    for (const k in gpKeys1) gpKeys1[k] = false;
    for (const k in gpKeys2) gpKeys2[k] = false;
    if (typeof navigator === 'undefined' || !navigator.getGamepads) {
      updateGamepadBadge(0);
      return;
    }
    const pads = Array.from(navigator.getGamepads()).filter(Boolean);
    updateGamepadBadge(pads.length);
    if (pads.length === 0) return;

    if (is2PMode()) {
      if (pads.length >= 2) {
        readGamepadState(pads[0], gpKeys1, keyPressed1, gpPrev1, 0);
        readGamepadState(pads[1], gpKeys2, keyPressed2, gpPrev2, 1);
      } else if (gpSingle2PTarget === 2) {
        readGamepadState(pads[0], gpKeys2, keyPressed2, gpPrev2, 0);
      } else {
        readGamepadState(pads[0], gpKeys1, keyPressed1, gpPrev1, 0);
      }
    } else {
      readGamepadState(pads[0], gpKeys1, keyPressed1, gpPrev1, 0);
    }
  }

  window.addEventListener('gamepadconnected', () => pollGamepads());
  window.addEventListener('gamepaddisconnected', () => pollGamepads());
  if (ui.gamepadBadge) {
    ui.gamepadBadge.addEventListener('click', () => {
      if (!is2PMode()) return;
      gpSingle2PTarget = gpSingle2PTarget === 2 ? 1 : 2;
      SFX.click();
      pollGamepads();
    });
  }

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
  // 2. FIGHTER FACTORY, PLATFORMS & DESTRUCTION HELPERS
  // =========================================================================
  function createFighter(specId, isPlayer, x) {
    const spec = ROSTER[specId] || ROSTER.veg;
    const sheet = document.getElementById(spec.sheetId);
    return {
      spec,
      sheet,
      spriteRenderer: new FighterSpriteRenderer(),
      isPlayer,
      x,
      y: GROUND_Y,
      vx: 0,
      vy: 0,
      facing: isPlayer ? 1 : -1,
      _worldZ: isPlayer ? 0.14 : 0.04,
      hp: spec.hp,
      maxHp: spec.hp,
      displayHp: spec.hp,
      sp: 35,
      maxSp: 100,
      clothHp: 100,
      clothTier: 0,
      atkBuffTimer: 0,
      heldProp: null,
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
      jumpsUsed: 0,
      maxJumps: 2,
      onPlatform: null,
      dropThroughTimer: 0,
      downTapTimer: 0,
      blockStartTimer: 0,
      isAirSlam: false,
      postAttackPause: 0,
      afterimages: []
    };
  }

  function isGrounded(f) {
    return f.y >= GROUND_Y - 2 || !!f.onPlatform;
  }

  function dropFromPlatform(f) {
    if (!f.onPlatform) return;
    f.dropThroughTimer = 0.24;
    f.onPlatform = null;
    f.y += 6;
    f.vy = 140;
    f.state = 'jump';
  }

  function resolveCpuId() {
    if (isArcadeMode()) {
      return arcadeQueue[Math.max(0, Math.min(arcadeQueue.length - 1, arcadeStage - 1))] || 'podium';
    }
    if (selectedCpu !== 'random' && ROSTER[selectedCpu]) {
      return selectedCpu;
    }
    const pool = ROSTER_ORDER.filter(id => id !== selectedChar);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function spawnProp(kind, x, y = GROUND_Y, onPlatform = null) {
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
      onPlatform,
      worldZ: onPlatform ? onPlatform.worldZ : 0.2,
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

    if (isArcadeMode() && arcadeStage > 1 && game.round === 1) {
      game.p1.hp = Math.max(Math.round(game.p1.maxHp * 0.35), Math.round(game.p1.maxHp * arcadeCarryHpPct));
      game.p1.displayHp = game.p1.hp;
      game.p1.clothTier = Math.max(0, Math.min(3, arcadeCarryClothTier));
    }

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
    clearAllInputs();
    game.mode = 'intro';
    game.phaseTimer = 1.6;

    if (isArcadeMode()) {
      game.bannerText = `第 ${arcadeStage}/5 關`;
      game.bannerSub = `${game.p1.spec.name} VS ${game.cpu.spec.name}（${DIFF_CONFIG[activeDiff()].label}）`;
    } else if (is2PMode()) {
      game.bannerText = `ROUND ${game.round}`;
      game.bannerSub = `1P ${game.p1.spec.name} VS 2P ${game.cpu.spec.name}`;
    } else {
      game.bannerText = `ROUND ${game.round}`;
      game.bannerSub = `${game.p1.spec.name} VS ${game.cpu.spec.name}`;
    }

    if (scene3d) {
      if (isUsing3D()) scene3d.setTheme(selectedStage);
      scene3d.resetDestruction();
    }

    // Starter props on road + one high-tier prop on center roof!
    spawnProp('stool', 235);
    spawnProp('papaya', 495);
    spawnProp('gas', 775);
    spawnProp('signshield', 1035);
    const plats = getActivePlatforms();
    const midPlat = plats.find(p => p.index === 2);
    if (midPlat) {
      spawnProp('wok', 640, midPlat.y, midPlat);
    }

    SFX.bell();
  }

  function buildArcadeQueue() {
    const pool = ROSTER_ORDER.filter(id => id !== selectedChar);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, 5);
  }

  function startMatch() {
    SFX.click();
    if (isArcadeMode()) {
      arcadeStage = 1;
      arcadeQueue = buildArcadeQueue();
      arcadeCarryHpPct = 1.0;
      arcadeCarryClothTier = 0;
      roundsToWin = 1;
    }
    beginCurrentStageMatch();
  }

  function beginCurrentStageMatch() {
    game._loopErrorLogged = false;
    game.lastTs = 0;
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
    clearAllInputs();
    if (glCanvas) glCanvas.style.display = 'none';
    ui.screenTitle.classList.remove('hidden');
    ui.screenPause.classList.add('hidden');
    ui.screenResult.classList.add('hidden');
    ui.btnPause.classList.add('hidden');
    ui.btnHome.classList.add('hidden');
    saveRecord();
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
        record.stallsBroken++;
        saveRecord();
        SFX.woodSmash();
        addPopup(ev.gameX, GROUND_Y - 210, `${ev.name} 全毀倒塌！`, '#fb923c', 24);
        if (ev.dropProp && game.props.length < 6) {
          const dropped = spawnProp(ev.dropProp, ev.gameX, GROUND_Y - 120);
          if (dropped) dropped.vy = -220;
        }
      } else if (ev.damaged) {
        SFX.woodSmash();
        addPopup(ev.gameX, GROUND_Y - 190, `${ev.name} 搖晃受損！`, '#fde047', 20);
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
    record.gasBlasts++;
    saveRecord();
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

    for (const target of [game.p1, game.cpu]) {
      if (!target || target.state === 'ko' || target.invuln > 0) continue;
      const dist = Math.hypot(target.x - x, (target.y - 80) - y);
      if (dist <= def.blastRadius) {
        const ratio = Math.max(0.55, 1 - (dist / def.blastRadius) * 0.45);
        const dmg = Math.round(def.blastDmg * ratio);
        const pushDir = target.x >= x ? 1 : -1;
        const attacker = owner || (target === game.p1 ? game.cpu : game.p1);
        applyHit(attacker, target, dmg, 440, -370, true, false, 'explosive', def.clothDmg, pushDir);
      }
    }

    const nearbyProps = game.props.filter(
      other => other && other.state === 'ground' && Math.abs(other.x - x) <= def.blastRadius * 0.85
    );
    for (const other of nearbyProps) {
      const idx = game.props.indexOf(other);
      if (idx === -1) continue;
      game.props.splice(idx, 1);
      if (other.kind === 'gas') {
        triggerGasExplosion(other.x, other.y, owner);
      } else {
        shatterProp(other);
      }
    }
  }

  function pickupOrUseProp(f) {
    if (!f || f.state === 'hit' || f.state === 'ko') return false;
    if (['light', 'heavy', 'special', 'super'].includes(f.state)) return false;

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
        onPlatform: null,
        worldZ: f._worldZ ?? 0.2,
        rot: 0,
        hitOnce: false
      };
      game.props.push(thrown);
      f.state = 'light';
      f.stateTime = 0;
      f.stateDur = 0.24;
      f.hitDealt = true;
      SFX.whoosh();
      addPopup(f.x, f.y - 170, `投擲 ${def.shortName}！`, def.ringColor, 22);
      return true;
    }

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
        ? `+${def.healHp} HP ・ ATK+20%`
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
  // 3. COMBAT SYSTEM (ANTI-INFINITE + JUST GUARD + AIR SLAM + PROJECTILES)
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
        if (f.isPlayer || is2PMode()) addPopup(f.x, f.y - 165, '氣力不足 (需 30)', '#94a3b8', 20);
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
      if (f.spec.projPattern === 'burrow') {
        SFX.burrow();
      } else {
        SFX.wave(f.spec.projStyle);
      }
      addPopup(f.x, f.y - 175, f.spec.specialName, f.spec.accentLight, 24);
      return;
    }

    if (type === 'super') {
      if (f.sp < 100) {
        if (f.isPlayer || is2PMode()) addPopup(f.x, f.y - 165, '奧義需集滿 100 氣！', '#f87171', 20);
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
      f.isAirSlam = false;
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
      f.hitDealt = false;

      if (!isGrounded(f)) {
        // Air Heavy Dive-Slam
        f.isAirSlam = true;
        f.stateDur = 0.65;
        f.vx = f.facing * 185;
        f.vy = Math.max(f.vy, 780);
        SFX.whoosh();
        addPopup(f.x, f.y - 175, '空中重砸！', '#fb923c', 22);
      } else {
        f.isAirSlam = false;
        f.stateDur = 0.52;
        f.vx = f.facing * (f.spec.heavyLunge || 210);
        if (f.spec.heavyJump) {
          f.vy = f.spec.heavyJump;
          f.onPlatform = null;
        }
        SFX.whoosh();
        const heldDef = f.heldProp ? PROP_DEFS[f.heldProp.kind] : null;
        const moveLabel = heldDef && heldDef.type === 'weapon' ? `${heldDef.shortName}重砸！` : f.spec.heavyName;
        addPopup(f.x, f.y - 170, moveLabel, f.spec.accentLight, 22);
      }
    }
  }

  function applyHit(attacker, defender, dmg, knockX, knockY, isHeavy, isSuper = false, attackType = 'light', clothDmgOverride = null, knockDirOverride = null) {
    if (!defender || defender.state === 'ko' || defender.invuln > 0) return;

    const fallbackAttacker = attacker && attacker.spec ? attacker : (defender === game.p1 ? game.cpu : game.p1);
    const hitDir = knockDirOverride !== null ? knockDirOverride : (attacker && attacker.facing) || (fallbackAttacker && fallbackAttacker.facing) || 1;
    const atkX = attacker && typeof attacker.x === 'number' ? attacker.x : (fallbackAttacker ? fallbackAttacker.x : defender.x);
    const atkSpec = (attacker && attacker.spec) || (fallbackAttacker && fallbackAttacker.spec) || { accent: '#fb923c', accentLight: '#fed7aa', particleShape: 'star' };

    const cfg = DIFF_CONFIG[activeDiff()];
    let atkMult = 1;
    if (attacker && attacker.clothTier >= 3) atkMult *= 1.12;
    if (attacker && attacker.atkBuffTimer > 0) atkMult *= 1.20;
    if (!is2PMode() && attacker && attacker.isPlayer === false && attackType !== 'explosive') {
      atkMult *= cfg.dmgMult;
    }
    const rawDmg = Math.round(dmg * atkMult);

    const hasShieldProp = defender.heldProp && defender.heldProp.kind === 'signshield';
    const isBlocking = defender.state === 'block' && isGrounded(defender) && !isSuper;

    // Just Guard (完美彈反): zero damage + SP bonus + close attacker stun!
    if (isBlocking && defender.blockStartTimer > 0) {
      defender.blockStartTimer = 0;
      defender.sp = Math.min(defender.maxSp, defender.sp + 16);
      defender.invuln = 0.28;
      SFX.parry();
      game.hitstop = 0.08;
      spawnShockwave(defender.x, defender.y - 95, '#fef08a', 175);
      spawnParticles(atkX, defender.y - 95, '#fef08a', 14, 280, 'star');
      addPopup(defender.x, defender.y - 185, '完美彈反！+16氣', '#fef08a', 26);
      if (attacker && attacker.spec && Math.abs(atkX - defender.x) < 225 && attacker.state !== 'ko') {
        attacker.vx = -hitDir * 400;
        attacker.state = 'hit';
        attacker.stateTime = 0;
        attacker.stateDur = 0.26;
      }
      return;
    }

    let finalDmg = rawDmg;

    if (isBlocking) {
      const reduction = hasShieldProp ? 0.95 : (defender.spec.blockReduction || 0.75);
      finalDmg = Math.max(hasShieldProp ? 4 : 8, Math.round(rawDmg * (1 - reduction)));
      defender.hp = Math.max(0, defender.hp - finalDmg);
      defender.vx = hitDir * knockX * 0.35;
      defender.sp = Math.min(defender.maxSp, defender.sp + 10);
      if (attacker && typeof attacker.sp === 'number') {
        const gainMult = (!is2PMode() && attacker.isPlayer === false) ? cfg.spMult : 1.0;
        attacker.sp = Math.min(attacker.maxSp, attacker.sp + 6 * gainMult);
      }
      if (defender.x <= 125 || defender.x >= W - 125) {
        if (attacker) attacker.vx -= hitDir * 210;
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
      spawnParticles((atkX + defender.x) / 2, defender.y - 95, '#38bdf8', 10, 220);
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

      if (isUsing3D() && isHeavy && scene3d.getTerrainStateAt(defender.x) === 'collapsed' && !defender.onPlatform) {
        finalDmg = Math.round(finalDmg * 1.15);
      }

      defender.hp = Math.max(0, defender.hp - finalDmg);
      defender.state = 'hit';
      defender.stateTime = 0;
      defender.stateDur = isHeavy
        ? (isSuper ? 0.44 : 0.30)
        : (defender.lightHitCount >= 2 ? 0.20 : 0.24);
      defender.vx = hitDir * knockX;
      if (knockY < 0) {
        defender.vy = knockY;
        defender.onPlatform = null;
      }

      if (defender.x <= 125 || defender.x >= W - 125) {
        if (attacker) attacker.vx = -hitDir * 240;
      }

      if (attacker && typeof attacker.sp === 'number') {
        const gainMult = (!is2PMode() && attacker.isPlayer === false) ? cfg.spMult : 1.0;
        if (!isSuper) attacker.sp = Math.min(attacker.maxSp, attacker.sp + (isHeavy ? 18 : 11) * gainMult);
        attacker.comboCount++;
        attacker.comboTimer = 1.65;
        if (attacker.isPlayer) {
          game.stats.dmgDealt += finalDmg;
          game.stats.maxCombo = Math.max(game.stats.maxCombo, attacker.comboCount);
          record.maxCombo = Math.max(record.maxCombo, attacker.comboCount);
        }
      }
      const defSpMult = (!is2PMode() && !defender.isPlayer) ? cfg.spMult : 1.0;
      defender.sp = Math.min(defender.maxSp, defender.sp + 8 * defSpMult);

      if (isUsing3D()) {
        if (isSuper) {
          damageTerrainAt(defender.x, 58);
          damageStallsAt(defender.x, 230, 62);
          scene3d.knockLanternsNear(defender.x, 260);
        } else if (isHeavy) {
          damageTerrainAt(defender.x, 26);
          damageStallsAt(defender.x, 175, 32);
          scene3d.knockLanternsNear(defender.x, 150);
        } else {
          damageStallsAt(defender.x, 125, 10);
        }
      }

      if (isSuper) {
        SFX.explosion();
        game.hitstop = 0.095;
        game.shake = 18;
        spawnShockwave(defender.x, defender.y - 90, atkSpec.accent, 190);
        spawnParticles(defender.x, defender.y - 95, atkSpec.accentLight, 24, 380, atkSpec.particleShape || 'star');
        if (isUsing3D()) scene3d.spawnExplosion3D(defender.x, defender.y - 80);
      } else if (isHeavy) {
        SFX.hitHeavy();
        game.hitstop = 0.075;
        game.shake = 10;
        spawnParticles(defender.x, defender.y - 95, atkSpec.accentLight, 18, 340, atkSpec.particleShape || 'star');
      } else {
        SFX.hitLight();
        game.hitstop = 0.042;
        game.shake = 4;
        spawnParticles(defender.x, defender.y - 95, '#fef08a', 9, 240);
      }

      addPopup(defender.x, defender.y - 160, `-${finalDmg}`, isSuper ? '#fb7185' : isHeavy ? '#fb923c' : '#fde047', isSuper ? 36 : isHeavy ? 30 : 24);

      const defaultCloth = isSuper ? 35 : isHeavy ? 18 : attackType === 'special' ? 16 : 6;
      applyClothDamage(defender, clothDmgOverride !== null ? clothDmgOverride : defaultCloth);

      // Anti-infinite protection
      if (defender.hp > 0) {
        if (attackType === 'light' && defender.lightHitCount >= MAX_LIGHT_CHAIN) {
          defender.vx = hitDir * 480;
          defender.vy = -250;
          defender.onPlatform = null;
          defender.stateDur = 0.34;
          defender.invuln = 0.62;
          if (attacker) attacker.vx = -hitDir * 220;
          defender.hitCombo = 0;
          defender.lightHitCount = 0;
          SFX.escape();
          spawnShockwave(defender.x, defender.y - 95, '#22d3ee', 155);
          addPopup(defender.x, defender.y - 195, '受身脫離！', '#22d3ee', 26);
        } else if (!isSuper && defender.hitCombo >= MAX_COMBO_HITS) {
          defender.vx = hitDir * 540;
          defender.vy = -290;
          defender.onPlatform = null;
          defender.stateDur = 0.38;
          defender.invuln = 0.68;
          if (attacker) attacker.vx = -hitDir * 280;
          defender.hitCombo = 0;
          defender.lightHitCount = 0;
          SFX.escape();
          spawnShockwave(defender.x, defender.y - 95, '#38bdf8', 180);
          addPopup(defender.x, defender.y - 195, '連段保護！', '#38bdf8', 28);
        }
      }
    }

    if (defender.hp <= 0 && game.mode === 'fighting') {
      triggerKO(fallbackAttacker || (defender === game.p1 ? game.cpu : game.p1), defender);
    }
  }

  function triggerKO(winner, loser) {
    loser.state = 'ko';
    loser.stateTime = 0;
    loser.onPlatform = null;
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
    const side = winner.isPlayer ? '1P' : (is2PMode() ? '2P' : 'CPU');
    game.bannerSub = `${side} ${winner.spec.name} 拿下第 ${game.round} 回合！`;
  }

  function spawnWaveProjectile(f, isSuper) {
    const baseSpeed = f.spec.projSpeed || 640;
    const speed = isSuper ? baseSpeed + 180 : baseSpeed;
    const bonusR = f.spec.projRadiusBonus || 0;
    const pattern = isSuper ? 'straight' : (f.spec.projPattern || 'straight');

    if (pattern === 'parabolic') {
      game.projectiles.push({
        id: nextProjId++,
        pattern: 'parabolic',
        owner: f,
        x: f.x + f.facing * 75,
        y: f.y - 108,
        vx: f.facing * speed,
        vy: f.spec.projInitVy || -430,
        gravity: f.spec.projGravity || 880,
        bouncesLeft: f.spec.projBounces || 0,
        splash: f.spec.projSplash || 0,
        worldZ: f._worldZ ?? 0.14,
        radius: 40 + bonusR,
        dmg: 98,
        isSuper: false,
        style: f.spec.projStyle,
        color: f.spec.projColor,
        glow: f.spec.projGlow,
        life: 2.8,
        hitOnce: false
      });
    } else if (pattern === 'burrow') {
      game.projectiles.push({
        id: nextProjId++,
        pattern: 'burrow',
        phase: 'burrowing',
        phaseTimer: 0.52,
        eruptProg: 0,
        owner: f,
        x: f.x + f.facing * 78,
        y: GROUND_Y - 12,
        groundY: GROUND_Y,
        vx: f.facing * (speed * 1.15),
        speed: speed * 1.15,
        worldZ: f._worldZ ?? 0.10,
        radius: 52 + bonusR,
        dmg: 108,
        isSuper: false,
        style: f.spec.projStyle,
        color: f.spec.projColor,
        glow: f.spec.projGlow,
        life: 1.8,
        hitOnce: false
      });
    } else {
      game.projectiles.push({
        id: nextProjId++,
        pattern: 'straight',
        owner: f,
        x: f.x + f.facing * 92,
        y: f.y - 92,
        vx: f.facing * speed,
        vy: 0,
        worldZ: f._worldZ ?? 0.14,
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
  }

  // =========================================================================
  // 4. REBALANCED CPU AI CONTROLLER (PLATFORM & PROP AWARE)
  // =========================================================================
  function updateAI(dt) {
    if (is2PMode()) return;
    const cpu = game.cpu;
    const p1 = game.p1;
    const diffKey = activeDiff();
    const cfg = DIFF_CONFIG[diffKey];

    if (cpu.state === 'hit' || cpu.state === 'ko' || ['light', 'heavy', 'special', 'super', 'dash'].includes(cpu.state)) {
      return;
    }

    const dx = p1.x - cpu.x;
    const dist = Math.abs(dx);
    const dir = dx >= 0 ? 1 : -1;

    const incomingProj = game.projectiles.find(
      pr => pr.owner === p1 && Math.abs(pr.x - cpu.x) < 250 && (pr.pattern === 'burrow' ? pr.phase === 'telegraph' : Math.sign(pr.vx) === -dir)
    );

    if (cpu.postAttackPause > 0) {
      game.aiIntent = 'idle';
      cpu.state = isGrounded(cpu) ? 'idle' : 'jump';
      cpu.vx *= 0.8;
      return;
    }

    game.aiTimer -= dt;
    if (game.aiTimer <= 0) {
      game.aiTimer = cfg.react * (0.78 + Math.random() * 0.5);

      if (incomingProj) {
        const r = Math.random();
        if (r < cfg.blockChance * 0.85) {
          if (cpu.state !== 'block') {
            cpu.blockStartTimer = diffKey === 'easy' ? 0 : 0.13;
          }
          game.aiIntent = 'block';
        } else if (r < cfg.blockChance + 0.32 && isGrounded(cpu)) {
          cpu.onPlatform = null;
          cpu.vy = cpu.spec.jumpVel;
          cpu.jumpsUsed = 1;
          cpu.vx = dir * cpu.spec.speed * 0.7 * cfg.moveScale;
          SFX.jump();
          game.aiIntent = 'approach';
        } else {
          game.aiIntent = 'idle';
        }
        return;
      }

      if (cpu.heldProp && cpu.heldProp.kind === 'gas') {
        cpu.facing = dir;
        pickupOrUseProp(cpu);
        return;
      }

      if (cpu.hp / cpu.maxHp < 0.65 && !cpu.heldProp && Math.random() < cfg.propChance) {
        const healProp = game.props.find(
          pr => pr.state === 'ground' && PROP_DEFS[pr.kind].type === 'heal' && Math.abs(pr.x - cpu.x) <= 300 && Math.abs(pr.y - cpu.y) <= 95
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

      if (!cpu.heldProp && Math.random() < cfg.propChance * 0.55) {
        const nearProp = game.props.find(
          pr => pr.state === 'ground' && PROP_DEFS[pr.kind].type !== 'explosive' && Math.abs(pr.x - cpu.x) <= 170 && Math.abs(pr.y - cpu.y) <= 95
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

      // Climb toward elevated 1P on Smash platforms
      if (p1.y < cpu.y - 60 && dist < 340 && Math.random() < cfg.aggro * 0.65) {
        if (isGrounded(cpu)) {
          cpu.onPlatform = null;
          cpu.vy = cpu.spec.jumpVel;
          cpu.jumpsUsed = 1;
          SFX.jump();
        } else if (cpu.jumpsUsed < 2 && cpu.vy > -120) {
          cpu.vy = cpu.spec.jumpVel * 0.92;
          cpu.jumpsUsed = 2;
          SFX.jump();
          spawnShockwave(cpu.x, cpu.y - 10, '#38bdf8', 90);
        }
        game.aiIntent = 'approach';
        return;
      }

      // React to player attacking up close
      if (['light', 'heavy', 'special', 'super'].includes(p1.state) && dist < 215 && Math.abs(p1.y - cpu.y) < 110) {
        const shieldBoost = (cpu.heldProp && cpu.heldProp.kind === 'signshield') ? 0.2 : 0;
        if (Math.random() < cfg.blockChance + shieldBoost) {
          if (cpu.state !== 'block') cpu.blockStartTimer = diffKey === 'easy' ? 0 : 0.13;
          game.aiIntent = 'block';
          return;
        }
      }

      if (cpu.sp >= 100 && dist < 560 && Math.random() < cfg.superChance) {
        startAttack(cpu, 'super');
        game.aiIntent = 'idle';
        return;
      }

      if (cpu.heldProp && PROP_DEFS[cpu.heldProp.kind].type === 'weapon' && dist > 260 && dist < 620 && Math.random() < cfg.propChance * 0.45) {
        cpu.facing = dir;
        pickupOrUseProp(cpu);
        return;
      }

      // Close range combat
      if (dist < 165 && Math.abs(p1.y - cpu.y) < 110) {
        const r = Math.random();
        if (r < cfg.aggro * 0.52 && cpu.lightCd <= 0) {
          startAttack(cpu, 'light');
        } else if (r < cfg.aggro * 0.90) {
          startAttack(cpu, 'heavy');
        } else if (r < cfg.aggro + 0.08 && cpu.sp >= 30 && Math.random() < cfg.specialChance) {
          startAttack(cpu, 'special');
        } else {
          game.aiIntent = Math.random() < 0.55 ? 'retreat' : 'idle';
        }
        return;
      }

      // Mid-to-far range (includes breathing-room pauses on Easy/Normal)
      if (Math.random() < cfg.idleSpacingChance) {
        game.aiIntent = Math.random() < 0.35 ? 'retreat' : 'idle';
        return;
      }

      if (dist >= 165 && dist < 460) {
        const r = Math.random();
        if (cpu.sp >= 30 && r < cfg.specialChance) {
          startAttack(cpu, 'special');
        } else if (r < cfg.aggro) {
          game.aiIntent = 'approach';
          if (diffKey === 'hard' && cpu.dashCd <= 0 && Math.random() < 0.35) {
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

      if (cpu.sp >= 30 && Math.random() < cfg.specialChance * 0.75) {
        startAttack(cpu, 'special');
      } else {
        game.aiIntent = Math.random() < cfg.aggro + 0.35 ? 'approach' : 'idle';
      }
    }

    const craterSlow = isUsing3D() && !cpu.onPlatform && scene3d.getTerrainStateAt(cpu.x) === 'collapsed' ? 0.84 : 1.0;
    const spd = cpu.spec.speed * cfg.moveScale * craterSlow;
    if (game.aiIntent === 'block') {
      cpu.lightSpamCount = 0;
      cpu.state = 'block';
      cpu.vx *= 0.7;
    } else if (game.aiIntent === 'move_left') {
      cpu.state = isGrounded(cpu) ? 'walk' : 'jump';
      cpu.vx = -spd;
    } else if (game.aiIntent === 'move_right') {
      cpu.state = isGrounded(cpu) ? 'walk' : 'jump';
      cpu.vx = spd;
    } else if (game.aiIntent === 'approach') {
      cpu.state = isGrounded(cpu) ? 'walk' : 'jump';
      cpu.vx = dir * spd;
    } else if (game.aiIntent === 'retreat') {
      cpu.state = isGrounded(cpu) ? 'walk' : 'jump';
      cpu.vx = -dir * spd * 0.82;
    } else {
      if (isGrounded(cpu)) cpu.state = 'idle';
      cpu.vx *= 0.78;
    }
  }

  // =========================================================================
  // 5. UPDATE LOOP
  // =========================================================================
  function damageGroundPropsInRange(attacker, reach) {
    const victims = game.props.filter(
      pr => pr && pr.state === 'ground' && Math.sign(pr.x - attacker.x) === attacker.facing && Math.abs(pr.x - attacker.x) <= reach && Math.abs(pr.y - attacker.y) < 110
    );
    for (const pr of victims) {
      const idx = game.props.indexOf(pr);
      if (idx === -1) continue;
      pr.hp -= attacker.state === 'heavy' ? 45 : 26;
      if (pr.hp <= 0) {
        game.props.splice(idx, 1);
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

  function finishAttackState(f) {
    f.state = isGrounded(f) ? 'idle' : 'jump';
    f.isAirSlam = false;
    if (!f.isPlayer && !is2PMode()) {
      f.postAttackPause = DIFF_CONFIG[activeDiff()].postAttackPause || 0;
    }
  }

  function updateFighter(f, opp, dt, ctrlKeys, ctrlPressed, nowMs = Math.max(1, performance.now())) {
    const spRate = (!f.isPlayer && !is2PMode()) ? DIFF_CONFIG[activeDiff()].spMult * 5.2 : 5.2;
    if (game.mode === 'fighting' && f.state !== 'ko') {
      f.sp = Math.min(f.maxSp, f.sp + dt * spRate);
    }

    if (f.displayHp > f.hp) {
      f.displayHp = Math.max(f.hp, f.displayHp - dt * 360);
    }

    if (f.invuln > 0) f.invuln -= dt;
    if (f.dashCd > 0) f.dashCd -= dt;
    if (f.lightCd > 0) f.lightCd -= dt;
    if (f.atkBuffTimer > 0) f.atkBuffTimer -= dt;
    if (f.dropThroughTimer > 0) f.dropThroughTimer -= dt;
    if (f.downTapTimer > 0) f.downTapTimer -= dt;
    if (f.blockStartTimer > 0) f.blockStartTimer -= dt;
    if (f.postAttackPause > 0) f.postAttackPause -= dt;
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
      if (ctrlKeys && ctrlPressed && f.hitCombo >= 2 && (consumeBuffered(ctrlPressed, 'dash', nowMs) || consumeBuffered(ctrlPressed, 'down', nowMs))) {
        triggerActiveEscape(f, opp);
        return;
      }
      if (!f.isPlayer && !is2PMode() && f.hitCombo >= 3 && !f.cpuEscapeChecked) {
        f.cpuEscapeChecked = true;
        if (Math.random() < DIFF_CONFIG[activeDiff()].escapeChance) {
          triggerActiveEscape(f, opp);
          return;
        }
      }
    }

    if (['idle', 'walk', 'block'].includes(f.state)) {
      f.facing = opp.x >= f.x ? 1 : -1;
    }

    // Human Controls (1P or Local 2P)
    if (ctrlKeys && ctrlPressed && game.mode === 'fighting' && f.state !== 'hit' && f.state !== 'ko') {
      const attacking = ['light', 'heavy', 'special', 'super', 'dash'].includes(f.state);

      if (!attacking && consumeBuffered(ctrlPressed, 'useProp', nowMs)) {
        pickupOrUseProp(f);
      } else if (!attacking && consumeBuffered(ctrlPressed, 'super', nowMs)) {
        startAttack(f, 'super');
      } else if (!attacking && consumeBuffered(ctrlPressed, 'special', nowMs)) {
        startAttack(f, 'special');
      } else if (!attacking && consumeBuffered(ctrlPressed, 'heavy', nowMs)) {
        startAttack(f, 'heavy');
      } else if (!attacking && consumeBuffered(ctrlPressed, 'light', nowMs)) {
        startAttack(f, 'light');
      } else if (!attacking && f.dashCd <= 0 && consumeBuffered(ctrlPressed, 'dash', nowMs)) {
        f.lightSpamCount = 0;
        f.state = 'dash';
        f.stateTime = 0;
        f.stateDur = 0.2;
        f.dashCd = 0.85;
        f.invuln = 0.16;
        const dashDir = ctrlKeys.left ? -1 : ctrlKeys.right ? 1 : f.facing;
        f.vx = dashDir * 760;
        SFX.dash();
        spawnParticles(f.x, f.y - 20, '#cbd5e1', 7, 160);
      } else if (!attacking) {
        // Double-tap down drops through standable Smash platforms
        if (consumeBuffered(ctrlPressed, 'down', nowMs)) {
          if (f.onPlatform && f.downTapTimer > 0) {
            dropFromPlatform(f);
            f.downTapTimer = 0;
          } else {
            f.downTapTimer = 0.28;
          }
        }

        if (ctrlKeys.down && f.onPlatform && consumeBuffered(ctrlPressed, 'up', nowMs)) {
          dropFromPlatform(f);
        } else if (ctrlKeys.down && isGrounded(f)) {
          if (f.state !== 'block') {
            f.blockStartTimer = 0.17; // Just Guard timing window
          }
          f.lightSpamCount = 0;
          f.state = 'block';
          f.vx *= 0.72;
        } else {
          let move = 0;
          if (ctrlKeys.left) move -= 1;
          if (ctrlKeys.right) move += 1;
          const craterSlow = isUsing3D() && !f.onPlatform && scene3d.getTerrainStateAt(f.x) === 'collapsed' ? 0.84 : 1.0;
          f.vx = move * f.spec.speed * craterSlow;

          if (consumeBuffered(ctrlPressed, 'up', nowMs)) {
            if (isGrounded(f)) {
              f.onPlatform = null;
              f.vy = f.spec.jumpVel;
              f.jumpsUsed = 1;
              f.state = 'jump';
              SFX.jump();
              spawnParticles(f.x, f.y, '#cbd5e1', 6, 120);
            } else if (f.jumpsUsed < f.maxJumps) {
              f.vy = f.spec.jumpVel * 0.92;
              f.jumpsUsed = 2;
              f.state = 'jump';
              SFX.jump();
              spawnShockwave(f.x, f.y - 10, '#38bdf8', 95);
              spawnParticles(f.x, f.y, '#7dd3fc', 8, 170, 'spark');
            }
          } else if (isGrounded(f)) {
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
        f.state = isGrounded(f) ? 'idle' : 'jump';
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
      if (f.stateTime >= f.stateDur) finishAttackState(f);
    } else if (f.state === 'heavy') {
      if (!f.isAirSlam) {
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
            f.hitDealt = true;
            if (isUsing3D()) {
              if (f.onPlatform) {
                damageStallsAt(f.x, 120, 26);
              } else {
                damageTerrainAt(f.x + f.facing * 95, 22);
                damageStallsAt(f.x + f.facing * 95, 160, 18);
              }
            }
          }
        }
        if (f.stateTime >= f.stateDur) finishAttackState(f);
      }
    } else if (f.state === 'special' || f.state === 'super') {
      f.vx *= 0.8;
      const fireAt = f.state === 'super' ? 0.28 : 0.22;
      if (!f.hitDealt && f.stateTime >= fireAt) {
        f.hitDealt = true;
        spawnWaveProjectile(f, f.state === 'super');
      }
      if (f.stateTime >= f.stateDur) finishAttackState(f);
    } else if (f.state === 'hit') {
      f.vx *= 0.9;
      if (f.stateTime >= f.stateDur && isGrounded(f)) {
        f.state = 'idle';
        f.invuln = Math.max(f.invuln, 0.14);
        if (!f.isPlayer && !is2PMode()) game.aiTimer = 0.04;
      }
    } else if (f.state === 'ko') {
      f.vx *= 0.93;
    }

    // Physics integration & Smash Bros platform collisions
    const prevY = f.y;
    f.x += f.vx * dt;
    f.vy += GRAVITY * dt;
    f.y += f.vy * dt;

    const plats = getActivePlatforms();
    if (f.onPlatform) {
      const stillActive = plats.find(p => p.index === f.onPlatform.index);
      if (!stillActive) {
        f.onPlatform = null;
        f.vy = -120;
        f.state = f.state === 'ko' ? 'ko' : 'jump';
        addPopup(f.x, f.y - 170, '平台塌陷！', '#fb923c', 22);
      } else if (f.x < stillActive.xMin || f.x > stillActive.xMax) {
        f.onPlatform = null;
        if (f.state === 'walk' || f.state === 'idle' || f.state === 'block') f.state = 'jump';
      } else if (f.y >= stillActive.y && f.dropThroughTimer <= 0) {
        f.y = stillActive.y;
        f.vy = 0;
        f.onPlatform = stillActive;
        f.jumpsUsed = 0;
        if (f.state === 'jump') f.state = 'idle';
      }
    } else if (f.vy >= 0 && f.dropThroughTimer <= 0 && f.state !== 'ko') {
      let bestPlat = null;
      for (const p of plats) {
        if (f.x >= p.xMin && f.x <= p.xMax && prevY <= p.y + 14 && f.y >= p.y) {
          if (!bestPlat || p.y < bestPlat.y) bestPlat = p;
        }
      }
      if (bestPlat) {
        if (f.vy > 320) spawnParticles(f.x, bestPlat.y, '#fde047', 7, 140);
        f.y = bestPlat.y;
        f.vy = 0;
        f.onPlatform = bestPlat;
        f.jumpsUsed = 0;
        if (f.state === 'jump') f.state = 'idle';
      }
    }

    if (f.y >= GROUND_Y) {
      if (f.vy > 320) spawnParticles(f.x, GROUND_Y, '#cbd5e1', 7, 140);
      f.y = GROUND_Y;
      f.vy = 0;
      f.onPlatform = null;
      f.jumpsUsed = 0;
      if (f.state === 'jump') f.state = 'idle';
    }

    // Resolve Air Heavy Slam impact upon landing on road or stall platform
    if (f.isAirSlam && isGrounded(f)) {
      f.isAirSlam = false;
      f.hitDealt = true;
      SFX.slam();
      game.shake = 15;
      game.hitstop = 0.055;
      spawnShockwave(f.x, f.y, '#fb923c', 175);
      spawnParticles(f.x, f.y - 15, '#fb923c', 18, 320, 'spark');
      if (isUsing3D()) {
        if (f.onPlatform) {
          damageStallsAt(f.x, 125, 58);
        } else {
          damageTerrainAt(f.x, 48);
          damageStallsAt(f.x, 150, 28);
        }
      }
      const toBreak = game.props.filter(
        pr => pr && pr.state === 'ground' && Math.abs(pr.x - f.x) <= 145 && Math.abs(pr.y - f.y) < 95
      );
      for (const pr of toBreak) {
        const idx = game.props.indexOf(pr);
        if (idx === -1) continue;
        game.props.splice(idx, 1);
        if (pr.kind === 'gas') triggerGasExplosion(pr.x, pr.y, f);
        else shatterProp(pr, '震碎物件！');
      }
      if (Math.abs(opp.x - f.x) <= 165 && Math.abs(opp.y - f.y) <= 115) {
        const slamDir = opp.x >= f.x ? 1 : -1;
        applyHit(f, opp, Math.round((f.spec.heavyDmg || 118) * 1.05), 370, -340, true, false, 'heavy', null, slamDir);
      }
      finishAttackState(f);
    }

    f.x = Math.max(85, Math.min(W - 85, f.x));

    for (let i = f.afterimages.length - 1; i >= 0; i--) {
      f.afterimages[i].life -= dt;
      if (f.afterimages[i].life <= 0) f.afterimages.splice(i, 1);
    }
  }

  function updateProps(dt) {
    const plats = getActivePlatforms();
    for (let i = game.props.length - 1; i >= 0; i--) {
      if (i >= game.props.length) continue;
      const pr = game.props[i];
      if (!pr) continue;
      const def = PROP_DEFS[pr.kind];

      if (pr.state === 'thrown') {
        const prevY = pr.y;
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
            i = Math.min(i, game.props.length);
          } else {
            if (pr.kind === 'wok' || pr.kind === 'signshield') SFX.metalClang(); else SFX.woodSmash();
            applyHit(pr.owner, target, def.throwDmg, 360, -240, true, false, 'heavy', def.clothDmg);
            shatterProp(pr);
          }
          continue;
        }

        // Thrown prop hitting platform roof or road
        let landedPlat = null;
        if (pr.vy >= 0) {
          for (const p of plats) {
            if (pr.x >= p.xMin && pr.x <= p.xMax && prevY <= p.y + 12 && pr.y >= p.y) {
              landedPlat = p;
              break;
            }
          }
        }
        if (landedPlat || pr.y >= GROUND_Y) {
          pr.y = landedPlat ? landedPlat.y : GROUND_Y;
          pr.onPlatform = landedPlat || null;
          if (pr.kind === 'gas') {
            game.props.splice(i, 1);
            triggerGasExplosion(pr.x, pr.y, pr.owner);
            i = Math.min(i, game.props.length);
            continue;
          }
          if (landedPlat) damageStallsAt(pr.x, 120, 26);
          else {
            damageTerrainAt(pr.x, 20);
            damageStallsAt(pr.x, 150, 22);
          }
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
      } else {
        // Grounded / dropped prop platform support check
        if (pr.onPlatform) {
          const active = plats.find(p => p.index === pr.onPlatform.index);
          if (!active) {
            pr.onPlatform = null;
            pr.worldZ = 0.2;
            pr.vy = 90;
          }
        }
        if (!pr.onPlatform && pr.y < GROUND_Y) {
          const prevY = pr.y;
          pr.vy += GRAVITY * 0.7 * dt;
          pr.y += pr.vy * dt;
          for (const p of plats) {
            if (pr.x >= p.xMin && pr.x <= p.xMax && prevY <= p.y + 14 && pr.y >= p.y && pr.vy >= 0) {
              pr.y = p.y;
              pr.vy = 0;
              pr.onPlatform = p;
              pr.worldZ = p.worldZ;
              break;
            }
          }
          if (!pr.onPlatform && pr.y >= GROUND_Y) {
            pr.y = GROUND_Y;
            pr.vy = 0;
            pr.worldZ = 0.2;
          }
        }
      }
    }
  }

  function updateProjectiles(dt) {
    const plats = getActivePlatforms();

    for (let i = game.projectiles.length - 1; i >= 0; i--) {
      const pr = game.projectiles[i];
      pr.life -= dt;
      const target = pr.owner === game.p1 ? game.cpu : game.p1;

      if (pr.pattern === 'burrow') {
        pr.phaseTimer -= dt;
        if (pr.phase === 'burrowing') {
          const distToTarget = target ? Math.abs(target.x - pr.x) : 999;
          const steerDir = target ? Math.sign(target.x - pr.x) : Math.sign(pr.vx);
          if (steerDir !== 0 && distToTarget > 20) {
            pr.vx = steerDir * pr.speed;
          }
          pr.x += pr.vx * dt;
          if (Math.random() < 0.75) {
            spawnParticles(pr.x, GROUND_Y - 10, pr.color, 3, 180, 'spark');
          }
          if (Math.random() < 0.25) damageTerrainAt(pr.x, 4);

          if (distToTarget <= 36 || pr.phaseTimer <= 0 || pr.x < 100 || pr.x > W - 100) {
            pr.phase = 'telegraph';
            pr.phaseTimer = 0.24;
            pr.vx = 0;
            addPopup(pr.x, GROUND_Y - 68, '！地面異動', pr.glow, 18);
          }
        } else if (pr.phase === 'telegraph') {
          if (pr.phaseTimer <= 0) {
            pr.phase = 'erupting';
            pr.phaseTimer = 0.36;
            pr.eruptProg = 0;
            SFX.erupt();
            game.shake = 11;
            damageTerrainAt(pr.x, 34);
            damageStallsAt(pr.x, 145, 32);
            spawnShockwave(pr.x, GROUND_Y - 12, pr.color, 130);
            spawnParticles(pr.x, GROUND_Y - 30, pr.glow, 20, 380, 'star');
          }
        } else if (pr.phase === 'erupting') {
          pr.eruptProg = 1 - Math.max(0, pr.phaseTimer / 0.36);
          if (!pr.hitOnce && target && Math.abs(target.x - pr.x) <= pr.radius + 18 && target.y >= GROUND_Y - 235) {
            pr.hitOnce = true;
            if (target.state === 'block' && target.blockStartTimer > 0) {
              target.blockStartTimer = 0;
              target.sp = Math.min(target.maxSp, target.sp + 16);
              target.invuln = 0.28;
              SFX.parry();
              spawnShockwave(target.x, target.y - 95, '#fef08a', 165);
              addPopup(target.x, target.y - 185, '完美彈反！+16氣', '#fef08a', 26);
            } else {
              const pushDir = target.x >= pr.x ? 1 : -1;
              const realOwner = pr.owner && pr.owner.spec ? pr.owner : (target === game.p1 ? game.cpu : game.p1);
              applyHit(realOwner, target, pr.dmg, 210, -470, true, false, 'special', null, pushDir);
            }
          }
          if (pr.phaseTimer <= 0) {
            game.projectiles.splice(i, 1);
            continue;
          }
        }
        if (pr.life <= 0) game.projectiles.splice(i, 1);
        continue;
      }

      // Straight or Parabolic Projectile Movement
      const prevY = pr.y;
      pr.x += pr.vx * dt;
      if (pr.pattern === 'parabolic') {
        pr.vy += pr.gravity * dt;
        pr.y += pr.vy * dt;
      }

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

      // Check collision with ground props / gas
      for (let pi = game.props.length - 1; pi >= 0; pi--) {
        if (pi >= game.props.length) continue;
        const prop = game.props[pi];
        if (!prop || prop.state !== 'ground') continue;
        if (Math.abs(pr.x - prop.x) < pr.radius + 34 && Math.abs(pr.y - (prop.y - 40)) < pr.radius + 45) {
          prop.hp -= pr.isSuper ? 70 : 40;
          if (prop.hp <= 0) {
            game.props.splice(pi, 1);
            if (prop.kind === 'gas') {
              triggerGasExplosion(prop.x, prop.y, pr.owner);
              pi = Math.min(pi, game.props.length);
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

      // Fighter collision + Just-Guard Projectile Reflect
      if (target && !pr.hitOnce && Math.abs(pr.x - target.x) < pr.radius + 42 && Math.abs(pr.y - (target.y - 90)) < pr.radius + 70) {
        if (!pr.isSuper && target.state === 'block' && target.blockStartTimer > 0) {
          target.blockStartTimer = 0;
          target.sp = Math.min(target.maxSp, target.sp + 14);
          pr.owner = target;
          pr.vx = -pr.vx * 1.15;
          if (pr.pattern === 'parabolic') pr.vy = -Math.abs(pr.vy || 280);
          pr.life = 1.6;
          SFX.parry();
          game.hitstop = 0.06;
          spawnShockwave(target.x, target.y - 95, '#fef08a', 155);
          addPopup(target.x, target.y - 185, '完美彈反！反彈！', '#fef08a', 24);
          continue;
        }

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

      // Parabolic surface bounce or splash explosion
      if (pr.pattern === 'parabolic' && pr.vy > 0) {
        let hitPlat = null;
        for (const p of plats) {
          if (pr.x >= p.xMin && pr.x <= p.xMax && prevY <= p.y + 12 && pr.y >= p.y) {
            hitPlat = p;
            break;
          }
        }
        const hitGround = pr.y >= GROUND_Y - 10;
        if (hitPlat || hitGround) {
          const surfaceY = hitPlat ? hitPlat.y : GROUND_Y;
          if (pr.splash > 0) {
            // Rocket parabolic splash blast!
            SFX.explosion();
            game.shake = 12;
            spawnShockwave(pr.x, surfaceY - 14, pr.color, pr.splash);
            spawnParticles(pr.x, surfaceY - 22, pr.glow, 18, 320, 'star');
            if (isUsing3D()) scene3d.spawnExplosion3D(pr.x, surfaceY - 14);
            if (hitPlat) damageStallsAt(pr.x, 120, 38);
            else {
              damageTerrainAt(pr.x, 38);
              damageStallsAt(pr.x, 150, 24);
            }
            if (target && Math.hypot(target.x - pr.x, (target.y - 60) - surfaceY) <= pr.splash) {
              const pushDir = target.x >= pr.x ? 1 : -1;
              const realOwner = pr.owner && pr.owner.spec ? pr.owner : (target === game.p1 ? game.cpu : game.p1);
              applyHit(realOwner, target, Math.round(pr.dmg * 0.8), 310, -240, true, false, 'special', null, pushDir);
            }
            game.projectiles.splice(i, 1);
            continue;
          } else if (pr.bouncesLeft > 0) {
            pr.bouncesLeft--;
            pr.y = surfaceY - 14;
            pr.vy = -Math.abs(pr.vy) * 0.72;
            SFX.block();
            spawnParticles(pr.x, surfaceY - 8, pr.glow, 8, 180, 'spark');
            if (hitPlat) damageStallsAt(pr.x, 90, 14);
            else damageTerrainAt(pr.x, 12);
          } else {
            spawnParticles(pr.x, surfaceY - 8, pr.glow, 10, 200, 'paper');
            game.projectiles.splice(i, 1);
            continue;
          }
        }
      }

      if (pr.life <= 0 || pr.x < -120 || pr.x > W + 120) {
        game.projectiles.splice(i, 1);
      }
    }

    // Projectile clash (straight/parabolic)
    if (game.projectiles.length >= 2) {
      for (let i = 0; i < game.projectiles.length; i++) {
        for (let j = i + 1; j < game.projectiles.length; j++) {
          const a = game.projectiles[i], b = game.projectiles[j];
          if (a.owner !== b.owner && a.pattern !== 'burrow' && b.pattern !== 'burrow' && Math.hypot(a.x - b.x, a.y - b.y) < a.radius + b.radius) {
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
    pollGamepads();

    for (const b of ballots) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += b.vrot * dt;
      if (b.y > H + 30) { b.y = -30; b.x = Math.random() * W; }
      if (b.x < -30) b.x = W + 30;
      if (b.x > W + 30) b.x = -30;
    }

    if (game.mode === 'title' || game.paused) {
      clearPressed(keyPressed1);
      clearPressed(keyPressed2);
      return;
    }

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
      updateFighter(game.p1, game.cpu, dt, null, null);
      updateFighter(game.cpu, game.p1, dt, null, null);
      clearPressed(keyPressed1);
      clearPressed(keyPressed2);
      return;
    }

    if (game.mode === 'fighting') {
      const nowMs = Math.max(1, performance.now());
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

      game.propSpawnTimer -= dt;
      if (game.propSpawnTimer <= 0) {
        game.propSpawnTimer = 11.0;
        if (game.props.length < 5) {
          const kinds = ['stool', 'wok', 'signshield', 'papaya', 'snack', 'gas'];
          const kind = kinds[Math.floor(Math.random() * kinds.length)];
          const rx = 200 + Math.random() * (W - 400);
          const pr = spawnProp(kind, rx, GROUND_Y - 240);
          if (pr) {
            pr.vy = 120;
            addPopup(rx, GROUND_Y - 210, `空投 ${PROP_DEFS[kind].shortName}！`, PROP_DEFS[kind].ringColor, 20);
          }
        }
      }

      if (!is2PMode()) {
        updateAI(dt);
        updateFighter(game.p1, game.cpu, dt, mergedKeys(keys1, gpKeys1), keyPressed1, nowMs);
        updateFighter(game.cpu, game.p1, dt, null, null, nowMs);
      } else {
        updateFighter(game.p1, game.cpu, dt, mergedKeys(keys1, gpKeys1), keyPressed1, nowMs);
        updateFighter(game.cpu, game.p1, dt, mergedKeys(keys2, gpKeys2), keyPressed2, nowMs);
      }

      const sep = game.cpu.x - game.p1.x;
      const minSep = 84;
      if (Math.abs(sep) < minSep && Math.abs(game.cpu.y - game.p1.y) < 85) {
        const push = (minSep - Math.abs(sep)) * 0.5;
        const dir = sep >= 0 ? 1 : -1;
        game.p1.x = Math.max(85, game.p1.x - dir * push);
        game.cpu.x = Math.min(W - 85, game.cpu.x + dir * push);
      }

      updateProps(dt);
      updateProjectiles(dt);
    } else if (game.mode === 'round_end') {
      updateFighter(game.p1, game.cpu, dt, null, null);
      updateFighter(game.cpu, game.p1, dt, null, null);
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
  }

  function finishMatch() {
    game.mode = 'match_over';
    const playerWon = game.p1.wins >= roundsToWin;

    if (is2PMode()) {
      ui.resultBadge.textContent = playerWon ? '1P VICTORY' : '2P VICTORY';
      ui.resultBadge.className = 'inline-block px-3 py-1 rounded-full text-xs font-black bg-amber-400 text-amber-950 mb-2';
      ui.resultTitle.textContent = playerWon ? `1P ${game.p1.spec.name} 獲勝！` : `2P ${game.cpu.spec.name} 獲勝！`;
      ui.resultSub.textContent = `同鍵盤雙人對決結束（${STAGES[selectedStage].shortName}）！`;
      if (ui.btnRematch) ui.btnRematch.textContent = '再戰一場！';
    } else if (isArcadeMode()) {
      if (playerWon) {
        record.wins++;
        record.currentStreak++;
        record.bestStreak = Math.max(record.bestStreak, record.currentStreak);

        if (arcadeStage < 5) {
          arcadeCarryHpPct = Math.min(1.0, (game.p1.hp / game.p1.maxHp) + 0.35);
          arcadeCarryClothTier = Math.max(0, game.p1.clothTier - 1);
          saveRecord();
          ui.resultBadge.textContent = `STAGE ${arcadeStage}/5 CLEAR`;
          ui.resultBadge.className = 'inline-block px-3 py-1 rounded-full text-xs font-black bg-emerald-400 text-emerald-950 mb-2';
          ui.resultTitle.textContent = `第 ${arcadeStage} 關過關！`;
          ui.resultSub.textContent = `${game.p1.spec.name} 擊敗 ${game.cpu.spec.name}！下關回復 35% 血量並迎戰更強對手！`;
          if (ui.btnRematch) ui.btnRematch.textContent = `挑戰第 ${arcadeStage + 1}/5 關 ▶`;
        } else {
          if (!record.clearedChars.includes(game.p1.spec.id)) {
            record.clearedChars.push(game.p1.spec.id);
          }
          saveRecord();
          buildRosterUI();
          ui.resultBadge.textContent = 'CHAMPION 🏆';
          ui.resultBadge.className = 'inline-block px-3 py-1 rounded-full text-xs font-black bg-amber-400 text-amber-950 mb-2';
          ui.resultTitle.textContent = '五關連勝大制霸！';
          ui.resultSub.textContent = `${game.p1.spec.name} 完成連勝挑戰，獲得角色專屬通關皇冠 👑！`;
          if (ui.btnRematch) ui.btnRematch.textContent = '重新挑戰 5 關！';
        }
      } else {
        record.losses++;
        record.currentStreak = 0;
        saveRecord();
        ui.resultBadge.textContent = `STOPPED AT STAGE ${arcadeStage}`;
        ui.resultBadge.className = 'inline-block px-3 py-1 rounded-full text-xs font-black bg-rose-500 text-white mb-2';
        ui.resultTitle.textContent = `止步第 ${arcadeStage} 關！`;
        ui.resultSub.textContent = `${game.cpu.spec.name} 守關成功，重整陣腳再戰五關挑戰！`;
        if (ui.btnRematch) ui.btnRematch.textContent = '從第 1 關重來！';
      }
    } else {
      if (playerWon) {
        record.wins++;
        record.currentStreak++;
        record.bestStreak = Math.max(record.bestStreak, record.currentStreak);
      } else {
        record.losses++;
        record.currentStreak = 0;
      }
      saveRecord();

      ui.resultBadge.textContent = playerWon ? 'VICTORY' : 'DEFEAT';
      ui.resultBadge.className = playerWon
        ? 'inline-block px-3 py-1 rounded-full text-xs font-black bg-amber-400 text-amber-950 mb-2'
        : 'inline-block px-3 py-1 rounded-full text-xs font-black bg-rose-500 text-white mb-2';
      ui.resultTitle.textContent = playerWon ? '大獲全勝！高票當選！' : '惜敗！下次再戰！';
      ui.resultSub.textContent = playerWon
        ? `${game.p1.spec.name} 擊敗 ${game.cpu.spec.name}（${DIFF_CONFIG[activeDiff()].label} AI），稱霸${STAGES[selectedStage].shortName}！`
        : `${game.cpu.spec.name}（${DIFF_CONFIG[activeDiff()].label} AI）暫居上風，再來一場翻盤吧！`;
      if (ui.btnRematch) ui.btnRematch.textContent = '再戰一場！';
    }

    ui.statCombo.textContent = `${game.stats.maxCombo} HITS`;
    ui.statDmg.textContent = `${game.stats.dmgDealt}`;
    ui.statSpecial.textContent = `${game.stats.specialsUsed}`;
    ui.screenResult.classList.remove('hidden');
  }

  // =========================================================================
  // 6. RENDERING (3D NIGHT MARKET / LEGISLATURE + 2D HUD / FALLBACK)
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
      const parryFlash = f.blockStartTimer > 0;
      ctx.save();
      ctx.strokeStyle = parryFlash ? '#fef08a' : (f.heldProp && f.heldProp.kind === 'signshield' ? '#22d3ee' : '#38bdf8');
      ctx.fillStyle = parryFlash ? 'rgba(254, 240, 138, 0.35)' : 'rgba(56, 189, 248, 0.25)';
      ctx.lineWidth = parryFlash ? 7 : 5;
      ctx.beginPath();
      ctx.ellipse(f.x + f.facing * 42, f.y - 92, 28, 80, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.font = '900 13px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    const tag = f.isPlayer ? '▼ 1P' : (is2PMode() ? '▼ 2P' : '▼ CPU');
    ctx.fillStyle = f.isPlayer ? '#fde047' : '#38bdf8';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.strokeText(tag, f.x, f.y - 192);
    ctx.fillText(tag, f.x, f.y - 192);
    ctx.restore();
  }

  function drawProps2D() {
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

  function drawProjectiles2D() {
    for (const pr of game.projectiles) {
      ctx.save();
      if (pr.pattern === 'burrow') {
        if (pr.phase === 'burrowing') {
          ctx.fillStyle = pr.color;
          ctx.beginPath();
          ctx.ellipse(pr.x, GROUND_Y - 6, 36, 14, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (pr.phase === 'telegraph') {
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.ellipse(pr.x, GROUND_Y - 4, 48, 16, 0, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          const h = 230 * (0.2 + 0.8 * (pr.eruptProg || 1));
          const grad = ctx.createLinearGradient(pr.x, GROUND_Y - h, pr.x, GROUND_Y);
          grad.addColorStop(0, pr.glow);
          grad.addColorStop(1, pr.color);
          ctx.fillStyle = grad;
          ctx.fillRect(pr.x - 42, GROUND_Y - h, 84, h);
        }
      } else {
        ctx.translate(pr.x, pr.y);
        if (pr.pattern === 'parabolic') {
          ctx.rotate(Math.atan2(pr.vy, pr.vx));
        }
        const grad = ctx.createRadialGradient(0, 0, 6, 0, 0, pr.radius * 1.4);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.5, pr.glow);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, pr.radius * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawProjectedLabelsAndPrompts() {
    const use3D = isUsing3D();

    if (use3D) {
      for (const f of [game.p1, game.cpu]) {
        if (!f) continue;
        const pos = scene3d.projectToScreen(f.x, f.y - 188, f._worldZ ?? 0.05);
        if (pos.visible) {
          ctx.save();
          ctx.font = '900 14px "Noto Sans TC", sans-serif';
          ctx.textAlign = 'center';
          const tag = f.isPlayer ? '▼ 1P' : (is2PMode() ? '▼ 2P' : '▼ CPU');
          ctx.fillStyle = f.isPlayer ? '#fde047' : '#38bdf8';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 4;
          ctx.strokeText(tag, pos.x, pos.y);
          ctx.fillText(tag, pos.x, pos.y);
          ctx.restore();
        }
      }
    }

    for (const pr of game.props) {
      if (pr.state !== 'ground') continue;
      const nearP1 = game.p1 && !game.p1.heldProp && Math.abs(pr.x - game.p1.x) <= 95 && Math.abs(pr.y - game.p1.y) <= 95;
      const nearP2 = is2PMode() && game.cpu && !game.cpu.heldProp && Math.abs(pr.x - game.cpu.x) <= 95 && Math.abs(pr.y - game.cpu.y) <= 95;
      const nearAny = nearP1 || nearP2;
      const def = PROP_DEFS[pr.kind];
      const pt = use3D ? scene3d.projectToScreen(pr.x, pr.y - 78, pr.worldZ ?? 0.2) : { x: pr.x, y: pr.y - 74, visible: true };
      if (!pt.visible) continue;
      if (nearAny || pr.kind === 'gas' || def.type === 'heal') {
        ctx.save();
        ctx.font = nearAny ? '900 14px "Noto Sans TC", sans-serif' : '800 11px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        const keyHint = nearP2 && !nearP1 ? '[O]' : '[E]';
        const txt = nearAny ? `${keyHint} ${def.name}` : def.shortName;
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#0f172a';
        ctx.fillStyle = nearAny ? '#fde047' : def.ringColor;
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
    const superHint1 = is2PMode() ? '[T]' : '[U]';
    const p1Label = `1P ${p1.spec.name}${p1.sp >= 100 ? ` ★奧義就緒 ${superHint1}` : ''}`;
    ctx.strokeText(p1Label, 72, topY + 67);
    ctx.fillText(p1Label, 72, topY + 67);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#a7f3d0';
    const cpuLabel = is2PMode()
      ? `2P ${cpu.spec.name}${cpu.sp >= 100 ? ' ★奧義就緒 [U]' : ''}`
      : `CPU (${DIFF_CONFIG[activeDiff()].label}) ${cpu.spec.name}`;
    ctx.strokeText(cpuLabel, W - 72, topY + 67);
    ctx.fillText(cpuLabel, W - 72, topY + 67);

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
    const cpuHeld = cpu.heldProp ? ` ｜ 持有：${PROP_DEFS[cpu.heldProp.kind].shortName}` : '';
    const cpuSub = `${cpuCloth.label}${cpuHeld}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = cpuCloth.color;
    ctx.strokeText(cpuSub, W - 72, topY + 87);
    ctx.fillText(cpuSub, W - 72, topY + 87);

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

    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(W / 2 - 48, 14, 96, 62, 12);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '900 34px "Inter", sans-serif';
    ctx.fillStyle = game.timer <= 15 ? '#fb7185' : '#fef08a';
    ctx.fillText(String(Math.ceil(game.timer)).padStart(2, '0'), W / 2, 54);
    ctx.font = '800 11px "Noto Sans TC", sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(isArcadeMode() ? `第 ${arcadeStage}/5 關` : `ROUND ${game.round}`, W / 2, 70);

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
      drawProps2D();
      if (game.cpu) drawFighter2D(game.cpu, nowSec);
      if (game.p1) drawFighter2D(game.p1, nowSec);
      drawProjectiles2D();
      ctx.restore();
    }

    if (game.cutIn) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
      ctx.fillRect(0, 0, W, H);
    }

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
    game.rafId = requestAnimationFrame(loop);
    if (!game.lastTs) game.lastTs = ts;
    const dt = Math.min(0.04, (ts - game.lastTs) / 1000);
    game.lastTs = ts;
    try {
      update(dt);
      render(ts);
    } catch (err) {
      if (!game._loopErrorLogged) {
        game._loopErrorLogged = true;
        console.error('[political-brawl] frame error, auto-paused:', err);
      }
      if ((game.mode === 'fighting' || game.mode === 'intro') && !game.paused) {
        game.paused = true;
        ui.screenPause.classList.remove('hidden');
        ui.btnPause.textContent = '繼續';
      }
    }
  }

  // =========================================================================
  // 7. ROSTER UI BUILDER, DUAL-KEYBOARD INPUT & MODE BINDINGS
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

    ui.charStatsBadge.textContent = `HP ${spec.hp} ・ 氣功[${spec.projLabel}] ・ ${spec.heavyName} / ${spec.specialName}`;
    ui.charDesc.innerHTML = `<strong style="color:${spec.accentLight}">${spec.name}（${spec.title}）</strong>：${spec.desc} <span class="text-slate-400">｜ 奧義：${spec.superName}</span>`;
  }

  function buildRosterUI() {
    ui.charGrid.innerHTML = '';
    ui.helpRosterList.innerHTML = '';

    // Rebuild cpuSelect cleanly keeping 'random' option
    const prevCpu = ui.cpuSelect.value || 'random';
    ui.cpuSelect.innerHTML = '<option value="random">🎲 隨機挑選對手</option>';

    ROSTER_ORDER.forEach((id) => {
      const spec = ROSTER[id];
      const crowned = record.clearedChars.includes(id);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `pick-${id}`;
      btn.dataset.char = id;
      btn.className = 'char-pick relative flex items-center gap-1.5 px-1.5 py-1 rounded-lg border-2 border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 transition cursor-pointer';

      const pCanvas = document.createElement('canvas');
      pCanvas.width = 48;
      pCanvas.height = 48;
      pCanvas.dataset.portrait = id;
      pCanvas.className = 'w-7 h-7 sm:w-8 sm:h-8 shrink-0 rounded bg-slate-800/90 border border-slate-700';

      const labelWrap = document.createElement('div');
      labelWrap.className = 'min-w-0 text-left';
      labelWrap.innerHTML = `<div class="text-[10px] sm:text-[11px] font-black leading-tight truncate">${spec.name}</div><div class="text-[9px] text-slate-400 truncate hidden sm:block">${spec.projLabel}</div>`;

      btn.appendChild(pCanvas);
      btn.appendChild(labelWrap);
      if (crowned) {
        const cr = document.createElement('span');
        cr.className = 'absolute -top-1 -right-1 text-[10px] leading-none';
        cr.title = '連勝闖關通關冠軍';
        cr.textContent = '👑';
        btn.appendChild(cr);
      }
      btn.addEventListener('click', () => selectChar(id, true));
      ui.charGrid.appendChild(btn);

      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = `${spec.name}（${spec.projLabel}）`;
      ui.cpuSelect.appendChild(opt);

      const row = document.createElement('div');
      row.className = 'bg-slate-900/90 border border-slate-800 rounded-lg p-2';
      row.innerHTML = `<div><strong style="color:${spec.accentLight}">${spec.name}</strong> <span class="text-[11px] text-slate-400">(HP ${spec.hp}・${spec.projLabel})</span></div><div class="text-[11px] text-slate-300 mt-0.5">重擊「${spec.heavyName.replace('！', '')}」・氣功「${spec.specialName.replace('！', '')}」・奧義「${spec.superName.replace('！', '')}」</div>`;
      ui.helpRosterList.appendChild(row);
    });

    ui.cpuSelect.value = prevCpu;

    ROSTER_ORDER.forEach((id) => {
      const img = document.getElementById(ROSTER[id].sheetId);
      if (img) img.addEventListener('load', refreshAllPortraits);
    });
    if (imgTitle) imgTitle.addEventListener('load', () => render(performance.now()));
    if (imgStage) imgStage.addEventListener('load', () => render(performance.now()));

    selectChar(selectedChar, false);
    refreshAllPortraits();
  }

  function syncModeUI() {
    const modeInfo = GAME_MODES[selectedMode];
    if (ui.modeHeaderBadge && modeInfo) ui.modeHeaderBadge.textContent = modeInfo.label;
    if (ui.modeDesc && modeInfo) ui.modeDesc.textContent = modeInfo.desc;

    document.querySelectorAll('.mode-pick').forEach((b) => {
      b.className = b.dataset.mode === selectedMode
        ? 'mode-pick px-2 py-1 rounded-lg text-[11px] font-black border-2 border-amber-400 bg-amber-500/20 text-amber-200 transition'
        : 'mode-pick px-2 py-1 rounded-lg text-[11px] font-black border-2 border-slate-700 bg-slate-800 text-slate-300 transition';
    });

    if (ui.opponentLabel) {
      ui.opponentLabel.textContent = is2PMode()
        ? '2P 對手角色選擇 (同鍵盤)'
        : isArcadeMode()
        ? '闖關 5 戰連勝挑戰'
        : '電腦對手選擇 (CPU)';
    }
    if (ui.cpuSelect) ui.cpuSelect.disabled = isArcadeMode();
    if (ui.diffCard) ui.diffCard.classList.toggle('opacity-45', is2PMode() || isArcadeMode());
    if (ui.roundsCard) ui.roundsCard.classList.toggle('opacity-45', isArcadeMode());
    if (ui.p2Hint) ui.p2Hint.classList.toggle('hidden', !is2PMode());
  }

  function mapKeyboardEvent(e) {
    const code = e.code;
    const k = e.key.toLowerCase();

    if (!is2PMode()) {
      let action = null;
      if (k === 'a' || e.key === 'ArrowLeft') action = 'left';
      else if (k === 'd' || e.key === 'ArrowRight') action = 'right';
      else if (k === 'w' || e.key === 'ArrowUp' || code === 'Space') action = 'up';
      else if (k === 's' || e.key === 'ArrowDown') action = 'down';
      else if (k === 'j') action = 'light';
      else if (k === 'k') action = 'heavy';
      else if (k === 'l') action = 'special';
      else if (k === 'u') action = 'super';
      else if (k === 'e') action = 'useProp';
      else if (e.key === 'Shift') action = 'dash';
      return action ? { player: 1, action } : null;
    }

    // 1P vs 2P Split Keyboard Bindings
    if (code === 'KeyA') return { player: 1, action: 'left' };
    if (code === 'KeyD') return { player: 1, action: 'right' };
    if (code === 'KeyW') return { player: 1, action: 'up' };
    if (code === 'KeyS') return { player: 1, action: 'down' };
    if (code === 'KeyF') return { player: 1, action: 'light' };
    if (code === 'KeyG') return { player: 1, action: 'heavy' };
    if (code === 'KeyH') return { player: 1, action: 'special' };
    if (code === 'KeyT') return { player: 1, action: 'super' };
    if (code === 'KeyE') return { player: 1, action: 'useProp' };
    if (code === 'ShiftLeft' || code === 'KeyQ') return { player: 1, action: 'dash' };

    if (code === 'ArrowLeft') return { player: 2, action: 'left' };
    if (code === 'ArrowRight') return { player: 2, action: 'right' };
    if (code === 'ArrowUp') return { player: 2, action: 'up' };
    if (code === 'ArrowDown') return { player: 2, action: 'down' };
    if (code === 'KeyJ' || code === 'Numpad1') return { player: 2, action: 'light' };
    if (code === 'KeyK' || code === 'Numpad2') return { player: 2, action: 'heavy' };
    if (code === 'KeyL' || code === 'Numpad3') return { player: 2, action: 'special' };
    if (code === 'KeyU' || code === 'Numpad4' || code === 'Numpad5') return { player: 2, action: 'super' };
    if (code === 'KeyO' || code === 'Numpad6' || code === 'Enter') return { player: 2, action: 'useProp' };
    if (code === 'ShiftRight' || code === 'Numpad0' || code === 'Slash') return { player: 2, action: 'dash' };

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
      const tag = document.activeElement ? document.activeElement.tagName : '';
      const helpOpen = ui.modalHelp && !ui.modalHelp.classList.contains('hidden');
      if (!helpOpen && !['SELECT', 'BUTTON', 'INPUT', 'TEXTAREA'].includes(tag)) {
        startMatch();
      }
      return;
    }
    const mapped = mapKeyboardEvent(e);
    if (!mapped) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) || e.key === ' ') {
      e.preventDefault();
    }
    const kBuf = mapped.player === 1 ? keys1 : keys2;
    const pBuf = mapped.player === 1 ? keyPressed1 : keyPressed2;
    if (!kBuf[mapped.action] && mapped.action in pBuf) triggerAction(pBuf, mapped.action);
    kBuf[mapped.action] = true;
  });

  window.addEventListener('keyup', (e) => {
    const mapped = mapKeyboardEvent(e);
    if (!mapped) return;
    const kBuf = mapped.player === 1 ? keys1 : keys2;
    kBuf[mapped.action] = false;
  });

  window.addEventListener('blur', clearAllInputs);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearAllInputs();
  });

  document.querySelectorAll('#controls-bar [data-key]').forEach((btn) => {
    const action = btn.dataset.key;
    const press = (ev) => {
      ev.preventDefault();
      btn.classList.add('active');
      if (!keys1[action] && action in keyPressed1) triggerAction(keyPressed1, action);
      keys1[action] = true;
    };
    const release = (ev) => {
      ev.preventDefault();
      btn.classList.remove('active');
      keys1[action] = false;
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

  document.querySelectorAll('.mode-pick').forEach((btn) => {
    btn.addEventListener('click', () => {
      SFX.click();
      selectedMode = btn.dataset.mode;
      syncModeUI();
    });
  });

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

  if (ui.btnTogglePad && ui.controlsBar) {
    ui.btnTogglePad.addEventListener('click', () => {
      SFX.click();
      const hidden = ui.controlsBar.classList.toggle('hidden');
      document.body.classList.toggle('pad-hidden', hidden);
      ui.btnTogglePad.textContent = hidden ? '按鍵：關' : '按鍵：開';
    });
  }

  document.getElementById('btn-start').addEventListener('click', startMatch);
  document.getElementById('btn-rematch').addEventListener('click', () => {
    if (isArcadeMode()) {
      const playerWon = game.p1 && game.p1.wins >= roundsToWin;
      if (playerWon && arcadeStage < 5) {
        SFX.click();
        arcadeStage++;
        beginCurrentStageMatch();
      } else {
        startMatch();
      }
    } else {
      startMatch();
    }
  });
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
    if (titleBadge) titleBadge.textContent = `WEB ARCADE EDITION ${APP_VERSION} ・ 2D×3D 雙舞台・高台・拋物／遁地`;
    if (helpBadge) helpBadge.textContent = APP_VERSION;
  }

  window.__POLITICAL_BRAWL__ = {
    version: APP_VERSION,
    getRosterOrder: () => ROSTER_ORDER.slice(),
    getState: () => ({
      version: APP_VERSION,
      gameMode: selectedMode,
      arcadeStage,
      diff: activeDiff(),
      stage: selectedStage,
      is3d: isUsing3D(),
      mode: game.mode,
      round: game.round,
      platforms: getActivePlatforms(),
      record,
      p1: game.p1 ? {
        id: game.p1.spec.id, hp: game.p1.hp, maxHp: game.p1.maxHp, sp: Math.round(game.p1.sp),
        x: Math.round(game.p1.x), y: Math.round(game.p1.y), onPlatform: game.p1.onPlatform ? game.p1.onPlatform.index : null,
        state: game.p1.state, invuln: +game.p1.invuln.toFixed(2),
        lightCd: +game.p1.lightCd.toFixed(2), clothTier: game.p1.clothTier,
        heldProp: game.p1.heldProp ? game.p1.heldProp.kind : null
      } : null,
      cpu: game.cpu ? {
        id: game.cpu.spec.id, hp: game.cpu.hp, maxHp: game.cpu.maxHp, sp: Math.round(game.cpu.sp),
        x: Math.round(game.cpu.x), y: Math.round(game.cpu.y), onPlatform: game.cpu.onPlatform ? game.cpu.onPlatform.index : null,
        state: game.cpu.state, invuln: +game.cpu.invuln.toFixed(2),
        hitCombo: game.cpu.hitCombo, lightHitCount: game.cpu.lightHitCount,
        clothTier: game.cpu.clothTier, heldProp: game.cpu.heldProp ? game.cpu.heldProp.kind : null
      } : null,
      props: game.props.map(p => ({ id: p.id, kind: p.kind, x: Math.round(p.x), y: Math.round(p.y), state: p.state })),
      stalls: scene3d ? scene3d.getStallSummary() : [],
      terrain: scene3d ? scene3d.getTerrainSummary() : [],
      projectiles: game.projectiles.map(p => ({ id: p.id, pattern: p.pattern, phase: p.phase || null, x: Math.round(p.x), y: Math.round(p.y) }))
    })
  };

  function boot() {
    syncVersionBadges();
    saveRecord();
    buildRosterUI();
    syncModeUI();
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
