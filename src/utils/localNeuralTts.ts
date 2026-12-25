export type LocalVoiceGender = 'female' | 'male';
export type SpeechLang = 'ko' | 'en';

export function detectSpeechLang(text: string): SpeechLang {
  const hangul = (text.match(/[\uAC00-\uD7A3\u3131-\u318E]/g) ?? []).length;
  const latin = (text.match(/[A-Za-z]/g) ?? []).length;
  if (latin === 0) return 'ko';
  if (hangul === 0) return 'en';
  return hangul / (hangul + latin) < 0.15 ? 'en' : 'ko';
}

const MODEL_ID = 'onnx-community/Supertonic-TTS-2-ONNX';
const VOICE_BASE = `https://huggingface.co/${MODEL_ID}/resolve/main/voices`;
const READY_STORAGE_KEY = 'hanok_local_ai_voice_ready_v1';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let cachedPipeline: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let loadingPromise: Promise<any> | null = null;

export function isLocalAiVoiceMarkedReady(): boolean {
  try {
    return window.localStorage.getItem(READY_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function isLocalAiVoiceLoaded(): boolean {
  return Boolean(cachedPipeline);
}

export interface DownloadProgress {
  percent: number;
  statusText: string;
}

export async function ensureLocalAiVoiceModel(
  onProgress?: (p: DownloadProgress) => void
): Promise<void> {
  if (cachedPipeline) {
    onProgress?.({ percent: 100, statusText: '준비 완료' });
    return;
  }
  if (loadingPromise) {
    await loadingPromise;
    return;
  }

  loadingPromise = (async () => {
    onProgress?.({ percent: 2, statusText: 'AI 엔진 불러오는 중...' });
    const cdnUrl = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const mod: any = await import(/* @vite-ignore */ cdnUrl);
    const { pipeline, env } = mod;
    // Use browser Cache API so the model is downloaded once and reused offline
    env.allowLocalModels = false;
    env.useBrowserCache = true;

    const fileProgress = new Map<string, { loaded: number; total: number }>();

    const tts = await pipeline('text-to-speech', MODEL_ID, {
      progress_callback: (info: Record<string, unknown>) => {
        const file = String(info.file ?? 'model');
        if (info.status === 'progress' && typeof info.total === 'number' && info.total > 0) {
          fileProgress.set(file, {
            loaded: Number(info.loaded ?? 0),
            total: info.total,
          });
          let loadedSum = 0;
          let totalSum = 0;
          fileProgress.forEach((v) => {
            loadedSum += v.loaded;
            totalSum += v.total;
          });
          const pct = totalSum > 0 ? Math.min(99, Math.round((loadedSum / totalSum) * 100)) : 50;
          onProgress?.({ percent: pct, statusText: `AI 음성 다운로드 중 ${pct}%` });
        } else if (info.status === 'ready') {
          onProgress?.({ percent: 100, statusText: '준비 완료' });
        }
      },
    });

    cachedPipeline = tts;
    try {
      window.localStorage.setItem(READY_STORAGE_KEY, '1');
    } catch {
      // ignore storage errors
    }
    onProgress?.({ percent: 100, statusText: '준비 완료' });
    return tts;
  })();

  try {
    await loadingPromise;
  } catch (err) {
    loadingPromise = null;
    throw err;
  }
}

export async function synthesizeLocalAiSpeechBlob(
  text: string,
  gender: LocalVoiceGender,
  speed = 1.0,
  lang?: SpeechLang
): Promise<Blob> {
  if (!cachedPipeline) {
    await ensureLocalAiVoiceModel();
  }
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) {
    throw new Error('읽을 문장이 비어 있습니다.');
  }
  const speakerFile = gender === 'male' ? 'M1.bin' : 'F1.bin';
  const resolvedLang = lang ?? detectSpeechLang(clean);
  const inputText = `<${resolvedLang}>${clean}</${resolvedLang}>`;
  const audio = await cachedPipeline(inputText, {
    speaker_embeddings: `${VOICE_BASE}/${speakerFile}`,
    num_inference_steps: 5,
    speed: Math.min(1.2, Math.max(0.8, speed)),
  });

  if (typeof audio?.toBlob === 'function') {
    return audio.toBlob() as Blob;
  }

  // Fallback WAV encoder from Float32Array + sampling_rate
  const samples: Float32Array = audio.audio;
  const sampleRate: number = audio.sampling_rate || 44100;
  return encodeWavBlob(samples, sampleRate);
}

function encodeWavBlob(samples: Float32Array, sampleRate: number): Blob {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}
