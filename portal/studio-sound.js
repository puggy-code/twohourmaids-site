/* Studio sound (module video-studio-sound; owner: Claude for Jack, 2026-12-18).
 * Plan item 5 (bridge-os specs/video-studio-next-builds.md): a music bed under Jack's talking that dips while he speaks, a short logo
 * sting at the start and the end, and soft room tone so a cut never drops to dead digital silence.
 *
 * The music is made here, note by note, from code (no sample files, no stock library), so Two Hour Maids owns it outright and there is
 * nothing to license. The page plays the same track the Mac renders: the page synthesizes it at 24 kHz for the preview, the Mac at
 * 48 kHz into a WAV that ffmpeg mixes under the voice before the loudness pass.
 *
 *   edit.sound = { music: "warm" | "bright" | "calm" | "none", level: "quiet" | "normal" | "louder", duck: true,
 *                  sting_in: true, sting_out: true, room: true }      (missing = no sound added: older edits render as before)
 *
 *   StudioSound.MUSIC                         -> [[key, name, blurb]]   for the page's picker
 *   StudioSound.normalize(sound)              -> full settings, or null when the edit has no sound
 *   StudioSound.starter()                     -> the settings "Add sound" starts with
 *   StudioSound.speech(seq, clips)            -> [[from, to]]  seconds on the video's clock where Jack is talking (from his word times)
 *   StudioSound.plan(edit, seq, clips, opts)  -> {music, bpm, bars, chords, under, between, room, stings, speech, total}
 *                                                opts.voiceDb = the talk's loudness (LUFS, measured by the Mac; -20 when unknown)
 *   StudioSound.synth(plan, sampleRate)       -> {sr, L: Float32Array, R: Float32Array}
 *   StudioSound.wav(track)                    -> Uint8Array   16-bit stereo PCM WAV
 *   StudioSound.describe(sound)               -> "Warm music, dips under talk, sting in + out, room tone"
 * Pure code, no DOM. Works in the page (window.StudioSound) and in node (require).
 */
(function (root) {
  "use strict";
  var r2 = function (n) { return Math.round(n * 100) / 100; };
  var dbToGain = function (db) { return Math.pow(10, db / 20); };

  // ---------------------------------------------------------------- settings
  var MUSIC = [
    ["warm", "Warm", "Soft piano-like pad, gentle bass, a slow pulse. Fits talking to camera."],
    ["bright", "Bright", "Lighter and a little quicker, a plucked pattern on top. Fits Before you book."],
    ["calm", "Calm", "Slow pad and a soft bell. Fits After the clean."],
    ["none", "No music", "Only the stings and room tone you tick."]
  ];
  var LEVELS = { quiet: -4, normal: 0, louder: 4 };
  // Bed loudness relative to Jack's voice (dB). Under talk the bed sits well below the words; between his sentences it comes up.
  var UNDER = -24, DUCK = 11, ROOM = -44, STING = -9;

  function starter() { return { music: "warm", level: "normal", duck: true, sting_in: true, sting_out: true, room: true }; }

  function normalize(s) {
    if (!s || typeof s !== "object") return null;
    var o = {
      music: MUSIC.some(function (m) { return m[0] === s.music; }) ? s.music : "none",
      level: LEVELS.hasOwnProperty(s.level) ? s.level : "normal",
      duck: s.duck !== false,
      sting_in: !!s.sting_in, sting_out: !!s.sting_out, room: !!s.room
    };
    return (o.music !== "none" || o.sting_in || o.sting_out || o.room) ? o : null;
  }

  function describe(s) {
    var o = normalize(s);
    if (!o) return "No sound added";
    var bits = [];
    if (o.music !== "none") bits.push(MUSIC.filter(function (m) { return m[0] === o.music; })[0][1] + " music" + (o.level !== "normal" ? " (" + o.level + ")" : "") + (o.duck ? ", dips under talk" : ""));
    if (o.sting_in || o.sting_out) bits.push("sting " + [o.sting_in ? "in" : "", o.sting_out ? "out" : ""].filter(Boolean).join(" + "));
    if (o.room) bits.push("room tone");
    return bits.join(", ");
  }

  // ---------------------------------------------------------------- where Jack talks
  // From his word times (Whisper), else his phrases, else the whole piece. Short breaths between words stay "talking" so the music
  // does not pump; a pause of 0.7 s or more lets it come up.
  function speech(seq, clips) {
    var out = [];
    (seq || []).forEach(function (g) {
      var c = (clips || {})[g.clip] || {}, words = (c.words && c.words.length) ? c.words : (c.phrases || []);
      var any = false;
      words.forEach(function (w) {
        var a = Math.max(+w[0], g.in), b = Math.min(+w[1], g.out);
        if (b <= a) return;
        any = true;
        out.push([g.start + a - g.in, g.start + b - g.in]);
      });
      if (!any) out.push([g.start, g.end]);
    });
    out.sort(function (x, y) { return x[0] - y[0]; });
    var merged = [];
    out.forEach(function (x) {
      var last = merged[merged.length - 1];
      if (last && x[0] - last[1] < 0.7) last[1] = Math.max(last[1], x[1]);
      else merged.push([x[0], x[1]]);
    });
    return merged.map(function (x) { return [r2(x[0]), r2(x[1])]; });
  }

  // ---------------------------------------------------------------- the music
  // MIDI note numbers. Each style: tempo, a 4-chord loop (one chord a bar), and which parts play.
  var STYLES = {
    warm:   { bpm: 84, chords: [[48, 55, 64, 71], [45, 52, 60, 67], [41, 48, 57, 64], [43, 50, 59, 65]], bass: true, arp: "quarter", pad: 1, bell: false },
    bright: { bpm: 100, chords: [[48, 55, 64, 67], [43, 50, 59, 62], [45, 52, 60, 64], [41, 48, 57, 60]], bass: true, arp: "eighth", pad: 0.8, bell: false, shaker: true },
    calm:   { bpm: 72, chords: [[41, 48, 57, 64], [40, 47, 55, 62], [38, 45, 53, 60], [36, 43, 52, 59]], bass: false, arp: null, pad: 1, bell: true }
  };
  var TONIC = { warm: [48, 55, 64, 67], bright: [48, 55, 64, 67], calm: [36, 43, 52, 55] };

  function stingTimes(edit, total) {
    // The out sting lands when the ending card comes up (the first graphic in the last 6 s, captions aside), else 3 s from the end.
    var end = null;
    (edit.stickers || []).forEach(function (s) {
      if (s.type === "caption" || s.type === "logo") return;
      if (s.at >= total - 6 && s.at < total - 0.8 && (end == null || s.at < end)) end = s.at;
    });
    return { inAt: 0.05, outAt: r2(end != null ? end : Math.max(0, total - 3)) };
  }

  function plan(edit, seq, clips, opts) {
    opts = opts || {};
    var s = normalize(edit && edit.sound);
    var total = seq && seq.length ? seq[seq.length - 1].end : 0;
    if (!s || !(total > 0)) return null;
    var voice = isFinite(+opts.voiceDb) && +opts.voiceDb < -5 && +opts.voiceDb > -60 ? +opts.voiceDb : -20;
    var lift = LEVELS[s.level];
    var st = STYLES[s.music] || null;
    var bar = st ? 240 / st.bpm : 0;
    var t = stingTimes(edit, total);
    var stings = [];
    if (s.sting_in) stings.push({ kind: "in", at: t.inAt });
    if (s.sting_out) stings.push({ kind: "out", at: t.outAt });
    return {
      music: s.music, bpm: st ? st.bpm : 0, bars: st ? Math.ceil((total + 0.5) / bar) : 0, total: r2(total),
      under: r2(voice + UNDER + lift), between: r2(voice + UNDER + lift + (s.duck ? DUCK : 0)),
      room: s.room ? r2(voice + ROOM) : null, sting: r2(voice + STING + lift / 2), stings: stings,
      speech: s.duck ? speech(seq, clips) : [], voiceDb: voice
    };
  }

  // Wavetables: one cycle each, played back with phase accumulators (fast enough for a 3-minute track in the browser).
  var TL = 2048;
  function table(harm) {
    var t = new Float32Array(TL + 1), peak = 0;
    for (var i = 0; i < TL; i++) {
      var x = 0;
      for (var h = 0; h < harm.length; h++) x += harm[h][1] * Math.sin(2 * Math.PI * harm[h][0] * i / TL + (harm[h][2] || 0));
      t[i] = x; peak = Math.max(peak, Math.abs(x));
    }
    for (var j = 0; j < TL; j++) t[j] /= peak || 1;
    t[TL] = t[0];
    return t;
  }
  var TABLES = null;
  function tables() {
    if (TABLES) return TABLES;
    var pad = [];
    for (var h = 1; h <= 9; h++) pad.push([h, 1 / Math.pow(h, 1.7), h * 0.7]);
    TABLES = {
      pad: table(pad),
      pluck: table([[1, 1], [2, 0.35], [3, 0.12], [4, 0.05]]),
      bass: table([[1, 1], [2, 0.22], [3, 0.05]])
    };
    return TABLES;
  }
  var hz = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };

  // Adds one note into L/R. env(tSinceStart) -> gain. pan -1..1.
  function note(L, R, sr, tab, freq, start, len, gain, pan, env) {
    var n0 = Math.max(0, Math.floor(start * sr)), n1 = Math.min(L.length, Math.floor((start + len) * sr));
    if (n1 <= n0) return;
    var gl = gain * Math.cos((pan + 1) * Math.PI / 4), gr = gain * Math.sin((pan + 1) * Math.PI / 4);
    var step = freq * TL / sr, ph = 0;
    for (var n = n0; n < n1; n++) {
      var i = ph | 0, f = ph - i, v = tab[i] + (tab[i + 1] - tab[i]) * f;
      var e = env((n - n0) / sr) * v;
      L[n] += e * gl; R[n] += e * gr;
      ph += step; if (ph >= TL) ph -= TL;
    }
  }
  function adsr(a, len, r) {
    return function (t) { return t < a ? t / a : (t < len ? 1 : Math.max(0, 1 - (t - len) / r)); };
  }
  function decay(a, tau) { return function (t) { return t < a ? t / a : Math.exp(-(t - a) / tau); }; }

  // A little bell: sine partials with their own decays (used for the stings and the calm bed).
  function bell(L, R, sr, freq, start, gain, pan, tau) {
    var parts = [[1, 1, 1], [2.0, 0.45, 0.6], [3.01, 0.2, 0.4], [4.17, 0.1, 0.25]];
    var len = tau * 6, n0 = Math.max(0, Math.floor(start * sr)), n1 = Math.min(L.length, Math.floor((start + len) * sr));
    var gl = gain * Math.cos((pan + 1) * Math.PI / 4), gr = gain * Math.sin((pan + 1) * Math.PI / 4);
    for (var n = n0; n < n1; n++) {
      var t = (n - n0) / sr, x = 0, att = Math.min(1, t / 0.004);
      for (var p = 0; p < parts.length; p++) x += parts[p][1] * Math.exp(-t / (tau * parts[p][2])) * Math.sin(2 * Math.PI * freq * parts[p][0] * t);
      L[n] += att * x * gl; R[n] += att * x * gr;
    }
  }

  // Seeded random numbers, so the same edit always gives the same track.
  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function bed(p, sr, n) {
    var L = new Float32Array(n), R = new Float32Array(n), st = STYLES[p.music];
    if (!st) return { L: L, R: R };
    var T = tables(), bar = 240 / st.bpm, beat = bar / 4, rnd = rng(7);
    for (var b = 0; b < p.bars; b++) {
      var last = b === p.bars - 1;
      var ch = last ? TONIC[p.music] : st.chords[b % st.chords.length], t0 = b * bar;
      var hold = last ? bar * 1.5 : bar;
      // pad: each chord note as three slightly detuned voices spread left / centre / right
      ch.forEach(function (m, k) {
        [-0.07, 0, 0.07].forEach(function (cents, v) {
          note(L, R, sr, T.pad, hz(m + cents), t0, hold + 1.2, 0.05 * st.pad / (1 + k * 0.15), (v - 1) * 0.6, adsr(0.5, hold, 1.1));
        });
      });
      // bass: the root an octave down on beats 1 and 3
      if (st.bass) [0, 2].forEach(function (q) { if (!last || q === 0) note(L, R, sr, T.bass, hz(ch[0] - 12), t0 + q * beat, beat * 2.2, 0.16, 0, decay(0.01, 0.7)); });
      // arpeggio: chord tones an octave up
      if (st.arp && !last) {
        var steps = st.arp === "eighth" ? 8 : 4, pat = st.arp === "eighth" ? [0, 2, 1, 3, 2, 1, 3, 2] : [1, 2, 3, 2];
        for (var s = 0; s < steps; s++) {
          var m = ch[pat[s] % ch.length] + 12, at = t0 + s * (bar / steps);
          var soft = 0.055 * (s % 2 ? 0.7 : 1) * (0.92 + 0.16 * rnd());
          note(L, R, sr, T.pluck, hz(m), at, 1.2, soft, s % 2 ? 0.35 : -0.35, decay(0.004, st.arp === "eighth" ? 0.22 : 0.4));
        }
      }
      if (st.bell && b % 2 === 0 && !last) bell(L, R, sr, hz(ch[3] + 12), t0 + beat * 0.02, 0.05, 0.3, 0.9);
      if (st.shaker && !last) {
        for (var q = 0; q < 8; q++) {
          var a0 = Math.floor((t0 + q * bar / 8) * sr), len = Math.floor(0.06 * sr), g = q % 2 ? 0.02 : 0.012, prev = 0;
          for (var i = 0; i < len && a0 + i < n; i++) { var w = rnd() * 2 - 1, hp = w - prev; prev = w; var e = g * Math.exp(-i / (0.018 * sr)) * hp; L[a0 + i] += e * 0.8; R[a0 + i] += e; }
        }
      }
    }
    return { L: L, R: R };
  }

  function rms(L, R) {
    var s = 0, n = L.length;
    for (var i = 0; i < n; i++) s += L[i] * L[i] + R[i] * R[i];
    return Math.sqrt(s / Math.max(1, 2 * n));
  }

  // The gain curve that dips the bed under Jack's words: down over 0.25 s just before he starts, back up over 0.8 s after he stops.
  function duckCurve(p, rate, n) {
    var k = Math.ceil(n / rate * 100) + 1, talk = new Uint8Array(k), out = new Float32Array(k);
    p.speech.forEach(function (x) { for (var i = Math.max(0, Math.floor((x[0] - 0.25) * 100)); i < Math.min(k, Math.ceil((x[1] + 0.15) * 100)); i++) talk[i] = 1; });
    var depth = p.between - p.under, cur = p.speech.length && p.speech[0][0] < 0.3 ? p.under : p.between;
    var down = depth / 25, up = depth / 80;
    for (var j = 0; j < k; j++) {
      var want = talk[j] ? p.under : p.between;
      cur = want < cur ? Math.max(want, cur - down) : Math.min(want, cur + up);
      out[j] = cur;
    }
    return out;
  }

  function synth(p, sr) {
    sr = sr || 48000;
    var n = Math.max(1, Math.ceil(p.total * sr));
    var out = { sr: sr, L: new Float32Array(n), R: new Float32Array(n) };
    if (p.music && p.music !== "none") {
      var b = bed(p, sr, n), level = rms(b.L, b.R) || 1;
      var curve = duckCurve(p, sr, n), fadeIn = 1.2 * sr, fadeOut = 2.5 * sr;
      for (var i = 0; i < n; i++) {
        var c = i / sr * 100, j = c | 0, f = c - j, db = curve[j] + ((curve[j + 1] != null ? curve[j + 1] : curve[j]) - curve[j]) * f;
        var g = dbToGain(db) / level;
        if (i < fadeIn) g *= i / fadeIn;
        if (i > n - fadeOut) g *= Math.max(0, (n - i) / fadeOut);
        out.L[i] += b.L[i] * g; out.R[i] += b.R[i] * g;
      }
    }
    // stings: a rising three-note chime in, a falling one that settles on the home note out
    if (p.stings.length) {
      var sL = new Float32Array(n), sR = new Float32Array(n);
      p.stings.forEach(function (s) {
        var notes = s.kind === "in" ? [67, 72, 76] : [76, 74, 72], step = s.kind === "in" ? 0.11 : 0.16;
        notes.forEach(function (m, k) { bell(sL, sR, sr, hz(m + 12), s.at + k * step, k === 2 ? 0.5 : 0.38, (k - 1) * 0.4, k === 2 ? 0.7 : 0.4); });
        if (s.kind === "out") note(sL, sR, sr, tables().bass, hz(48 - 12), s.at + 2 * step, 2.2, 0.35, 0, decay(0.01, 0.9));
      });
      var sg = dbToGain(p.sting) / 0.35;
      for (var q = 0; q < n; q++) { out.L[q] += sL[q] * sg; out.R[q] += sR[q] * sg; }
    }
    // room tone: very soft, low "air" (brown noise), never ducked, so cuts never fall to digital silence
    if (p.room != null) {
      var rnd = rng(11), lastL = 0, lastR = 0, rg = dbToGain(p.room) / 0.06, edge = 0.4 * sr;
      for (var r = 0; r < n; r++) {
        lastL = (lastL + 0.02 * (rnd() * 2 - 1)) * 0.995; lastR = (lastR + 0.02 * (rnd() * 2 - 1)) * 0.995;
        var e = Math.min(1, r / edge, (n - r) / edge);
        out.L[r] += lastL * rg * e; out.R[r] += lastR * rg * e;
      }
    }
    // soft limiter so nothing clips
    for (var z = 0; z < n; z++) { out.L[z] = Math.tanh(out.L[z] * 1.2) / 1.2; out.R[z] = Math.tanh(out.R[z] * 1.2) / 1.2; }
    return out;
  }

  function wav(track) {
    var n = track.L.length, data = n * 4, buf = new ArrayBuffer(44 + data), v = new DataView(buf), o = 0;
    var str = function (s) { for (var i = 0; i < s.length; i++) v.setUint8(o++, s.charCodeAt(i)); };
    var u32 = function (x) { v.setUint32(o, x, true); o += 4; }, u16 = function (x) { v.setUint16(o, x, true); o += 2; };
    str("RIFF"); u32(36 + data); str("WAVE"); str("fmt "); u32(16); u16(1); u16(2); u32(track.sr); u32(track.sr * 4); u16(4); u16(16); str("data"); u32(data);
    for (var i = 0; i < n; i++) {
      v.setInt16(o, Math.max(-32767, Math.min(32767, Math.round(track.L[i] * 32767))), true); o += 2;
      v.setInt16(o, Math.max(-32767, Math.min(32767, Math.round(track.R[i] * 32767))), true); o += 2;
    }
    return new Uint8Array(buf);
  }

  var api = { MUSIC: MUSIC, LEVELS: Object.keys(LEVELS), starter: starter, normalize: normalize, describe: describe, speech: speech, plan: plan,
    synth: synth, wav: wav, rms: rms, stingTimes: stingTimes };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.StudioSound = api;
})(typeof window !== "undefined" ? window : this);
