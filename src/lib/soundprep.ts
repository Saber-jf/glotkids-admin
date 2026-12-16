/**
 * A CHOSEN SOUND, MADE READY FOR THE PHONE (2026-12-16).
 *
 * A take as it comes from ElevenLabs or from a file cannot be played as it
 * is: it starts with a breath of silence (up to a quarter of a second -- a
 * sound that answers a touch that late is not that touch's sound) and its
 * level is wherever its maker left it (35 dB apart across the user's set).
 * The app's own files went through tools/sound_pack.py (loplop); this is ITS
 * TWIN, in the browser, for a sound replaced from the panel -- the same
 * rules, the same numbers. Change one, change the other.
 *
 *   an effect (short):  mono, cut to the sound, a short fade at both cuts,
 *     the loud part brought to TARGET (never past PEAK, never lifted more
 *     than MAX_LIFT), written as a WAV of its own -- that file is what the
 *     phone plays;
 *   a long file (a place's music, a room's noise): not remade here (a WAV of
 *     three minutes is 30 MB); only measured -- the phone plays the file
 *     itself at `gain`.
 *
 * THE LADDERS. `right` and `count-step` are five notes, low to high, and no
 * generator can be asked for five notes of one scale: every `right` take
 * keeps its own voice and is re-pitched onto C4 D4 E4 F4 G4 by its place;
 * a `count-step` take likewise, two octaves and a half up and cut to a blip
 * (the app's own five were all made from one take; here each place has its own).
 */
import { assetBlob } from "../blobs";
import type { Asset } from "../types";

const TARGET = -18, AMB_TARGET = -24, MUSIC_TARGET = -16;
const PEAK = -1.5, MAX_LIFT = 22;
/** longer than this is not remade, only measured */
const LONG_S = 14;
const STEPS = [1, 9 / 8, 5 / 4, 4 / 3, 3 / 2];
const LADDER_ROOT: Record<string, number> = { right: 261.63 };
const LADDER_ONE: Record<string, { root: number; cap: number }> = { "count-step": { root: 1760, cap: 0.3 } };
export const isLadder = (id: string) => id in LADDER_ROOT || id in LADDER_ONE;

const db = (x: number) => 20 * Math.log10(x + 1e-12);

function env(a: Float32Array, sr: number, ms: number): { e: number[]; win: number } {
  const win = Math.max(1, Math.floor(sr * ms / 1000));
  const e: number[] = [];
  for (let i = 0; i + win <= a.length; i += win) {
    let s = 0;
    for (let k = i; k < i + win; k++) s += a[k]! * a[k]!;
    e.push(Math.sqrt(s / win));
  }
  return { e, win };
}

/** where the sound is: from the window before it first rises past 4% of its
 *  loudest to 80 ms after it last was above 2% */
function bounds(a: Float32Array, sr: number): [number, number] {
  const { e, win } = env(a, sr, 5);
  const top = Math.max(0, ...e);
  if (top <= 0) return [0, a.length];
  const hot = e.findIndex((v) => v >= Math.max(top * 0.04, 0.0015));
  let alive = e.length - 1;
  while (alive > 0 && e[alive]! < Math.max(top * 0.02, 0.001)) alive--;
  return [Math.max(0, (hot - 1) * win), Math.min(a.length, (alive + 1) * win + Math.floor(0.08 * sr))];
}

/** how much to multiply by so the loud part sits at `target` */
function lift(a: Float32Array, sr: number, target: number): number {
  const { e } = env(a, sr, 50);
  const top = Math.max(1e-9, ...e);
  const loud = e.filter((v) => v >= top * 0.25);
  const have = db(Math.sqrt(loud.reduce((n, v) => n + v * v, 0) / Math.max(1, loud.length)));
  let peak = 0;
  for (let i = 0; i < a.length; i++) peak = Math.max(peak, Math.abs(a[i]!));
  return 10 ** (Math.min(target - have, PEAK - db(peak), MAX_LIFT) / 20);
}

function fades(a: Float32Array, sr: number, fin: number, fout: number) {
  const fi = Math.min(a.length >> 2, Math.floor(fin * sr)), fo = Math.min(a.length >> 1, Math.floor(fout * sr));
  for (let i = 0; i < fi; i++) a[i]! *= i / fi;
  for (let i = 0; i < fo; i++) { const k = 1 - i / fo; a[a.length - fo + i]! *= k * k; }
}

/** the loudest partial between 120 Hz and 4 kHz (a plain DFT over that band:
 *  the sounds are a fraction of a second, and it runs once) */
function pitch(a: Float32Array, sr: number): number {
  const n = Math.min(a.length, 1 << 15);
  let best = 0, at = 261.63;
  for (let f = 120; f <= 4000; f *= 1.004) {
    const w = 2 * Math.PI * f / sr;
    let re = 0, im = 0;
    for (let i = 0; i < n; i += 2) {
      const h = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1));
      re += a[i]! * h * Math.cos(w * i); im -= a[i]! * h * Math.sin(w * i);
    }
    const m = re * re + im * im;
    if (m > best) { best = m; at = f; }
  }
  return at;
}

/** played `ratio` times as fast: higher and shorter (or lower and longer) */
function repitch(a: Float32Array, ratio: number): Float32Array {
  const n = Math.floor(a.length / ratio);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = i * ratio, j = Math.floor(x), t = x - j;
    out[i] = a[j]! * (1 - t) + (a[j + 1] ?? a[j]!) * t;
  }
  return out;
}

function wav(a: Float32Array, sr: number): Blob {
  const b = new DataView(new ArrayBuffer(44 + a.length * 2));
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) b.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); b.setUint32(4, 36 + a.length * 2, true); str(8, "WAVE"); str(12, "fmt ");
  b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, sr, true); b.setUint32(28, sr * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true);
  str(36, "data"); b.setUint32(40, a.length * 2, true);
  for (let i = 0; i < a.length; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, a[i]!)) * 32767, true);
  return new Blob([b.buffer as ArrayBuffer], { type: "audio/wav" });
}

export type Prepared = { file: Blob; seconds: number; cutMs: number } | { gain: number; seconds: number };

/**
 * One chosen take of sound `id`, in place `slot` (from 0), made ready.
 * `kind`: what the sound is -- an effect, a room's noise, a place's music.
 */
export async function prepareSound(a: Asset, id: string, slot: number, kind: "effect" | "ambient" | "music"): Promise<Prepared> {
  const blob = await assetBlob(a, "audio");
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  let buf: AudioBuffer;
  try { buf = await ctx.decodeAudioData(await blob.arrayBuffer()); } finally { void ctx.close(); }
  const sr = buf.sampleRate;
  let x: Float32Array = new Float32Array(buf.length);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < x.length; i++) x[i]! += d[i]! / buf.numberOfChannels;
  }
  const target = kind === "music" ? MUSIC_TARGET : kind === "ambient" ? AMB_TARGET : TARGET;
  if (kind !== "effect" || buf.duration > LONG_S) {
    /* measured against what the app's own file of this kind was brought to */
    return { gain: Math.max(0.05, Math.min(4, lift(x, sr, target))), seconds: buf.duration };
  }
  const [i0, i1] = bounds(x, sr);
  x = x.slice(i0, i1);
  const step = STEPS[Math.max(0, Math.min(STEPS.length - 1, slot))]!;
  if (id in LADDER_ROOT) x = repitch(x, LADDER_ROOT[id]! * step / pitch(x, sr));
  if (id in LADDER_ONE) {
    const l = LADDER_ONE[id]!;
    x = repitch(x, l.root * step / pitch(x, sr)).slice(0, Math.floor(l.cap * sr));
  }
  fades(x, sr, 0.003, 0.05);
  const g = lift(x, sr, target);
  for (let i = 0; i < x.length; i++) x[i]! *= g;
  return { file: wav(x, sr), seconds: x.length / sr, cutMs: Math.round(i0 / sr * 1000) };
}
