import { useEffect, useRef, useState } from 'react';

const STORAGE_KEY = 'hanok_auto_translate_v1';
const DEFAULT_WORKER_ORIGIN = 'https://hanok-library.justseoul.workers.dev';

function loadSavedEnabled(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function getApiOrigin(): string {
  return (
    import.meta.env.VITE_API_ORIGIN ||
    (window.location.hostname.endsWith('.workers.dev')
      ? window.location.origin
      : DEFAULT_WORKER_ORIGIN)
  );
}

async function googleTranslateDirect(text: string, tl: 'ko' | 'en' = 'ko'): Promise<string> {
  const endpoint = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${tl}&dt=t&q=${encodeURIComponent(text)}`;
  const res = await fetch(endpoint);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as unknown[];
  const segments = Array.isArray(data?.[0]) ? (data[0] as unknown[][]) : [];
  return segments
    .map((seg) => (typeof seg?.[0] === 'string' ? seg[0] : ''))
    .join('')
    .trim();
}

async function translateParagraphs(paragraphs: string[]): Promise<string[]> {
  // Primary: direct browser call to Google Translate (CORS *, user's own IP, fast & reliable)
  try {
    const results = await Promise.all(
      paragraphs.map((p) => {
        const clean = p.trim().slice(0, 1200);
        return clean ? googleTranslateDirect(clean, 'ko') : Promise.resolve('');
      })
    );
    if (results.some((t) => t.trim().length > 0)) {
      return results;
    }
  } catch {
    // Fall through to Worker backup
  }

  // Fallback: Worker proxy
  const res = await fetch(`${getApiOrigin()}/api/translate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ paragraphs, tl: 'ko' }),
  });
  if (!res.ok) throw new Error('번역 서버 응답 오류');
  const data = (await res.json()) as { translations?: string[] };
  if (!Array.isArray(data.translations) || !data.translations.some((t) => t.trim().length > 0)) {
    throw new Error('번역 결과를 불러오지 못했습니다.');
  }
  return data.translations;
}

interface UseAutoTranslateOptions {
  bookId: string;
  pageNumber: number;
  paragraphs: string[];
  isEnglishPage: boolean;
}

export function useAutoTranslate({
  bookId,
  pageNumber,
  paragraphs,
  isEnglishPage,
}: UseAutoTranslateOptions) {
  const [enabled, setEnabled] = useState<boolean>(loadSavedEnabled);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [translations, setTranslations] = useState<string[]>([]);

  const cacheRef = useRef<Map<string, string[]>>(new Map());

  const toggle = () => {
    setEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    if (!enabled || !isEnglishPage || paragraphs.length === 0) {
      setTranslations([]);
      setLoading(false);
      setError('');
      return;
    }

    const contentSig = paragraphs.map((p) => p.slice(0, 24)).join('|');
    const cacheKey = `${bookId}:${pageNumber}:${contentSig}`;
    const cached = cacheRef.current.get(cacheKey);
    if (cached && cached.length === paragraphs.length && cached.some((t) => t.trim().length > 0)) {
      setTranslations(cached);
      setLoading(false);
      setError('');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError('');

    translateParagraphs(paragraphs)
      .then((list) => {
        if (cancelled) return;
        cacheRef.current.set(cacheKey, list);
        setTranslations(list);
      })
      .catch(() => {
        if (cancelled) return;
        setError('자동번역을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
        setTranslations([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [bookId, enabled, isEnglishPage, pageNumber, paragraphs]);

  return {
    enabled,
    loading,
    error,
    translations,
    toggle,
  };
}
