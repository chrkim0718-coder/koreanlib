import { useCallback, useEffect, useRef, useState } from 'react';

export type SpeechRate = 0.85 | 1.0 | 1.15;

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
  const supported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [rate, setRate] = useState<SpeechRate>(1.0);
  const [autoNext, setAutoNext] = useState(true);
  const [activeParagraphIdx, setActiveParagraphIdx] = useState<number>(-1);

  const isSpeakingRef = useRef(false);
  const autoNextRef = useRef(autoNext);
  const rateRef = useRef(rate);
  const onNextPageRef = useRef(onNextPage);
  const sessionRef = useRef(0);

  autoNextRef.current = autoNext;
  rateRef.current = rate;
  onNextPageRef.current = onNextPage;

  const pickKoreanVoice = useCallback((): SpeechSynthesisVoice | null => {
    if (!supported) return null;
    const voices = window.speechSynthesis.getVoices();
    const ko = voices.filter((v) => v.lang.toLowerCase().startsWith('ko'));
    if (ko.length === 0) return null;
    // Prefer natural / enhanced Korean voices when available
    return (
      ko.find((v) => /yuna|sora|sunhi|google/i.test(v.name)) ??
      ko[0]
    );
  }, [supported]);

  const stop = useCallback(() => {
    sessionRef.current += 1;
    isSpeakingRef.current = false;
    setIsSpeaking(false);
    setActiveParagraphIdx(-1);
    if (supported) {
      window.speechSynthesis.cancel();
    }
  }, [supported]);

  const speakPage = useCallback(
    (items: string[], startIndex = 0) => {
      if (!supported || items.length === 0) return;

      const mySession = ++sessionRef.current;
      window.speechSynthesis.cancel();
      isSpeakingRef.current = true;
      setIsSpeaking(true);

      const voice = pickKoreanVoice();

      const speakAt = (idx: number) => {
        if (sessionRef.current !== mySession || !isSpeakingRef.current) return;

        if (idx >= items.length) {
          setActiveParagraphIdx(-1);
          if (autoNextRef.current && pageNumber < totalPages) {
            onNextPageRef.current();
          } else {
            isSpeakingRef.current = false;
            setIsSpeaking(false);
          }
          return;
        }

        setActiveParagraphIdx(idx);
        const utter = new SpeechSynthesisUtterance(items[idx]);
        utter.lang = 'ko-KR';
        utter.rate = rateRef.current;
        utter.pitch = 1.0;
        if (voice) utter.voice = voice;

        utter.onend = () => {
          if (sessionRef.current !== mySession) return;
          speakAt(idx + 1);
        };
        utter.onerror = () => {
          if (sessionRef.current !== mySession) return;
          isSpeakingRef.current = false;
          setIsSpeaking(false);
          setActiveParagraphIdx(-1);
        };

        window.speechSynthesis.speak(utter);
      };

      speakAt(startIndex);
    },
    [pageNumber, pickKoreanVoice, supported, totalPages]
  );

  const toggle = useCallback(() => {
    if (!supported) return;
    if (isSpeakingRef.current) {
      stop();
    } else {
      speakPage(paragraphs, 0);
    }
  }, [paragraphs, speakPage, stop, supported]);

  const cycleRate = useCallback(() => {
    const order: SpeechRate[] = [0.85, 1.0, 1.15];
    setRate((prev) => {
      const next = order[(order.indexOf(prev) + 1) % order.length];
      rateRef.current = next;
      return next;
    });
  }, []);

  // If page changes while speaking, automatically read the newly opened page
  useEffect(() => {
    if (!isSpeakingRef.current) return;
    const timer = window.setTimeout(() => {
      if (isSpeakingRef.current) {
        speakPage(paragraphs, 0);
      }
    }, 220);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, pageNumber]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      sessionRef.current += 1;
      isSpeakingRef.current = false;
      if (supported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [supported]);

  return {
    supported,
    isSpeaking,
    rate,
    autoNext,
    activeParagraphIdx,
    toggle,
    stop,
    cycleRate,
    toggleAutoNext: () => setAutoNext((v) => !v),
  };
}
