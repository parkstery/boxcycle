/**
 * 성취 연출 소리(Chief 2026-12-17 「인터벌과 새도로 완주 시 화면 연출과 함께 사운드도 동반하도록」).
 *
 * 녹음 파일 없이 Web Audio 로 합성한다. 주행 설정 「효과음」(기본 꺼짐)이 켜져 있을 때만 부른다(Chief 12-18) —
 * 판단은 부르는 쪽(IntervalCompleteCelebration·NewRoadCelebration)이 한다. 기존 주행 효과음과 서로 끊지 않는다.
 *
 * - intervalRepeat: 반복 한 번 완료 — 밝은 두 음 「딩-동」
 * - intervalComplete: 인터벌 완주 — 휙(충격파) + 상승 팡파르 + 화음 + 반짝임(색종이)
 * - newRoad: 새 도로 — 상승 휙(혜성) → 쾅(끝점 섬광) → 똑딱(숫자 올라감) → 쿵(도장) → 차임(합계 막대)
 *   시각은 NEW_ROAD_FX 와 같은 순서.
 */
import { NEW_ROAD_FX } from "./newRoadCelebration";
import { RIDE_CALENDAR_FX } from "./rideCalendar";

export type CelebrationSoundKind = "intervalRepeat" | "intervalComplete" | "newRoad" | "calendarStamp";

let ctxShared: AudioContext | null = null;

function context(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const Ctor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!ctxShared || ctxShared.state === "closed") ctxShared = new Ctor();
    return ctxShared;
  } catch {
    ctxShared = null;
    return null;
  }
}

type Voice = { stop: (at?: number) => void };

function tone(
  ctx: AudioContext, out: AudioNode, at: number,
  o: { freq: number; to?: number; dur: number; type?: OscillatorType; gain?: number; attack?: number },
): Voice {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.freq, at);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, at + o.dur);
  const peak = o.gain ?? 0.3;
  const attack = o.attack ?? 0.01;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + o.dur);
  osc.connect(g);
  g.connect(out);
  osc.start(at);
  osc.stop(at + o.dur + 0.05);
  return { stop: (when) => { try { osc.stop(when ?? 0); } catch { /* 이미 멈춤 */ } } };
}

let noiseBuffer: AudioBuffer | null = null;
function noise(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  noiseBuffer = buf;
  return buf;
}

/** 걸러진 잡음 — 휙(주파수가 from→to 로 쓸려 감)·쾅의 터짐·도장 딸깍. */
function sweep(
  ctx: AudioContext, out: AudioNode, at: number,
  o: { from: number; to: number; dur: number; gain: number; q?: number; type?: BiquadFilterType; attack?: number },
): Voice {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = o.type ?? "bandpass";
  f.Q.value = o.q ?? 1.2;
  f.frequency.setValueAtTime(o.from, at);
  f.frequency.exponentialRampToValueAtTime(o.to, at + o.dur);
  const g = ctx.createGain();
  const attack = o.attack ?? o.dur * 0.8;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(o.gain, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + o.dur);
  src.connect(f);
  f.connect(g);
  g.connect(out);
  src.start(at);
  src.stop(at + o.dur + 0.05);
  return { stop: (when) => { try { src.stop(when ?? 0); } catch { /* 이미 멈춤 */ } } };
}

const NOTE = { C5: 523.25, E5: 659.25, G5: 783.99, B5: 987.77, C6: 1046.5, D6: 1174.66, E6: 1318.51, G6: 1567.98, A6: 1760 };

function schedule(kind: CelebrationSoundKind, ctx: AudioContext, out: AudioNode, t0: number): Voice[] {
  const v: Voice[] = [];
  if (kind === "intervalRepeat") {
    v.push(tone(ctx, out, t0, { freq: NOTE.E6, dur: 0.16, type: "triangle", gain: 0.35 }));
    v.push(tone(ctx, out, t0 + 0.11, { freq: NOTE.A6, dur: 0.28, type: "triangle", gain: 0.35 }));
    return v;
  }
  if (kind === "intervalComplete") {
    v.push(sweep(ctx, out, t0 + 0.1, { from: 300, to: 2600, dur: 0.55, gain: 0.22 }));
    [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6].forEach((f, i) => {
      v.push(tone(ctx, out, t0 + 0.25 + i * 0.11, { freq: f, dur: 0.22, type: "triangle", gain: 0.3 }));
    });
    for (const f of [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6]) {
      v.push(tone(ctx, out, t0 + 0.72, { freq: f, dur: 1.4, type: "sine", gain: 0.16, attack: 0.03 }));
      v.push(tone(ctx, out, t0 + 0.72, { freq: f * 2, dur: 0.9, type: "triangle", gain: 0.04, attack: 0.03 }));
    }
    for (let i = 0; i < 7; i += 1) {
      v.push(tone(ctx, out, t0 + 0.9 + i * 0.17, { freq: [NOTE.E6, NOTE.G6, NOTE.A6, NOTE.D6][i % 4] * 1.5, dur: 0.12, type: "sine", gain: 0.08 }));
    }
    return v;
  }
  if (kind === "calendarStamp") {
    const s = (ms: number) => t0 + ms / 1000;
    const fx = RIDE_CALENDAR_FX;
    // 휙 — 도장이 떨어짐, 쾅 — 칸에 찍힘, 똑딱 — 이번 달 거리가 올라감
    v.push(sweep(ctx, out, s(fx.drop), { from: 1800, to: 320, dur: (fx.stamp - fx.drop) / 1000, gain: 0.16, q: 1.5 }));
    v.push(tone(ctx, out, s(fx.stamp), { freq: 110, to: 46, dur: 0.4, type: "sine", gain: 0.85, attack: 0.004 }));
    v.push(sweep(ctx, out, s(fx.stamp), { from: 2400, to: 800, dur: 0.08, gain: 0.32, type: "bandpass", q: 0.8, attack: 0.003 }));
    for (let i = 0; i < 6; i += 1) {
      v.push(tone(ctx, out, s(fx.stamp) + 0.06 + i * (fx.countMs / 1000 / 6), { freq: 1000 + i * 110, dur: 0.04, type: "square", gain: 0.045, attack: 0.003 }));
    }
    return v;
  }
  // newRoad
  const s = (ms: number) => t0 + ms / 1000;
  const fx = NEW_ROAD_FX;
  const drawSec = (fx.drawEnd - fx.drawStart) / 1000;
  v.push(sweep(ctx, out, s(fx.drawStart), { from: 260, to: 3400, dur: drawSec, gain: 0.3, q: 2 }));
  v.push(tone(ctx, out, s(fx.drawStart), { freq: 180, to: 720, dur: drawSec, type: "sawtooth", gain: 0.05, attack: drawSec * 0.9 }));
  // 쾅 — 낮은 울림 + 터지는 잡음
  v.push(tone(ctx, out, s(fx.burst), { freq: 120, to: 38, dur: 0.9, type: "sine", gain: 0.8, attack: 0.005 }));
  v.push(sweep(ctx, out, s(fx.burst), { from: 5000, to: 600, dur: 0.6, gain: 0.45, type: "lowpass", q: 0.7, attack: 0.008 }));
  // 똑딱 — 숫자가 올라가는 동안 점점 높아짐
  for (let i = 0; i < 10; i += 1) {
    v.push(tone(ctx, out, s(fx.hero) + i * (fx.countMs / 1000 / 10), { freq: 900 + i * 90, dur: 0.04, type: "square", gain: 0.05, attack: 0.003 }));
  }
  // 쿵 — 도장
  v.push(tone(ctx, out, s(fx.stamp), { freq: 95, to: 45, dur: 0.35, type: "sine", gain: 0.9, attack: 0.004 }));
  v.push(sweep(ctx, out, s(fx.stamp), { from: 2500, to: 900, dur: 0.08, gain: 0.35, type: "bandpass", q: 0.8, attack: 0.003 }));
  // 차임 — 합계 막대
  [NOTE.G5, NOTE.B5, NOTE.D6, NOTE.G6].forEach((f, i) => {
    v.push(tone(ctx, out, s(fx.bar) + i * 0.09, { freq: f, dur: 0.6, type: "triangle", gain: 0.2 }));
  });
  return v;
}

/** 재생하고, 건너뛰기에 쓸 멈춤 함수를 돌려준다. 소리를 낼 수 없는 환경이면 아무것도 하지 않는다. */
export function playCelebrationSound(kind: CelebrationSoundKind): () => void {
  const ctx = context();
  if (!ctx) return () => {};
  let voices: Voice[] = [];
  let master: GainNode | null = null;
  let cancelled = false;
  void ctx.resume().then(() => {
    if (cancelled) return;
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
    voices = schedule(kind, ctx, master, ctx.currentTime + 0.02);
  }).catch(() => { /* 자동 재생 제한 */ });
  return () => {
    cancelled = true;
    if (master) {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(0, now + 0.12);
    }
    for (const voice of voices) voice.stop(ctx.currentTime + 0.15);
    voices = [];
  };
}
