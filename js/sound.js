/* ============================================================
   sound.js — Web Audio synthesised sound design (no assets)
   ============================================================ */

const Sound = (function () {
  let ctx = null;
  let master = null;
  let enabled = true;
  let started = false;

  function init() {
    if (ctx) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.32;
      master.connect(ctx.destination);
    } catch (e) {
      ctx = null;
    }
  }

  function resume() {
    init();
    if (ctx && ctx.state === 'suspended') ctx.resume();
    started = true;
  }

  function setEnabled(v) {
    enabled = v;
    if (master) master.gain.value = v ? 0.32 : 0;
  }
  function isEnabled() { return enabled; }

  function now() { return ctx.currentTime; }

  // --- primitive: tone with envelope ---
  function tone(opts) {
    if (!ctx || !enabled) return;
    const t = now();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = opts.type || 'sine';
    o.frequency.setValueAtTime(opts.freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + (opts.dur || 0.2));
    const peak = opts.gain == null ? 0.3 : opts.gain;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + (opts.attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + (opts.dur || 0.2));
    o.connect(g);
    if (opts.filter) {
      const f = ctx.createBiquadFilter();
      f.type = opts.filter.type || 'lowpass';
      f.frequency.value = opts.filter.freq || 1200;
      g.connect(f); f.connect(master);
    } else {
      g.connect(master);
    }
    o.start(t);
    o.stop(t + (opts.dur || 0.2) + 0.02);
  }

  // --- primitive: filtered noise burst ---
  function noise(opts) {
    if (!ctx || !enabled) return;
    const t = now();
    const dur = opts.dur || 0.18;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const f = ctx.createBiquadFilter();
    f.type = opts.filterType || 'bandpass';
    f.frequency.setValueAtTime(opts.freq || 1800, t);
    if (opts.freqTo) f.frequency.exponentialRampToValueAtTime(opts.freqTo, t + dur);
    f.Q.value = opts.q || 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(opts.gain || 0.25, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  // --- named effects ---
  const fx = {
    deal() { noise({ freq: 2600, freqTo: 900, dur: 0.13, gain: 0.18, q: 1.2 }); },
    flip() { noise({ freq: 1400, freqTo: 3200, dur: 0.1, gain: 0.16, q: 1.5 }); },
    chip() {
      tone({ type: 'triangle', freq: 1200, to: 760, dur: 0.08, gain: 0.18 });
      noise({ freq: 5200, dur: 0.05, gain: 0.08, filterType: 'highpass' });
    },
    chipStack() {
      for (let i = 0; i < 3; i++) {
        setTimeout(() => fx.chip(), i * 55);
      }
    },
    check() { tone({ type: 'sine', freq: 320, dur: 0.12, gain: 0.22 }); },
    call() {
      tone({ type: 'triangle', freq: 520, to: 640, dur: 0.14, gain: 0.2 });
      fx.chip();
    },
    raise() {
      tone({ type: 'sawtooth', freq: 300, to: 700, dur: 0.18, gain: 0.16, filter: { type: 'lowpass', freq: 1600 } });
      setTimeout(() => fx.chipStack(), 40);
    },
    fold() { tone({ type: 'sine', freq: 260, to: 120, dur: 0.3, gain: 0.18 }); },
    allin() {
      tone({ type: 'sawtooth', freq: 180, to: 900, dur: 0.5, gain: 0.18, filter: { type: 'lowpass', freq: 2200 } });
      setTimeout(() => fx.chipStack(), 80);
    },
    button() { tone({ type: 'sine', freq: 680, to: 880, dur: 0.07, gain: 0.16 }); },
    hover() { tone({ type: 'sine', freq: 900, dur: 0.04, gain: 0.06 }); },
    win() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => setTimeout(() =>
        tone({ type: 'triangle', freq: n, dur: 0.4, gain: 0.22, filter: { type: 'lowpass', freq: 3000 } }), i * 110));
    },
    lose() {
      const notes = [392, 329.63, 261.63, 196];
      notes.forEach((n, i) => setTimeout(() =>
        tone({ type: 'sine', freq: n, dur: 0.5, gain: 0.18 }), i * 140));
    },
    ability() {
      tone({ type: 'sine', freq: 200, to: 1800, dur: 0.7, gain: 0.2, filter: { type: 'lowpass', freq: 4000 } });
      noise({ freq: 400, freqTo: 6000, dur: 0.7, gain: 0.1, q: 0.6 });
    },
    turn() { tone({ type: 'sine', freq: 760, dur: 0.18, gain: 0.12 }); },
    showdown() {
      tone({ type: 'triangle', freq: 440, to: 660, dur: 0.5, gain: 0.18 });
    }
  };

  return {
    resume, setEnabled, isEnabled, play: (name) => { if (fx[name]) fx[name](); }, fx
  };
})();
