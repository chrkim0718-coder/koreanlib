import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  detectSpeechLang,
  ensureLocalAiVoiceModel,
  isLocalAiVoiceLoaded,
  isLocalAiVoiceMarkedReady,
  SpeechLang,
  synthesizeLocalAiSpeechBlob,
} from '../utils/localNeuralTts';

export type SpeechRate = 0.85 | 1.0 | 1.15;
export type VoiceGender = 'female' | 'male';

const GENDER_STORAGE_KEY = 'hanok_tts_gender_v1';

function loadSavedGender(): VoiceGender {
  try {
    const raw = window.localStorage.getItem(GENDER_STORAGE_KEY);
    return raw === 'male' ? 'male' : 'female';
  } catch {
    return 'female';
  }
}

const KO_MALE_PATTERNS: RegExp[] = [
  /injoon|hyunsu|bongjin|gookmin|minsu|jinho/i,
  /\beddy\b/i,
  /\breed\b/i,
  /\brocko\b/i,
  /\bgrandpa\b/i,
  /male|남성/i,
];

const KO_FEMALE_PATTERNS: RegExp[] = [
  /\byuna\b|sunhi|sora|seoyeon|jiyun|heami/i,
  /google/i,
  /\bshelley\b|\bsandy\b|\bflo\b|\bgrandma\b/i,
  /female|여성/i,
];

const EN_MALE_PATTERNS: RegExp[] = [
  /guy|christopher|andrew|brian|daniel|alex|tom|aaron|arthur/i,
  /google uk english male/i,
  /\beddy\b|\breed\b|\brocko\b|\bgrandpa\b/i,
  /\bmale\b/i,
];

const EN_FEMALE_PATTERNS: RegExp[] = [
  /samantha|ava|zoe|aria|jenny|allison|karen|victoria|moira/i,
  /google us english|google uk english female/i,
  /\bshelley\b|\bsandy\b|\bflo\b|\bgrandma\b/i,
  /\bfemale\b/i,
];

function matchByPriority(
  voices: SpeechSynthesisVoice[],
  patterns: RegExp[]
): SpeechSynthesisVoice | null {
  for (const re of patterns) {
    const found = voices.find((v) => re.test(v.name));
    if (found) return found;
  }
  return null;
}

function normalizeSpeechText(text: string): string {
  // Replace intra-paragraph line breaks (e.g. poems) with a brief comma breath instead of a 1s+ pause
  return text
    .replace(/\r?\n+/g, ', ')
    .replace(/\s+/g, ' ')
    .replace(/,\s*,+/g, ',')
    .trim();
}

interface UseSpeechReaderOptions {
  bookId: string;
  pageNumber: number;
  totalPages: number;
  paragraphs: string[];
  onNextPage: () => void;
}

export function useSpeechReader({
  bookId,
  pageNumber,
  totalPages,
  paragraphs,
  onNextPage,
}: UseSpeechReaderOptions) {
  const synthSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;
  const supported = typeof window !== 'undefined';

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [rate, setRate] = useState<SpeechRate>(1.0);
  const [gender, setGenderState] = useState<VoiceGender>(loadSavedGender);
  const [autoNext, setAutoNext] = useState(true);
  const [activeParagraphIdx, setActiveParagraphIdx] = useState<number>(-1);
  const [localAiReady, setLocalAiReady] = useState<boolean>(
    () => isLocalAiVoiceLoaded() || isLocalAiVoiceMarkedReady()
  );
  const [localAiDownloading, setLocalAiDownloading] = useState(false);
  const [localAiProgress, setLocalAiProgress] = useState(0);
  const [localAiStatusText, setLocalAiStatusText] = useState('');
  const [localAiError, setLocalAiError] = useState('');
  const [, setVoicesReadyTick] = useState(0);

  const isSpeakingRef = useRef(false);
  const autoNextRef = useRef(autoNext);
  const rateRef = useRef(rate);
  const genderRef = useRef<VoiceGender>(gender);
  const activeIdxRef = useRef(-1);
  const localAiReadyRef = useRef(localAiReady);
  const onNextPageRef = useRef(onNextPage);
  const sessionRef = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  autoNextRef.current = autoNext;
  rateRef.current = rate;
  genderRef.current = gender;
  activeIdxRef.current = activeParagraphIdx;
  localAiReadyRef.current = localAiReady;
  onNextPageRef.current = onNextPage;

  useEffect(() => {
    if (!synthSupported) return;
    const onVoicesChanged = () => setVoicesReadyTick((n) => n + 1);
    window.speechSynthesis.getVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', onVoicesChanged);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', onVoicesChanged);
    };
  }, [synthSupported]);

  const stopAudioElement = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.ontimeupdate = null;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const downloadLocalAiVoice = useCallback(async () => {
    if (localAiDownloading) return;
    setLocalAiError('');
    setLocalAiDownloading(true);
    setLocalAiProgress(2);
    setLocalAiStatusText('AI 음성 준비 중...');
    try {
      await ensureLocalAiVoiceModel((p) => {
        setLocalAiProgress(p.percent);
        setLocalAiStatusText(p.statusText);
      });
      setLocalAiReady(true);
      localAiReadyRef.current = true;
    } catch (err) {
      setLocalAiError(
        err instanceof Error ? err.message : 'AI 음성 다운로드에 실패했습니다.'
      );
    } finally {
      setLocalAiDownloading(false);
    }
  }, [localAiDownloading]);

  const detectedLang = useMemo<SpeechLang>(
    () => detectSpeechLang(paragraphs.join(' ')),
    [paragraphs]
  );

  const pickVoiceForLang = useCallback(
    (
      lang: SpeechLang,
      targetGender: VoiceGender
    ): { voice: SpeechSynthesisVoice | null; matchedGender: boolean } => {
      if (!synthSupported) return { voice: null, matchedGender: false };
      const voices = window.speechSynthesis.getVoices();
      const prefix = lang === 'en' ? 'en' : 'ko';
      const pool = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
      if (pool.length === 0) return { voice: null, matchedGender: false };

      const malePatterns = lang === 'en' ? EN_MALE_PATTERNS : KO_MALE_PATTERNS;
      const femalePatterns = lang === 'en' ? EN_FEMALE_PATTERNS : KO_FEMALE_PATTERNS;

      if (targetGender === 'male') {
        const maleVoice = matchByPriority(pool, malePatterns);
        if (maleVoice) return { voice: maleVoice, matchedGender: true };
        const femaleVoice = matchByPriority(pool, femalePatterns);
        const alt = pool.find((v) => v !== femaleVoice);
        if (alt) return { voice: alt, matchedGender: false };
        return { voice: pool[0], matchedGender: false };
      }

      const femaleVoice = matchByPriority(pool, femalePatterns);
      if (femaleVoice) return { voice: femaleVoice, matchedGender: true };
      return { voice: pool[0], matchedGender: false };
    },
    [synthSupported]
  );

  const stop = useCallback(() => {
    sessionRef.current += 1;
    isSpeakingRef.current = false;
    setIsSpeaking(false);
    setActiveParagraphIdx(-1);
    stopAudioElement();
    if (synthSupported) {
      window.speechSynthesis.cancel();
    }
  }, [stopAudioElement, synthSupported]);

  const speakWithBrowserFallback = useCallback(
    (items: string[], mySession: number, startIndex = 0) => {
      if (!synthSupported || items.length === 0) {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        return;
      }

      window.speechSynthesis.cancel();
      const currentGender = genderRef.current;

      // Pre-queue all remaining paragraphs so browser TTS flows continuously with zero inter-line stall
      const slice = items.slice(startIndex);
      if (slice.length === 0) {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        return;
      }

      slice.forEach((rawText, offset) => {
        const idx = startIndex + offset;
        const clean = normalizeSpeechText(rawText);
        if (!clean) return;
        const paraLang = detectSpeechLang(clean);
        const { voice, matchedGender } = pickVoiceForLang(paraLang, currentGender);
        const utter = new SpeechSynthesisUtterance(clean);
        utter.lang = paraLang === 'en' ? 'en-US' : 'ko-KR';
        if (currentGender === 'male') {
          utter.pitch = matchedGender ? 0.94 : 0.55;
          utter.rate = matchedGender ? rateRef.current : Math.max(0.75, rateRef.current * 0.94);
        } else {
          utter.pitch = matchedGender ? 1.04 : 1.18;
          utter.rate = rateRef.current;
        }
        if (voice) utter.voice = voice;

        utter.onstart = () => {
          if (sessionRef.current !== mySession) return;
          setActiveParagraphIdx(idx);
        };

        const isLast = offset === slice.length - 1;
        if (isLast) {
          utter.onend = () => {
            if (sessionRef.current !== mySession || !isSpeakingRef.current) return;
            setActiveParagraphIdx(-1);
            if (autoNextRef.current && pageNumber < totalPages) {
              onNextPageRef.current();
            } else {
              isSpeakingRef.current = false;
              setIsSpeaking(false);
            }
          };
        }

        utter.onerror = () => {
          if (sessionRef.current !== mySession) return;
          isSpeakingRef.current = false;
          setIsSpeaking(false);
          setActiveParagraphIdx(-1);
        };

        window.speechSynthesis.speak(utter);
      });
    },
    [pageNumber, pickVoiceForLang, synthSupported, totalPages]
  );

  const speakWithLocalNeuralAi = useCallback(
    async (items: string[], mySession: number, startIndex = 0) => {
      try {
        if (!isLocalAiVoiceLoaded()) {
          setLocalAiDownloading(true);
          setLocalAiStatusText('로컬 AI 음성 불러오는 중...');
          await ensureLocalAiVoiceModel((p) => {
            setLocalAiProgress(p.percent);
            setLocalAiStatusText(p.statusText);
          });
          setLocalAiDownloading(false);
          setLocalAiReady(true);
          localAiReadyRef.current = true;
        }
      } catch {
        setLocalAiDownloading(false);
        if (sessionRef.current === mySession) {
          speakWithBrowserFallback(items, mySession, startIndex);
        }
        return;
      }

      const currentGender = genderRef.current;
      let nextBlobPromise: Promise<Blob> | null = null;

      for (let idx = startIndex; idx < items.length; idx++) {
        if (sessionRef.current !== mySession || !isSpeakingRef.current) return;
        setActiveParagraphIdx(idx);

        let blob: Blob;
        try {
          blob = nextBlobPromise
            ? await nextBlobPromise
            : await synthesizeLocalAiSpeechBlob(items[idx], currentGender, rateRef.current);
          nextBlobPromise = null;
        } catch {
          if (sessionRef.current === mySession) {
            speakWithBrowserFallback(items, mySession, idx);
          }
          return;
        }

        if (sessionRef.current !== mySession || !isSpeakingRef.current) return;

        // Pre-synthesize the next paragraph while current paragraph plays
        if (idx + 1 < items.length) {
          nextBlobPromise = synthesizeLocalAiSpeechBlob(
            items[idx + 1],
            currentGender,
            rateRef.current
          ).catch(() => null as unknown as Blob);
        }

        await new Promise<void>((resolve) => {
          stopAudioElement();
          const url = URL.createObjectURL(blob);
          objectUrlRef.current = url;
          const audio = new Audio(url);
          audio.playbackRate = rateRef.current;
          audioRef.current = audio;

          audio.onended = () => resolve();
          audio.onerror = () => resolve();
          audio.play().catch(() => resolve());
        });
      }

      if (sessionRef.current !== mySession || !isSpeakingRef.current) return;
      setActiveParagraphIdx(-1);
      if (autoNextRef.current && pageNumber < totalPages) {
        onNextPageRef.current();
      } else {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
      }
    },
    [pageNumber, speakWithBrowserFallback, stopAudioElement, totalPages]
  );

  const speakPage = useCallback(
    (items: string[], startIndex = 0) => {
      if (!supported || items.length === 0) return;

      const mySession = ++sessionRef.current;
      stopAudioElement();
      if (synthSupported) {
        window.speechSynthesis.cancel();
      }

      isSpeakingRef.current = true;
      setIsSpeaking(true);

      // For user-imported local EPUBs & Project Gutenberg English books: use local Supertonic 2 AI if downloaded, else browser TTS
      if (bookId.startsWith('epub-') || bookId.startsWith('gutenberg-')) {
        if (localAiReadyRef.current) {
          void speakWithLocalNeuralAi(items, mySession, startIndex);
        } else {
          speakWithBrowserFallback(items, mySession, startIndex);
        }
        return;
      }

      // For built-in classics, play pre-generated Neural AI voice (SunHiNeural / InJoonNeural)
      const currentGender = genderRef.current;
      const audioUrl = `/assets/tts/${currentGender}/${encodeURIComponent(bookId)}_${pageNumber}.mp3`;
      const audio = new Audio(audioUrl);
      audio.preload = 'auto';
      audio.playbackRate = rateRef.current;
      audioRef.current = audio;

      const lengths = items.map((p) => Math.max(1, p.length));
      const totalChars = lengths.reduce((a, b) => a + b, 0);
      const thresholds: number[] = [];
      let acc = 0;
      for (const len of lengths) {
        acc += len;
        thresholds.push(acc / totalChars);
      }

      setActiveParagraphIdx(0);

      audio.ontimeupdate = () => {
        if (sessionRef.current !== mySession) return;
        if (!audio.duration || !Number.isFinite(audio.duration)) return;
        const progress = audio.currentTime / audio.duration;
        const idx = thresholds.findIndex((t) => progress <= t);
        setActiveParagraphIdx(idx >= 0 ? idx : items.length - 1);
      };

      audio.onended = () => {
        if (sessionRef.current !== mySession) return;
        setActiveParagraphIdx(-1);
        if (autoNextRef.current && pageNumber < totalPages) {
          onNextPageRef.current();
        } else {
          isSpeakingRef.current = false;
          setIsSpeaking(false);
        }
      };

      audio.onerror = () => {
        if (sessionRef.current !== mySession) return;
        stopAudioElement();
        // If pre-generated MP3 is missing, use local AI if downloaded, else browser TTS
        if (localAiReadyRef.current) {
          void speakWithLocalNeuralAi(items, mySession, startIndex);
        } else {
          speakWithBrowserFallback(items, mySession, startIndex);
        }
      };

      audio.play().catch(() => {
        if (sessionRef.current !== mySession) return;
        stopAudioElement();
        if (localAiReadyRef.current) {
          void speakWithLocalNeuralAi(items, mySession, startIndex);
        } else {
          speakWithBrowserFallback(items, mySession, startIndex);
        }
      });
    },
    [
      bookId,
      pageNumber,
      speakWithBrowserFallback,
      speakWithLocalNeuralAi,
      stopAudioElement,
      supported,
      synthSupported,
      totalPages,
    ]
  );

  const toggle = useCallback(() => {
    if (!supported) return;
    if (isSpeakingRef.current) {
      stop();
    } else {
      speakPage(paragraphs, 0);
    }
  }, [paragraphs, speakPage, stop, supported]);

  const setGender = useCallback(
    (next: VoiceGender) => {
      genderRef.current = next;
      setGenderState(next);
      try {
        window.localStorage.setItem(GENDER_STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
      if (isSpeakingRef.current) {
        const resumeIdx = Math.max(0, activeIdxRef.current);
        speakPage(paragraphs, resumeIdx);
      }
    },
    [paragraphs, speakPage]
  );

  const cycleRate = useCallback(() => {
    const order: SpeechRate[] = [0.85, 1.0, 1.15];
    setRate((prev) => {
      const next = order[(order.indexOf(prev) + 1) % order.length];
      rateRef.current = next;
      if (audioRef.current) {
        audioRef.current.playbackRate = next;
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (!isSpeakingRef.current) return;
    const timer = window.setTimeout(() => {
      if (isSpeakingRef.current) {
        speakPage(paragraphs, 0);
      }
    }, 60);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, pageNumber]);

  useEffect(() => {
    return () => {
      sessionRef.current += 1;
      isSpeakingRef.current = false;
      stopAudioElement();
      if (synthSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [stopAudioElement, synthSupported]);

  return {
    supported,
    isSpeaking,
    rate,
    gender,
    detectedLang,
    autoNext,
    activeParagraphIdx,
    localAiReady,
    localAiDownloading,
    localAiProgress,
    localAiStatusText,
    localAiError,
    downloadLocalAiVoice,
    toggle,
    stop,
    setGender,
    cycleRate,
    toggleAutoNext: () => setAutoNext((v) => !v),
  };
}
