import { useEffect, useState } from 'react';
import { Book, BookChapter, BookPage } from '../types';

const DEFAULT_WORKER_ORIGIN = 'https://hanok-library.justseoul.workers.dev';

interface GutenbergPayload {
  chapters: BookChapter[];
  pages: BookPage[];
}

const memoryCache = new Map<number, GutenbergPayload>();

function getApiOrigin(): string {
  return (
    import.meta.env.VITE_API_ORIGIN ||
    (window.location.hostname.endsWith('.workers.dev')
      ? window.location.origin
      : DEFAULT_WORKER_ORIGIN)
  );
}

export function useGutenbergBook(book: Book) {
  const gid = book.gutenbergId;
  const [payload, setPayload] = useState<GutenbergPayload | null>(() =>
    gid ? memoryCache.get(gid) ?? null : null
  );
  const [loading, setLoading] = useState<boolean>(Boolean(gid && !memoryCache.has(gid)));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!gid) {
      setPayload(null);
      setLoading(false);
      setError('');
      return;
    }

    const cached = memoryCache.get(gid);
    if (cached) {
      setPayload(cached);
      setLoading(false);
      setError('');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError('');
    setPayload(null);

    fetch(`${getApiOrigin()}/api/gutenberg/${gid}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('구텐베르크 원문을 불러오지 못했습니다.');
        return (await res.json()) as GutenbergPayload;
      })
      .then((data) => {
        if (cancelled) return;
        if (!Array.isArray(data.pages) || data.pages.length === 0) {
          throw new Error('원문 본문이 비어 있습니다.');
        }
        memoryCache.set(gid, data);
        setPayload(data);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : '원문 불러오기 오류');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [gid]);

  const resolvedBook: Book =
    gid && payload
      ? {
          ...book,
          chapters: payload.chapters,
          pages: payload.pages,
        }
      : book;

  return { resolvedBook, loading, error };
}
