import { useCallback, useEffect, useRef, useState } from 'react';

export type AmbientId = 'campfire' | 'singingBowl' | 'rain' | 'wind' | 'chime';

export interface AmbientChannel {
  id: AmbientId;
  label: string;
  emoji: string;
  description: string;
}

export const AMBIENT_CHANNELS: AmbientChannel[] = [
  { id: 'campfire', label: '모닥불 · 화로', emoji: '🔥', description: '타닥타닥 따뜻한 장작 타는 소리' },
  { id: 'singingBowl', label: '싱잉볼', emoji: '🔔', description: '마음을 가라앉히는 깊은 울림' },
  { id: 'rain', label: '처마 빗소리', emoji: '🌧️', description: '한옥 기와 위로 내리는 잔잔한 비' },
  { id: 'wind', label: '대나무 바람', emoji: '🍃', description: '후원 대나무 숲을 스치는 바람' },
  { id: 'chime', label: '처마 풍경', emoji: '🎐', description: '바람결에 은은히 울리는 풍경 소리' },
];

type ChannelLevels = Record<AmbientId, number>; // 0 = off, 0..1 = volume

interface RunningNodes {
  stop: () => void;
  setVolume: (v: number) => void;
}

function createNoiseBuffer(ctx: AudioContext, seconds = 3): AudioBuffer {
  const len = ctx.sampleRate * seconds;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    // Soft pink/brownish noise
    last = (last + 0.04 * white) / 1.04;
    data[i] = last * 3.2;
  }
  return buf;
}

function startCampfire(ctx: AudioContext, master: GainNode, initialVol: number): RunningNodes {
  const gain = ctx.createGain();
  gain.gain.value = initialVol * 0.65;
  gain.connect(master);

  // Warm hearth rumble
  const src = ctx.createBufferSource();
  src.buffer = createNoiseBuffer(ctx, 4);
  src.loop = true;

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 340;

  src.connect(lp);
  lp.connect(gain);
  src.start();

  // Gentle wooden crackles
  const crackleTimer = window.setInterval(() => {
    if (ctx.state !== 'running' || gain.gain.value <= 0.01) return;
    if (Math.random() > 0.62) return;
    const now = ctx.currentTime;
    const popBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.025), ctx.sampleRate);
    const d = popBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length * 0.22));
    }
    const pop = ctx.createBufferSource();
    pop.buffer = popBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1200 + Math.random() * 2400;
    bp.Q.value = 1.6;
    const popGain = ctx.createGain();
    popGain.gain.setValueAtTime((0.18 + Math.random() * 0.35) * gain.gain.value, now);
    pop.connect(bp);
    bp.connect(popGain);
    popGain.connect(master);
    pop.start(now);
  }, 190);

  return {
    setVolume: (v) => {
      gain.gain.setTargetAtTime(v * 0.65, ctx.currentTime, 0.12);
    },
    stop: () => {
      window.clearInterval(crackleTimer);
      try {
        src.stop();
      } catch {
        // ignore
      }
      gain.disconnect();
    },
  };
}

function startSingingBowl(ctx: AudioContext, master: GainNode, initialVol: number): RunningNodes {
  const gain = ctx.createGain();
  gain.gain.value = initialVol * 0.38;
  gain.connect(master);

  const strikeBowl = () => {
    if (ctx.state !== 'running' || gain.gain.value <= 0.01) return;
    const now = ctx.currentTime;
    const baseFreqs = [174, 216, 256, 288];
    const f0 = baseFreqs[Math.floor(Math.random() * baseFreqs.length)];
    const partials = [
      { ratio: 1, amp: 0.55, dur: 8.5 },
      { ratio: 1.004, amp: 0.35, dur: 8.2 }, // warm meditative beating
      { ratio: 2.756, amp: 0.18, dur: 5.2 },
      { ratio: 5.404, amp: 0.06, dur: 3.1 },
    ];
    for (const p of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0 * p.ratio, now);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(p.amp, now + 0.08);
      env.gain.exponentialRampToValueAtTime(0.0001, now + p.dur);
      osc.connect(env);
      env.connect(gain);
      osc.start(now);
      osc.stop(now + p.dur + 0.1);
    }
  };

  strikeBowl();
  const timer = window.setInterval(strikeBowl, 7800);

  return {
    setVolume: (v) => {
      gain.gain.setTargetAtTime(v * 0.38, ctx.currentTime, 0.15);
    },
    stop: () => {
      window.clearInterval(timer);
      gain.disconnect();
    },
  };
}

function startRain(ctx: AudioContext, master: GainNode, initialVol: number): RunningNodes {
  const gain = ctx.createGain();
  gain.gain.value = initialVol * 0.45;
  gain.connect(master);

  const src = ctx.createBufferSource();
  src.buffer = createNoiseBuffer(ctx, 4);
  src.loop = true;

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 650;

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 3400;

  src.connect(hp);
  hp.connect(lp);
  lp.connect(gain);
  src.start();

  return {
    setVolume: (v) => {
      gain.gain.setTargetAtTime(v * 0.45, ctx.currentTime, 0.12);
    },
    stop: () => {
      try {
        src.stop();
      } catch {
        // ignore
      }
      gain.disconnect();
    },
  };
}

function startWind(ctx: AudioContext, master: GainNode, initialVol: number): RunningNodes {
  const gain = ctx.createGain();
  gain.gain.value = initialVol * 0.35;
  gain.connect(master);

  const src = ctx.createBufferSource();
  src.buffer = createNoiseBuffer(ctx, 4);
  src.loop = true;

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 460;
  bp.Q.value = 2.8;

  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.14;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 180;
  lfo.connect(lfoGain);
  lfoGain.connect(bp.frequency);

  src.connect(bp);
  bp.connect(gain);
  src.start();
  lfo.start();

  return {
    setVolume: (v) => {
      gain.gain.setTargetAtTime(v * 0.35, ctx.currentTime, 0.15);
    },
    stop: () => {
      try {
        src.stop();
        lfo.stop();
      } catch {
        // ignore
      }
      gain.disconnect();
    },
  };
}

function startChime(ctx: AudioContext, master: GainNode, initialVol: number): RunningNodes {
  const gain = ctx.createGain();
  gain.gain.value = initialVol * 0.22;
  gain.connect(master);

  // Korean pentatonic scale (궁·상·각·치·우)
  const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

  const ring = () => {
    if (ctx.state !== 'running' || gain.gain.value <= 0.01) return;
    if (Math.random() > 0.65) return;
    const now = ctx.currentTime;
    const freq = notes[Math.floor(Math.random() * notes.length)];
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.45, now + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);
    osc.connect(env);
    env.connect(gain);
    osc.start(now);
    osc.stop(now + 3.5);
  };

  ring();
  const timer = window.setInterval(ring, 2600);

  return {
    setVolume: (v) => {
      gain.gain.setTargetAtTime(v * 0.22, ctx.currentTime, 0.12);
    },
    stop: () => {
      window.clearInterval(timer);
      gain.disconnect();
    },
  };
}

export function useAmbientMixer() {
  const [levels, setLevels] = useState<ChannelLevels>({
    campfire: 0,
    singingBowl: 0,
    rain: 0,
    wind: 0,
    chime: 0,
  });

  const ctxRef = useRef<AudioContext | null>(null);
  const masterRef = useRef<GainNode | null>(null);
  const runningRef = useRef<Partial<Record<AmbientId, RunningNodes>>>({});

  const ensureContext = useCallback(() => {
    if (!ctxRef.current) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = 0.85;
      master.connect(ctx.destination);
      ctxRef.current = ctx;
      masterRef.current = master;
    }
    if (ctxRef.current.state === 'suspended') {
      ctxRef.current.resume().catch(() => {});
    }
    return { ctx: ctxRef.current, master: masterRef.current! };
  }, []);

  const setChannelLevel = useCallback(
    (id: AmbientId, value: number) => {
      const clamped = Math.min(1, Math.max(0, value));
      setLevels((prev) => ({ ...prev, [id]: clamped }));

      if (clamped <= 0.005) {
        const existing = runningRef.current[id];
        if (existing) {
          existing.stop();
          delete runningRef.current[id];
        }
        return;
      }

      const { ctx, master } = ensureContext();
      const existing = runningRef.current[id];
      if (existing) {
        existing.setVolume(clamped);
        return;
      }

      if (id === 'campfire') runningRef.current[id] = startCampfire(ctx, master, clamped);
      else if (id === 'singingBowl') runningRef.current[id] = startSingingBowl(ctx, master, clamped);
      else if (id === 'rain') runningRef.current[id] = startRain(ctx, master, clamped);
      else if (id === 'wind') runningRef.current[id] = startWind(ctx, master, clamped);
      else if (id === 'chime') runningRef.current[id] = startChime(ctx, master, clamped);
    },
    [ensureContext]
  );

  const toggleChannel = useCallback(
    (id: AmbientId) => {
      setLevels((prev) => {
        const next = prev[id] > 0 ? 0 : 0.65;
        window.setTimeout(() => setChannelLevel(id, next), 0);
        return prev;
      });
    },
    [setChannelLevel]
  );

  const stopAll = useCallback(() => {
    (Object.keys(runningRef.current) as AmbientId[]).forEach((k) => {
      runningRef.current[k]?.stop();
      delete runningRef.current[k];
    });
    setLevels({ campfire: 0, singingBowl: 0, rain: 0, wind: 0, chime: 0 });
  }, []);

  useEffect(() => {
    return () => {
      (Object.keys(runningRef.current) as AmbientId[]).forEach((k) => {
        runningRef.current[k]?.stop();
      });
      ctxRef.current?.close().catch(() => {});
    };
  }, []);

  const activeCount = Object.values(levels).filter((v) => v > 0).length;

  return {
    levels,
    activeCount,
    setChannelLevel,
    toggleChannel,
    stopAll,
  };
}
