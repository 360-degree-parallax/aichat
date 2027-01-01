"use client";
import { assetUrl } from "../lib/browser";
import type { Sound } from "../lib/cue";
// Everything the play screen can be heard doing. Phones allow sound only after
// a touch, and only Web Audio can change the volume on an iPhone.
// A finger counts as a touch only once it lifts, so pressing down is too early.
const touches = ["pointerup", "click", "keydown"];
let ctx: AudioContext | null = null;
let noise: AudioBuffer;
let now: { id: string; stop: () => void; volume: (v: number) => void } | null =
  null;
let wanted: { sound: Sound; level: number } | null = null;
function audio() {
  if (ctx) return ctx;
  const c = (ctx = new AudioContext());
  noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const wake = () => {
    if (document.hidden) return;
    void c.resume().then(() => now?.volume(wanted?.level ?? 0));
  };
  for (const e of touches) addEventListener(e, wake);
  document.addEventListener("visibilitychange", () =>
    document.hidden ? void c.suspend() : wake(),
  );
  return c;
}
const level = (s: Sound, volume: number) => (s.volume / 100) * (volume / 100);
// Keeps the same track going, and fades from one track to the next.
export function music(sound: Sound | null | undefined, volume: number) {
  if (!sound || !volume) {
    wanted = null;
    now?.stop();
    now = null;
    return;
  }
  wanted = { sound, level: level(sound, volume) };
  if (now?.id === sound.id) return now.volume(wanted.level);
  now?.stop();
  const c = audio();
  const player = new Audio();
  player.loop = true;
  const gain = c.createGain();
  gain.gain.value = 0;
  c.createMediaElementSource(player).connect(gain).connect(c.destination);
  let over = false;
  const fade = (v: number) => {
    gain.gain.cancelScheduledValues(c.currentTime);
    gain.gain.setTargetAtTime(v, c.currentTime, 0.4);
  };
  const play = () => {
    if (!over) void player.play().catch(() => {});
  };
  for (const e of touches) addEventListener(e, play);
  const mine = {
    id: sound.id,
    volume(v: number) {
      fade(v);
      if (player.src && player.paused) play();
    },
    stop() {
      over = true;
      for (const e of touches) removeEventListener(e, play);
      fade(0);
      setTimeout(() => {
        player.pause();
        gain.disconnect();
      }, 1600);
    },
  };
  now = mine;
  assetUrl(sound.id).then(
    (url) => {
      if (over) return;
      player.src = url;
      play();
      fade(wanted?.level ?? 0);
    },
    () => now === mine && (now = null),
  );
}
type Out = AudioNode;
function tone(
  out: Out,
  at: number,
  hz: number,
  length: number,
  loud: number,
  shape: OscillatorType = "sine",
  to = hz,
) {
  const c = audio();
  const o = c.createOscillator();
  const g = c.createGain();
  const t = c.currentTime + at;
  o.type = shape;
  o.frequency.setValueAtTime(hz, t);
  o.frequency.exponentialRampToValueAtTime(to, t + length);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(loud, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + length + 0.05);
}
function hiss(
  out: Out,
  at: number,
  from: number,
  to: number,
  length: number,
  loud: number,
  type: BiquadFilterType = "bandpass",
  rise = 0.02,
) {
  const c = audio();
  const s = c.createBufferSource();
  const f = c.createBiquadFilter();
  const g = c.createGain();
  const t = c.currentTime + at;
  s.buffer = noise;
  s.loop = true;
  f.type = type;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + length);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(loud, t + rise);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random());
  s.stop(t + length + 0.05);
}
const made: Record<string, (out: Out) => void> = {
  turn: (o) => hiss(o, 0, 1800, 5200, 0.16, 0.12, "bandpass", 0.05),
  pick(o) {
    tone(o, 0, 659, 0.5, 0.16);
    tone(o, 0.07, 988, 0.8, 0.14);
    hiss(o, 0, 5000, 9000, 0.35, 0.03);
  },
  up(o) {
    [523, 659, 784, 1047].forEach((hz, i) => tone(o, i * 0.08, hz, 0.7, 0.13));
  },
  down(o) {
    tone(o, 0, 392, 0.5, 0.16, "triangle", 370);
    tone(o, 0.16, 294, 0.9, 0.17, "triangle", 262);
  },
  heart(o) {
    for (const at of [0, 0.95, 1.9]) {
      tone(o, at, 74, 0.22, 0.9, "sine", 42);
      tone(o, at + 0.26, 62, 0.28, 0.7, "sine", 38);
    }
  },
  knock(o) {
    for (const at of [0, 0.24, 0.48]) {
      tone(o, at, 210, 0.12, 0.7, "triangle", 120);
      hiss(o, at, 900, 400, 0.06, 0.5);
    }
  },
  thunder(o) {
    hiss(o, 0, 2400, 300, 0.5, 0.5, "lowpass");
    hiss(o, 0.15, 320, 60, 3.4, 1, "lowpass", 0.25);
  },
  bell(o) {
    [1, 2, 2.76, 5.4].forEach((n, i) =>
      tone(o, 0, 440 * n, 3 / (i + 1), 0.28 / (i + 1)),
    );
  },
};
export function play(sound: Sound | string, volume: number) {
  const s = typeof sound === "string" ? { id: sound, volume: 100 } : sound;
  if (!volume || !s.volume) return;
  // Before the first touch a sound would only pile up and burst out later.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive)
    return;
  const c = audio();
  if (c.state !== "running") void c.resume();
  const gain = c.createGain();
  gain.gain.value = level(s, volume);
  gain.connect(c.destination);
  if (made[s.id]) return made[s.id](gain);
  assetUrl(s.id)
    .then((url) => fetch(url))
    .then((r) => r.arrayBuffer())
    .then((b) => c.decodeAudioData(b))
    .then((buffer) => {
      const source = c.createBufferSource();
      source.buffer = buffer;
      source.connect(gain);
      source.start();
    })
    .catch(() => {});
}
