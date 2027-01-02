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
// The song steps back while nothing but one line should be heard.
let hushed = false;
export function hush(on: boolean) {
  if (hushed === on) return;
  hushed = on;
  now?.volume(wanted?.level ?? 0);
}
// Full volume on the slider is still a soft one, so a phone at night is fine.
const soft = 0.55;
const level = (s: Sound, volume: number) =>
  (s.volume / 100) * (volume / 100) * soft;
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
    gain.gain.setTargetAtTime(hushed ? v * 0.12 : v, c.currentTime, 0.4);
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
// A small room, so a struck note rings on instead of stopping like a beeper.
let room: ConvolverNode | null = null;
function ring(out: Out, wet = 0.5) {
  const c = audio();
  if (!room) {
    const length = Math.round(c.sampleRate * 1.9);
    const air = c.createBuffer(2, length, c.sampleRate);
    for (let side = 0; side < 2; side++) {
      const data = air.getChannelData(side);
      let dull = 0;
      for (let i = 0; i < length; i++) {
        // The tail grows darker as it fades, the way a real room does.
        const left = 1 - i / length;
        dull += (Math.random() * 2 - 1 - dull) * (0.08 + 0.4 * left ** 3);
        data[i] = dull * left ** 3.2;
      }
    }
    room = c.createConvolver();
    room.buffer = air;
    room.connect(c.destination);
  }
  const send = c.createGain();
  send.gain.value = wet;
  out.connect(send).connect(room);
}
// A soft mallet on a wooden bar: a round body, short bright overtones, a
// touch of felt at the start, and never quite the same twice.
function strike(out: Out, at: number, hz: number, loud: number, length = 1.6) {
  const c = audio();
  const t = c.currentTime + at + Math.random() * 0.012;
  const force = loud * (0.9 + Math.random() * 0.2);
  const warm = c.createBiquadFilter();
  warm.type = "lowpass";
  warm.frequency.setValueAtTime(Math.min(4200, hz * 6), t);
  warm.frequency.exponentialRampToValueAtTime(hz * 1.6, t + length * 0.6);
  warm.connect(out);
  for (const [times, part, lasts] of [
    [1, 1, 1],
    [1.003, 0.35, 0.85],
    [2, 0.18, 0.45],
    [3.93, 0.1, 0.14],
  ]) {
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.value = hz * times;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(force * part, t + 0.009);
    g.gain.setTargetAtTime(0, t + 0.012, (length * lasts) / 4.5);
    o.connect(g).connect(warm);
    o.start(t);
    o.stop(t + length * lasts + 0.3);
  }
  hiss(out, at, 700, 300, 0.05, force * 0.22, "lowpass", 0.004);
}
const made: Record<string, (out: Out) => void> = {
  turn: (o) => hiss(o, 0, 1800, 5200, 0.16, 0.12, "bandpass", 0.05),
  // A blade or a fist that lands.
  hit(o) {
    tone(o, 0, 150, 0.24, 0.7, "triangle", 46);
    hiss(o, 0, 2800, 400, 0.13, 0.5);
  },
  // A card slides over the others.
  deal: (o) => {
    for (const at of [0, 0.085, 0.17])
      hiss(o, at, 2200, 6400, 0.13, 0.13, "bandpass", 0.03);
  },
  flip: (o) => hiss(o, 0, 900, 5200, 0.22, 0.2, "bandpass", 0.07),
  crack(o) {
    ring(o, 0.35);
    hiss(o, 0, 5200, 1400, 0.09, 0.3, "bandpass", 0.003);
    hiss(o, 0.06, 3600, 700, 0.16, 0.18, "bandpass", 0.003);
    tone(o, 0, 118, 0.5, 0.45, "triangle", 52);
  },
  pick(o) {
    ring(o);
    strike(o, 0, 294, 0.2);
    strike(o, 0.09, 440, 0.15, 1.9);
  },
  up(o) {
    ring(o);
    [294, 370, 440, 587].forEach((hz, i) =>
      strike(o, i * 0.11, hz, 0.15 + i * 0.01, 1.5),
    );
  },
  down(o) {
    ring(o);
    strike(o, 0, 294, 0.16, 1.4);
    strike(o, 0.2, 233, 0.17, 2.2);
  },
  heart(o) {
    for (const at of [0, 0.95, 1.9]) {
      tone(o, at, 74, 0.22, 0.9, "sine", 42);
      tone(o, at + 0.26, 62, 0.28, 0.7, "sine", 38);
    }
  },
  boom(o) {
    hiss(o, 0, 3200, 90, 1.1, 0.5, "lowpass");
    tone(o, 0, 96, 0.9, 0.6, "sine", 30);
    hiss(o, 0.35, 260, 50, 2.2, 0.3, "lowpass", 0.2);
  },
  beat(o) {
    for (const at of [0, 0.9]) {
      tone(o, at, 78, 0.22, 0.6, "sine", 42);
      tone(o, at + 0.24, 64, 0.28, 0.45, "sine", 38);
    }
  },
  dread(o) {
    tone(o, 0, 55, 3, 0.16, "sawtooth", 49);
    tone(o, 0, 58, 3, 0.2, "triangle", 46);
  },
  glow(o) {
    ring(o, 0.9);
    [440, 659, 587, 880].forEach((hz, i) => strike(o, i * 0.34, hz, 0.09, 2.4));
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
    // A bell of cast metal: its parts are not in tune, and the low ones stay.
    ring(o, 0.7);
    for (const [times, part, lasts] of [
      [0.5, 0.16, 4.5],
      [1, 0.2, 3.2],
      [1.19, 0.11, 2.4],
      [1.5, 0.07, 1.8],
      [2, 0.09, 1.4],
      [2.74, 0.04, 0.7],
    ])
      tone(o, 0, 392 * times, lasts, part);
    hiss(o, 0, 2600, 900, 0.07, 0.1, "bandpass", 0.004);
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
