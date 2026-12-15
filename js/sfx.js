// ============================================================================
// Web Audio Synthesizer (Zero external audio files)
// ============================================================================

export const SFX = (() => {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, endFreq, dur, type = 'square', vol = 0.14, delay = 0) {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    }
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  function noise(dur, vol = 0.16, lowpass = 1200, filterType = 'lowpass', delay = 0) {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime + delay;
    const bufSize = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, bufSize, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    const filter = c.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = lowpass;
    const gain = c.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start(now);
  }

  return {
    isMuted: () => muted,
    toggleMute() { muted = !muted; return muted; },
    click() { tone(660, 880, 0.06, 'triangle', 0.1); },
    whoosh() { noise(0.09, 0.09, 900); tone(320, 140, 0.08, 'sine', 0.06); },
    hitLight() { noise(0.09, 0.18, 1600); tone(190, 65, 0.09, 'square', 0.14); },
    hitHeavy() { noise(0.18, 0.28, 900); tone(150, 42, 0.2, 'sawtooth', 0.22); },
    block() { tone(720, 420, 0.08, 'triangle', 0.14); tone(1080, 800, 0.06, 'sine', 0.08); },
    escape() { tone(420, 1180, 0.14, 'triangle', 0.15); noise(0.12, 0.15, 2200); },
    parry() {
      tone(1180, 1760, 0.08, 'triangle', 0.16, 0);
      tone(1560, 2240, 0.14, 'sine', 0.14, 0.03);
    },
    burrow() {
      noise(0.18, 0.18, 420);
      tone(110, 58, 0.18, 'sawtooth', 0.12, 0);
    },
    erupt() {
      noise(0.28, 0.28, 1200);
      tone(95, 360, 0.22, 'sawtooth', 0.22, 0);
      tone(180, 620, 0.20, 'triangle', 0.14, 0.04);
    },
    slam() {
      noise(0.24, 0.30, 720);
      tone(145, 36, 0.28, 'sawtooth', 0.26, 0);
    },
    pickup() {
      tone(520, 780, 0.07, 'triangle', 0.12, 0);
      tone(780, 1040, 0.09, 'sine', 0.12, 0.05);
    },
    gulp() {
      tone(380, 560, 0.07, 'sine', 0.13, 0);
      tone(520, 780, 0.08, 'sine', 0.13, 0.06);
      tone(720, 1080, 0.12, 'triangle', 0.12, 0.13);
    },
    metalClang() {
      tone(980, 740, 0.18, 'square', 0.13, 0);
      tone(1460, 1120, 0.22, 'triangle', 0.14, 0.01);
      noise(0.1, 0.16, 3000);
    },
    woodSmash() {
      noise(0.18, 0.28, 1100);
      tone(175, 55, 0.16, 'triangle', 0.2, 0);
      tone(310, 90, 0.1, 'square', 0.1, 0.03);
    },
    explosion() {
      noise(0.55, 0.36, 620);
      tone(135, 28, 0.52, 'sawtooth', 0.28, 0);
      tone(95, 24, 0.6, 'square', 0.2, 0.04);
    },
    terrainCrack() {
      noise(0.28, 0.26, 850);
      tone(120, 34, 0.28, 'sawtooth', 0.22, 0);
      noise(0.14, 0.16, 2600, 'highpass', 0.05);
    },
    clothRip() {
      noise(0.14, 0.22, 2200, 'highpass', 0);
      tone(680, 260, 0.11, 'sawtooth', 0.08, 0);
    },
    wave(style) {
      if (style === 'fortune' || style === 'tariff') {
        tone(523, 784, 0.1, 'triangle', 0.14, 0);
        tone(784, 1046, 0.12, 'triangle', 0.14, 0.07);
        tone(1046, 1568, 0.18, 'sine', 0.13, 0.14);
      } else if (style === 'rocket') {
        noise(0.24, 0.22, 700);
        tone(160, 75, 0.24, 'sawtooth', 0.16);
      } else if (style === 'saber') {
        tone(680, 1240, 0.14, 'sawtooth', 0.11);
        tone(920, 460, 0.16, 'sine', 0.1, 0.06);
      } else if (style === 'sonic' || style === 'speech') {
        tone(330, 660, 0.18, 'square', 0.11);
        tone(495, 880, 0.16, 'triangle', 0.1, 0.05);
      } else if (style === 'shield' || style === 'sop') {
        tone(860, 520, 0.12, 'triangle', 0.13);
        noise(0.1, 0.1, 2600);
      } else {
        tone(240, 720, 0.22, 'sawtooth', 0.13);
        noise(0.18, 0.12, 2200);
      }
    },
    superCast() {
      tone(220, 880, 0.35, 'sawtooth', 0.18, 0);
      tone(440, 1320, 0.35, 'triangle', 0.14, 0.08);
      noise(0.3, 0.2, 1800);
    },
    jump() { tone(240, 520, 0.1, 'sine', 0.09); },
    dash() { noise(0.08, 0.1, 2000); tone(460, 260, 0.08, 'triangle', 0.07); },
    bell() {
      tone(880, 875, 0.35, 'sine', 0.18, 0);
      tone(1320, 1315, 0.25, 'triangle', 0.1, 0.02);
    },
    ko() {
      noise(0.45, 0.32, 700);
      tone(180, 38, 0.5, 'sawtooth', 0.25);
      tone(120, 30, 0.6, 'square', 0.16, 0.08);
    }
  };
})();
