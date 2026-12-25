import { useCallback, useEffect, useState } from 'react';
import { BOOKS } from '../data/books';
import { INITIAL_GUESTBOOK } from '../data/companions';
import { Book, GuestbookEntry, LibraryStorage, PageHighlight, PageMemo, UserProfile } from '../types';
import { deleteCustomEpubBook, loadCustomEpubBooks, saveCustomEpubBook } from '../utils/epubStorage';

const STORAGE_KEY = 'hanok_library_v1';

const DEFAULT_STORAGE: LibraryStorage = {
  profile: {
    nickname: '지훈',
    title: '고전 탐험가',
    avatarId: 'avatar_modern_beige',
    accessory: 'none',
    companionId: 'seoyeon',
    xp: 0,
    points: 0,
    pagesReadCount: 0,
  },
  currentBookId: BOOKS[0].id,
  readingProgress: {
    chunhyang: 1,
    simcheong: 1,
    honggildong: 1,
    'hanja-story': 1,
    aesop: 1,
  },
  bookmarks: {},
  memos: [],
  highlights: [],
  guestbook: INITIAL_GUESTBOOK,
  fontSize: 'md',
  bgmEnabled: false,
};

function loadInitialStorage(): LibraryStorage {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STORAGE;
    const parsed = JSON.parse(raw) as Partial<LibraryStorage>;
    return {
      ...DEFAULT_STORAGE,
      ...parsed,
      profile: {
        ...DEFAULT_STORAGE.profile,
        ...(parsed.profile ?? {}),
      },
      readingProgress: {
        ...DEFAULT_STORAGE.readingProgress,
        ...(parsed.readingProgress ?? {}),
      },
      bookmarks: {
        ...DEFAULT_STORAGE.bookmarks,
        ...(parsed.bookmarks ?? {}),
      },
      memos: Array.isArray(parsed.memos) ? parsed.memos : DEFAULT_STORAGE.memos,
      highlights: Array.isArray(parsed.highlights) ? parsed.highlights : DEFAULT_STORAGE.highlights,
      guestbook: Array.isArray(parsed.guestbook) && parsed.guestbook.length > 0
        ? parsed.guestbook
        : DEFAULT_STORAGE.guestbook,
    };
  } catch {
    return DEFAULT_STORAGE;
  }
}

export function useLibraryStore() {
  const [store, setStore] = useState<LibraryStorage>(loadInitialStorage);
  const [customBooks, setCustomBooks] = useState<Book[]>([]);

  useEffect(() => {
    let active = true;
    loadCustomEpubBooks().then((list) => {
      if (active) setCustomBooks(list);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      // Ignore quota errors in private browsing
    }
  }, [store]);

  const setCurrentBook = useCallback((bookId: string, page?: number) => {
    setStore((prev) => ({
      ...prev,
      currentBookId: bookId,
      readingProgress:
        page !== undefined
          ? { ...prev.readingProgress, [bookId]: page }
          : prev.readingProgress,
    }));
  }, []);

  const setPage = useCallback((bookId: string, pageNumber: number) => {
    setStore((prev) => {
      const prevPage = prev.readingProgress[bookId] ?? 1;
      const gained = pageNumber !== prevPage ? 10 : 0;
      return {
        ...prev,
        readingProgress: {
          ...prev.readingProgress,
          [bookId]: pageNumber,
        },
        profile: {
          ...prev.profile,
          xp: prev.profile.xp + gained,
          points: prev.profile.points + gained * 5,
          pagesReadCount: prev.profile.pagesReadCount + (gained > 0 ? 1 : 0),
        },
      };
    });
  }, []);

  const toggleBookmark = useCallback((bookId: string, pageNumber: number) => {
    setStore((prev) => {
      const current = prev.bookmarks[bookId] ?? [];
      const exists = current.includes(pageNumber);
      const next = exists
        ? current.filter((p) => p !== pageNumber)
        : [...current, pageNumber].sort((a, b) => a - b);
      return {
        ...prev,
        bookmarks: {
          ...prev.bookmarks,
          [bookId]: next,
        },
      };
    });
  }, []);

  const addMemo = useCallback((bookId: string, pageNumber: number, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const now = new Date();
    const label = `${now.getMonth() + 1}/${now.getDate()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const newMemo: PageMemo = {
      id: `memo-${Date.now()}`,
      bookId,
      pageNumber,
      text: trimmed,
      createdAt: label,
    };
    setStore((prev) => ({
      ...prev,
      memos: [newMemo, ...prev.memos],
      profile: {
        ...prev.profile,
        xp: prev.profile.xp + 20,
        points: prev.profile.points + 50,
      },
    }));
  }, []);

  const deleteMemo = useCallback((id: string) => {
    setStore((prev) => ({
      ...prev,
      memos: prev.memos.filter((m) => m.id !== id),
    }));
  }, []);

  const toggleHighlight = useCallback((bookId: string, pageNumber: number, quote: string) => {
    setStore((prev) => {
      const exists = prev.highlights.find(
        (h) => h.bookId === bookId && h.pageNumber === pageNumber && h.quote === quote
      );
      if (exists) {
        return {
          ...prev,
          highlights: prev.highlights.filter((h) => h.id !== exists.id),
        };
      }
      const now = new Date();
      const label = `${now.getMonth() + 1}/${now.getDate()}`;
      const next: PageHighlight = {
        id: `hl-${Date.now()}`,
        bookId,
        pageNumber,
        quote,
        createdAt: label,
      };
      return {
        ...prev,
        highlights: [next, ...prev.highlights],
        profile: {
          ...prev.profile,
          xp: prev.profile.xp + 15,
          points: prev.profile.points + 30,
        },
      };
    });
  }, []);

  const addGuestbookEntry = useCallback((message: string, bookTitle?: string) => {
    const trimmed = message.trim();
    if (!trimmed) return;
    const now = new Date();
    const label = `방금 전 ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    setStore((prev) => {
      const entry: GuestbookEntry = {
        id: `gb-${Date.now()}`,
        author: prev.profile.nickname || '방문자',
        bookTitle,
        message: trimmed,
        timestamp: label,
        isUser: true,
      };
      return {
        ...prev,
        guestbook: [...prev.guestbook, entry].slice(-30),
        profile: {
          ...prev.profile,
          xp: prev.profile.xp + 15,
          points: prev.profile.points + 25,
        },
      };
    });
  }, []);

  const updateProfile = useCallback((patch: Partial<UserProfile>) => {
    setStore((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        ...patch,
      },
    }));
  }, []);

  const setFontSize = useCallback((fontSize: 'sm' | 'md' | 'lg') => {
    setStore((prev) => ({ ...prev, fontSize }));
  }, []);

  const toggleBgm = useCallback(() => {
    setStore((prev) => ({ ...prev, bgmEnabled: !prev.bgmEnabled }));
  }, []);

  const addCustomBook = useCallback(async (book: Book) => {
    await saveCustomEpubBook(book);
    setCustomBooks((prev) => [book, ...prev.filter((b) => b.id !== book.id)]);
    setStore((prev) => ({
      ...prev,
      currentBookId: book.id,
      readingProgress: {
        ...prev.readingProgress,
        [book.id]: 1,
      },
    }));
  }, []);

  const removeCustomBook = useCallback(async (bookId: string) => {
    await deleteCustomEpubBook(bookId);
    setCustomBooks((prev) => prev.filter((b) => b.id !== bookId));
    setStore((prev) => ({
      ...prev,
      currentBookId: prev.currentBookId === bookId ? BOOKS[0].id : prev.currentBookId,
    }));
  }, []);

  return {
    store,
    customBooks,
    setCurrentBook,
    setPage,
    toggleBookmark,
    addMemo,
    deleteMemo,
    toggleHighlight,
    addGuestbookEntry,
    updateProfile,
    setFontSize,
    toggleBgm,
    addCustomBook,
    removeCustomBook,
  };
}
