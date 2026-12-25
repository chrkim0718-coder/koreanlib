import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  BookText,
  Bookmark,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Headphones,
  Highlighter,
  Home,
  Languages,
  Library,
  List,
  MessageSquarePlus,
  MoreHorizontal,
  Palette,
  PenLine,
  Search,
  Send,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { BOOKS } from '../data/books';
import { COMPANION_READERS, DAILY_CALENDAR_QUOTES } from '../data/companions';
import { useAutoTranslate } from '../hooks/useAutoTranslate';
import { useGutenbergBook } from '../hooks/useGutenbergBook';
import { useSpeechReader } from '../hooks/useSpeechReader';
import { Book, LibraryStorage, ScreenId } from '../types';
import { parseEpubFile } from '../utils/epubParser';

interface ReaderScreenProps {
  store: LibraryStorage;
  customBooks: Book[];
  onNavigate: (screen: ScreenId) => void;
  onSelectBook: (bookId: string, page?: number) => void;
  onSetPage: (bookId: string, pageNumber: number) => void;
  onToggleBookmark: (bookId: string, pageNumber: number) => void;
  onAddMemo: (bookId: string, pageNumber: number, text: string) => void;
  onDeleteMemo: (id: string) => void;
  onToggleHighlight: (bookId: string, pageNumber: number, quote: string) => void;
  onSelectCompanion: (companionId: string) => void;
  onSetFontSize: (size: 'sm' | 'md' | 'lg') => void;
  onToggleBgm: () => void;
  onAddCustomBook: (book: Book) => Promise<void>;
  onDeleteCustomBook: (bookId: string) => Promise<void>;
  bgmTitle?: string;
  onNextBgm?: () => void;
  ambientControl?: React.ReactNode;
}

type ModalMode = null | 'shelf' | 'chapters' | 'records';

interface ReaderPanelState {
  commentary: boolean;
  companion: boolean;
  calendar: boolean;
}

const PANEL_STORAGE_KEY = 'hanok_reader_panels_v1';
const DEFAULT_PANELS: ReaderPanelState = {
  commentary: false,
  companion: false,
  calendar: false,
};

function loadPanelState(): ReaderPanelState {
  try {
    const raw = window.localStorage.getItem(PANEL_STORAGE_KEY);
    if (!raw) return DEFAULT_PANELS;
    const parsed = JSON.parse(raw) as Partial<ReaderPanelState>;
    return {
      commentary: Boolean(parsed.commentary),
      companion: Boolean(parsed.companion),
      calendar: Boolean(parsed.calendar),
    };
  } catch {
    return DEFAULT_PANELS;
  }
}

export const ReaderScreen: React.FC<ReaderScreenProps> = ({
  store,
  customBooks,
  onNavigate,
  onSelectBook,
  onSetPage,
  onToggleBookmark,
  onAddMemo,
  onDeleteMemo,
  onToggleHighlight,
  onSelectCompanion,
  onSetFontSize,
  onToggleBgm,
  onAddCustomBook,
  onDeleteCustomBook,
  bgmTitle,
  onNextBgm,
  ambientControl,
}) => {
  const allBooks = useMemo(() => [...customBooks, ...BOOKS], [customBooks]);
  const rawBook = useMemo(
    () => allBooks.find((b) => b.id === store.currentBookId) ?? BOOKS[0],
    [allBooks, store.currentBookId]
  );
  const { resolvedBook: book, loading: gutenbergLoading, error: gutenbergError } = useGutenbergBook(rawBook);
  const epubInputRef = useRef<HTMLInputElement | null>(null);
  const [epubImporting, setEpubImporting] = useState(false);
  const [epubError, setEpubError] = useState('');
  const totalPages = book.pages.length;
  const currentPageNum = Math.min(
    Math.max(store.readingProgress[book.id] ?? 1, 1),
    totalPages
  );
  const page = book.pages[currentPageNum - 1] ?? book.pages[0];

  const companion =
    COMPANION_READERS.find((c) => c.id === store.profile.companionId) ??
    COMPANION_READERS[0];

  const isBookmarked = (store.bookmarks[book.id] ?? []).includes(currentPageNum);
  const isHighlighted = store.highlights.some(
    (h) =>
      h.bookId === book.id &&
      h.pageNumber === currentPageNum &&
      h.quote === page.featuredQuote
  );
  const pageMemos = store.memos.filter(
    (m) => m.bookId === book.id && m.pageNumber === currentPageNum
  );

  const [showMemoBox, setShowMemoBox] = useState(false);
  const [memoDraft, setMemoDraft] = useState('');
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiReply, setAiReply] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiQuota, setAiQuota] = useState<{ remaining: number; limit: number } | null>(null);
  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [shelfGenre, setShelfGenre] = useState<string>('all');
  const [calendarIdx, setCalendarIdx] = useState(0);
  const [panels, setPanels] = useState<ReaderPanelState>(loadPanelState);

  useEffect(() => {
    try {
      window.localStorage.setItem(PANEL_STORAGE_KEY, JSON.stringify(panels));
    } catch {
      // ignore storage quota errors
    }
  }, [panels]);

  const togglePanel = (key: keyof ReaderPanelState) => {
    setPanels((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const calendarItem = DAILY_CALENDAR_QUOTES[calendarIdx % DAILY_CALENDAR_QUOTES.length];
  const progressPercent = Math.round((currentPageNum / totalPages) * 100);

  const tts = useSpeechReader({
    bookId: book.id,
    pageNumber: currentPageNum,
    totalPages,
    paragraphs: page.paragraphs,
    onNextPage: () => {
      if (currentPageNum < totalPages) {
        onSetPage(book.id, currentPageNum + 1);
      }
    },
  });

  const autoTranslate = useAutoTranslate({
    bookId: book.id,
    pageNumber: currentPageNum,
    paragraphs: page.paragraphs,
    isEnglishPage: tts.detectedLang === 'en',
  });

  const goChapter = (delta: number) => {
    const idx = book.chapters.findIndex((c) => c.index === page.chapterIndex);
    const nextChapter = book.chapters[idx + delta];
    if (nextChapter) {
      onSetPage(book.id, nextChapter.startPage);
    }
  };

  const handleSaveMemo = () => {
    if (!memoDraft.trim()) return;
    onAddMemo(book.id, currentPageNum, memoDraft);
    setMemoDraft('');
    setShowMemoBox(false);
  };

  useEffect(() => {
    setAiReply(null);
  }, [book.id, currentPageNum, companion.id]);

  const handleAskCompanionAi = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = aiQuestion.trim();
    if (!q || aiLoading) return;
    setAiLoading(true);
    try {
      const apiOrigin =
        import.meta.env.VITE_API_ORIGIN ||
        (window.location.hostname.endsWith('.workers.dev')
          ? window.location.origin
          : 'https://hanok-library.justseoul.workers.dev');
      const res = await fetch(`${apiOrigin}/api/ai/companion`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companionId: companion.id,
          bookTitle: book.title,
          pageHeading: page.heading,
          pageExcerpt: page.paragraphs.join(' ').slice(0, 500),
          userMessage: q,
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        remaining?: number;
        limit?: number;
      };
      if (data.reply) setAiReply(data.reply);
      if (typeof data.remaining === 'number' && typeof data.limit === 'number') {
        setAiQuota({ remaining: data.remaining, limit: data.limit });
      }
      setAiQuestion('');
    } catch {
      setAiReply('잠시 연결이 불안정해요. 조금 뒤 다시 물어봐 주세요.');
    } finally {
      setAiLoading(false);
    }
  };

  const shelfGenreTabs = useMemo(() => {
    const defs = [
      { id: 'all', label: '전체', match: () => true },
      { id: 'epub', label: '내 EPUB', match: (b: Book) => b.id.startsWith('epub-') },
      { id: 'korean-classic', label: '한국 고전', match: (b: Book) => !b.id.startsWith('epub-') && b.categoryLabel === '한국 고전문학' },
      { id: 'modern', label: '근대문학', match: (b: Book) => b.categoryLabel === '한국 근대문학' },
      { id: 'poetry', label: '고전 시가', match: (b: Book) => b.categoryLabel === '한국 고전 시가' },
      { id: 'world', label: '세계 고전', match: (b: Book) => b.categoryLabel === '세계 고전문학' },
      { id: 'gutenberg', label: '영문 동화', match: (b: Book) => Boolean(b.gutenbergId) },
      { id: 'hanja', label: '한자 이야기', match: (b: Book) => b.category === 'hanja-story' },
    ];
    return defs
      .map((d) => ({ ...d, count: allBooks.filter(d.match).length }))
      .filter((d) => d.id === 'all' || d.count > 0);
  }, [allBooks]);

  const filteredBooks = useMemo(() => {
    const activeTab = shelfGenreTabs.find((t) => t.id === shelfGenre) ?? shelfGenreTabs[0];
    const q = searchQuery.trim().toLowerCase();
    return allBooks.filter((b) => {
      if (!activeTab.match(b)) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.subtitle.toLowerCase().includes(q) ||
        b.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [allBooks, searchQuery, shelfGenre, shelfGenreTabs]);

  const handleEpubSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setEpubError('');
    setEpubImporting(true);
    try {
      const parsed = await parseEpubFile(file);
      await onAddCustomBook(parsed);
      setModalMode(null);
    } catch (err) {
      setEpubError(
        err instanceof Error ? err.message : 'EPUB 파일을 불러오는 중 오류가 발생했습니다.'
      );
      setModalMode('shelf');
    } finally {
      setEpubImporting(false);
    }
  };

  const visiblePageNumbers = useMemo(() => {
    if (totalPages <= 12) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const set = new Set<number>([1, totalPages]);
    for (let p = Math.max(1, currentPageNum - 2); p <= Math.min(totalPages, currentPageNum + 2); p++) {
      set.add(p);
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [currentPageNum, totalPages]);

  const cycleFontSize = () => {
    const order: ('sm' | 'md' | 'lg')[] = ['sm', 'md', 'lg'];
    const next = order[(order.indexOf(store.fontSize) + 1) % order.length];
    onSetFontSize(next);
  };

  return (
    <div
      className="scene-shell"
      style={{ backgroundImage: `url('/assets/images/bg_reader.webp')` }}
    >
      {/* Top Bar */}
      <header className="hanok-topbar">
        <div className="brand-group">
          <div className="brand-emblem">韓</div>
          <div>
            <div className="brand-title">한옥도서관</div>
            <div className="brand-sub">전통의 지혜를 읽다</div>
          </div>
        </div>

        {/* Center Chapter Stepper */}
        <div className="chapter-stepper">
          <button
            className="icon-btn"
            onClick={() => goChapter(-1)}
            title="이전 챕터"
          >
            <ChevronLeft size={18} />
          </button>
          <div className="chapter-stepper-center">
            <BookOpen size={20} color="#d9b26f" />
            <div>
              <div className="chapter-stepper-label">
                현재 챕터 · {book.title} ({book.categoryLabel})
              </div>
              <div className="chapter-stepper-title">{page.heading}</div>
            </div>
          </div>
          <button
            className="icon-btn"
            onClick={() => goChapter(1)}
            title="다음 챕터"
          >
            <ChevronRight size={18} />
          </button>
        </div>

        {/* Right Controls */}
        <nav className="topbar-nav">
          <button className="nav-pill" onClick={() => onNavigate('lobby')}>
            <Home size={14} />
            로비
          </button>
          <button className="nav-pill active" onClick={() => onNavigate('reader')}>
            <BookOpen size={14} />
            열람실
          </button>
          <button className="nav-pill" onClick={() => onNavigate('hall')}>
            <Library size={14} />
            마루
          </button>
          <button className="nav-pill" onClick={() => onNavigate('studio')}>
            <Palette size={14} />
            꾸미기
          </button>
          <button
            className="icon-btn"
            onClick={() => setModalMode('shelf')}
            title="도서 서고 / 검색"
          >
            <Search size={17} />
          </button>
          <button
            className={`icon-btn ${isBookmarked ? 'active' : ''}`}
            onClick={() => onToggleBookmark(book.id, currentPageNum)}
            title="현재 페이지 북마크"
          >
            <Bookmark size={17} />
          </button>
          <button
            className="icon-btn"
            onClick={cycleFontSize}
            title="글자 크기 변경"
          >
            <span style={{ fontSize: 12, fontWeight: 700 }}>
              {store.fontSize === 'sm' ? '가-' : store.fontSize === 'md' ? '가' : '가+'}
            </span>
          </button>
          {ambientControl}
          <button
            className={`icon-btn ${store.bgmEnabled ? 'active' : ''}`}
            onClick={onToggleBgm}
            title={store.bgmEnabled ? `재생 중: ${bgmTitle ?? '한옥 BGM'} (클릭하여 끄기)` : '한옥 배경음악 켜기 (10곡)'}
          >
            {store.bgmEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
          </button>
          {store.bgmEnabled && onNextBgm && (
            <button
              className="nav-pill"
              onClick={onNextBgm}
              title="다음 곡으로 넘기기"
              style={{ fontSize: 11.5, padding: '6px 10px' }}
            >
              ♪ {bgmTitle} ›
            </button>
          )}
        </nav>
      </header>

      {/* Collapsible Side-Panel Toggles */}
      <div className="reader-panel-toolbar" role="toolbar" aria-label="열람실 보조 패널">
        <button
          type="button"
          className={`panel-toggle-pill ${panels.commentary ? 'active' : ''}`}
          onClick={() => togglePanel('commentary')}
          aria-pressed={panels.commentary}
        >
          <BookText size={14} />
          <span>해설</span>
        </button>
        <button
          type="button"
          className={`panel-toggle-pill ${panels.companion ? 'active' : ''}`}
          onClick={() => togglePanel('companion')}
          aria-pressed={panels.companion}
        >
          <Users size={14} />
          <span>함께 읽는 독자</span>
          {pageMemos.length > 0 && <em className="panel-count">{pageMemos.length}</em>}
        </button>
        <button
          type="button"
          className={`panel-toggle-pill ${panels.calendar ? 'active' : ''}`}
          onClick={() => togglePanel('calendar')}
          aria-pressed={panels.calendar}
        >
          <Calendar size={14} />
          <span>캘린더</span>
        </button>
      </div>

      {/* Main Book-Focused Reading Workspace */}
      <main
        className={`reader-main ${
          !panels.commentary && !panels.companion && !panels.calendar ? 'focused' : ''
        }`}
      >
        {/* Optional Left: Commentary & Book Shelf */}
        {panels.commentary && (
          <aside className="hanji-side-card reader-left-panel">
            <div>
              <div className="panel-card-head">
                <div className="hanji-side-title">고전문학 해설</div>
                <button
                  type="button"
                  className="panel-close-btn"
                  onClick={() => togglePanel('commentary')}
                  title="해설 닫기"
                >
                  <X size={15} />
                </button>
              </div>
              <div className="hanji-side-sub">{page.commentary}</div>
            </div>
            <img
              className="hanji-side-art"
              src="/assets/images/ink_lotus.webp"
              alt="수묵 연꽃"
            />
            <button
              className="hanji-dark-btn"
              onClick={() => setModalMode('shelf')}
            >
              서가 책 고르기 ({allBooks.length}권) ›
            </button>
          </aside>
        )}

        {/* Center-Left: Hanji Book Reader */}
        <section className="book-card">
          <div className="book-sidebar">
            <button
              className={`book-side-tab ${modalMode === 'shelf' ? 'active' : ''}`}
              onClick={() => setModalMode('shelf')}
            >
              <BookOpen size={18} />
              <span>서고</span>
            </button>
            <button
              className={`book-side-tab ${modalMode === 'chapters' ? 'active' : ''}`}
              onClick={() => setModalMode('chapters')}
            >
              <List size={18} />
              <span>챕터</span>
            </button>
            <button
              className={`book-side-tab ${isBookmarked ? 'active' : ''}`}
              onClick={() => onToggleBookmark(book.id, currentPageNum)}
            >
              <Bookmark size={18} />
              <span>북마크</span>
            </button>
            <button
              className={`book-side-tab ${modalMode === 'records' ? 'active' : ''}`}
              onClick={() => setModalMode('records')}
            >
              <PenLine size={18} />
              <span>기록({store.memos.length + store.highlights.length})</span>
            </button>
            <button
              className="book-side-tab"
              onClick={() => epubInputRef.current?.click()}
              title="내 EPUB 파일 불러오기 (이 브라우저에만 저장)"
            >
              <Upload size={18} />
              <span>내 책</span>
            </button>
            <input
              ref={epubInputRef}
              type="file"
              accept=".epub,application/epub+zip"
              onChange={handleEpubSelected}
              style={{ display: 'none' }}
            />
          </div>

          <article className="book-page-content">
            <div>
              <div className="book-heading-row">
                <h1 className="book-heading-title">
                  <span className="cloud-ornament">☁</span>
                  <span>{page.heading}</span>
                </h1>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 1, minWidth: 0, maxWidth: '100%', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  {tts.detectedLang === 'en' && (
                    <button
                      type="button"
                      onClick={autoTranslate.toggle}
                      aria-pressed={autoTranslate.enabled}
                      title="영어 문단 바로 아래에 한글 구글 자동번역을 표시합니다"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        padding: '5px 10px',
                        borderRadius: 999,
                        fontSize: 12,
                        fontWeight: 700,
                        background: autoTranslate.enabled ? '#46617a' : 'rgba(70, 97, 122, 0.14)',
                        color: autoTranslate.enabled ? '#fffaf0' : '#2f455a',
                        border: '1px solid rgba(70, 97, 122, 0.45)',
                      }}
                    >
                      <Languages size={13} />
                      <span>
                        {autoTranslate.loading
                          ? '번역 중...'
                          : autoTranslate.enabled
                          ? '자동번역 ON'
                          : '자동번역'}
                      </span>
                    </button>
                  )}
                  {tts.supported && (
                    <>
                      {(book.id.startsWith('epub-') || book.id.startsWith('gutenberg-')) && (
                        <button
                          type="button"
                          onClick={() => void tts.downloadLocalAiVoice()}
                          disabled={tts.localAiDownloading || tts.localAiReady}
                          title={
                            tts.localAiReady
                              ? '이 브라우저에 로컬 AI 음성(Supertonic 2)이 저장되어 있습니다'
                              : '내 EPUB을 자연스러운 남·녀 AI 음성으로 읽기 위해 브라우저에 1회 다운로드합니다 (서버 전송 없음)'
                          }
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '4px 9px',
                            borderRadius: 999,
                            fontSize: 11,
                            fontWeight: 700,
                            background: tts.localAiReady
                              ? 'rgba(94, 113, 76, 0.16)'
                              : 'rgba(181, 137, 46, 0.16)',
                            color: tts.localAiReady ? '#445834' : '#6b4714',
                            border: tts.localAiReady
                              ? '1px solid rgba(94, 113, 76, 0.45)'
                              : '1px solid rgba(181, 137, 46, 0.5)',
                          }}
                        >
                          <Download size={12} />
                          <span>
                            {tts.localAiDownloading
                              ? `AI 받는 중 ${tts.localAiProgress}%`
                              : tts.localAiReady
                              ? '로컬 AI 준비됨'
                              : 'AI 음성 받기'}
                          </span>
                        </button>
                      )}
                      <div className="tts-gender-group" role="group" aria-label="AI 낭독 목소리 선택">
                        <button
                          type="button"
                          className={`tts-gender-btn ${tts.gender === 'female' ? 'active' : ''}`}
                          onClick={() => tts.setGender('female')}
                          aria-pressed={tts.gender === 'female'}
                          title="여성 AI 목소리 (선희 Neural)"
                        >
                          여성 AI
                        </button>
                        <button
                          type="button"
                          className={`tts-gender-btn ${tts.gender === 'male' ? 'active' : ''}`}
                          onClick={() => tts.setGender('male')}
                          aria-pressed={tts.gender === 'male'}
                          title="남성 AI 목소리 (인준 Neural)"
                        >
                          남성 AI
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={tts.toggle}
                        title={tts.isSpeaking ? '낭독 멈추기' : '이 페이지 소리내어 읽기 (TTS)'}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          padding: '5px 10px',
                          borderRadius: 999,
                          fontSize: 12,
                          fontWeight: 700,
                          background: tts.isSpeaking ? '#5e714c' : 'rgba(94, 113, 76, 0.14)',
                          color: tts.isSpeaking ? '#fffaf0' : '#3a2b1c',
                          border: '1px solid rgba(94, 113, 76, 0.45)',
                        }}
                      >
                        {tts.isSpeaking ? <Square size={12} /> : <Headphones size={13} />}
                        <span>
                          {tts.isSpeaking
                            ? '낭독 중지'
                            : tts.detectedLang === 'en'
                            ? '영문 낭독'
                            : '낭독 듣기'}
                        </span>
                      </button>
                      {tts.isSpeaking && (
                        <>
                          <button
                            type="button"
                            onClick={tts.cycleRate}
                            title="낭독 속도 변경"
                            style={{
                              padding: '4px 8px',
                              borderRadius: 999,
                              fontSize: 11,
                              fontWeight: 700,
                              background: 'rgba(181, 149, 104, 0.2)',
                              color: '#4a3525',
                              border: '1px solid #bfa274',
                            }}
                          >
                            {tts.rate}×
                          </button>
                          <button
                            type="button"
                            onClick={tts.toggleAutoNext}
                            title="끝나면 자동으로 다음 쪽 이어읽기"
                            style={{
                              padding: '4px 8px',
                              borderRadius: 999,
                              fontSize: 11,
                              fontWeight: 700,
                              background: tts.autoNext ? 'rgba(94,113,76,0.22)' : 'transparent',
                              color: '#4a3525',
                              border: '1px solid #bfa274',
                            }}
                          >
                            {tts.autoNext ? '이어읽기 ON' : '한 쪽만'}
                          </button>
                        </>
                      )}
                    </>
                  )}
                  <span className="seal-stamp">{book.sealText}</span>
                </div>
              </div>

              <div className={`book-prose font-${store.fontSize}`}>
                {gutenbergLoading && (
                  <div className="book-para-ko">
                    📚 Project Gutenberg 원문을 불러오는 중입니다...
                  </div>
                )}
                {gutenbergError && (
                  <div className="book-translate-error">{gutenbergError}</div>
                )}
                {autoTranslate.enabled && autoTranslate.error && (
                  <div className="book-translate-error">{autoTranslate.error}</div>
                )}
                {page.paragraphs.map((para, idx) => (
                  <div
                    key={idx}
                    className="book-para-block"
                    style={
                      tts.activeParagraphIdx === idx
                        ? {
                            background: 'rgba(94, 113, 76, 0.14)',
                            borderRadius: 8,
                            padding: '6px 10px',
                            margin: '0 -10px',
                            transition: 'background 0.25s ease',
                          }
                        : undefined
                    }
                  >
                    <p>{para}</p>
                    {tts.detectedLang === 'en' &&
                      autoTranslate.enabled &&
                      (autoTranslate.loading || Boolean(autoTranslate.translations[idx])) && (
                        <div className="book-para-ko">
                          {autoTranslate.loading && !autoTranslate.translations[idx]
                            ? '구글 자동번역 불러오는 중...'
                            : autoTranslate.translations[idx]}
                        </div>
                      )}
                  </div>
                ))}

                {/* Interactive Featured Quote for Highlighting */}
                <div
                  className={`featured-quote-box ${isHighlighted ? 'highlighted' : ''}`}
                  onClick={() =>
                    onToggleHighlight(book.id, currentPageNum, page.featuredQuote)
                  }
                  style={{ cursor: 'pointer' }}
                  title="클릭하여 문장 하이라이트 저장"
                >
                  <div
                    style={{
                      fontSize: 11,
                      fontFamily: 'var(--font-sans)',
                      color: '#6b5642',
                      marginBottom: 4,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 5,
                    }}
                  >
                    <Sparkles size={12} />
                    {isHighlighted ? '하이라이트 저장됨 (클릭하여 해제)' : '오늘의 핵심 문장 (클릭하여 하이라이트)'}
                  </div>
                  {page.featuredQuote.startsWith('“')
                    ? page.featuredQuote
                    : `“${page.featuredQuote}”`}
                </div>

                {/* Optional Hanja Study Cards */}
                {page.hanjaCards && page.hanjaCards.length > 0 && (
                  <div className="hanja-grid">
                    {page.hanjaCards.map((card) => (
                      <div key={card.char} className="hanja-card">
                        <div className="hanja-char">{card.char}</div>
                        <div className="hanja-reading">
                          {card.meaning} {card.reading}
                        </div>
                        <div className="hanja-note">{card.note}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <footer className="book-page-footer">
              <span>
                {book.author} · {book.era}
              </span>
              <strong>
                {String(currentPageNum).padStart(2, '0')} / {String(totalPages).padStart(2, '0')}
              </strong>
            </footer>
          </article>
        </section>

        {/* Optional Right Drawer Stack: Companion Reader & Sentence Calendar */}
        {(panels.companion || panels.calendar) && (
          <div className="reader-right-stack">
            {panels.companion && (
              <aside className="companion-card">
                <div className="companion-header">
                  <div>
                    <div className="companion-title">함께 읽는 독자</div>
                    <div className="reading-status">
                      <span className="pulse-dot" />
                      <span>{companion.name} · 읽는 중...</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <div className="companion-switcher">
                      {COMPANION_READERS.map((c) => (
                        <button
                          key={c.id}
                          className={`companion-chip ${c.id === companion.id ? 'active' : ''}`}
                          onClick={() => onSelectCompanion(c.id)}
                        >
                          {c.name}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="panel-close-btn dark"
                      onClick={() => togglePanel('companion')}
                      title="함께 읽는 독자 닫기"
                    >
                      <X size={15} />
                    </button>
                  </div>
                </div>

                <div className="companion-portrait-wrap">
                  <img
                    className="companion-portrait"
                    src={companion.portrait}
                    alt={companion.name}
                  />
                  <span className="companion-name-badge">
                    {companion.name} · {companion.role}
                  </span>
                </div>

                {/* Dynamic Per-Page AI Companion Comment */}
                <div className="companion-comment-box">
                  <BookOpen size={18} color="#6b4e33" style={{ flexShrink: 0, marginTop: 2 }} />
                  <div>
                    {aiLoading
                      ? `${companion.name}이(가) 책장을 보며 생각 중이에요...`
                      : aiReply ?? page.companionComments[companion.id] ?? companion.greeting}
                  </div>
                </div>

                {/* Live Cloudflare Workers AI (GLM) Companion Chat */}
                <form
                  onSubmit={handleAskCompanionAi}
                  style={{ display: 'flex', flexDirection: 'column', gap: 5 }}
                >
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      type="text"
                      maxLength={140}
                      value={aiQuestion}
                      onChange={(e) => setAiQuestion(e.target.value)}
                      placeholder={`${companion.name}에게 이 쪽에 대해 물어보기...`}
                      style={{
                        flex: 1,
                        padding: '7px 10px',
                        borderRadius: 8,
                        border: '1px solid rgba(217, 178, 111, 0.4)',
                        background: 'rgba(248, 240, 224, 0.94)',
                        color: '#2b1d12',
                        fontSize: 12,
                      }}
                    />
                    <button
                      type="submit"
                      disabled={aiLoading || !aiQuestion.trim()}
                      title="AI 독자에게 묻기 (Cloudflare GLM 무료 한도)"
                      style={{
                        padding: '0 10px',
                        borderRadius: 8,
                        background: '#5e714c',
                        color: '#fffaf0',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        opacity: aiLoading || !aiQuestion.trim() ? 0.55 : 1,
                      }}
                    >
                      <Send size={14} />
                    </button>
                  </div>
                  <div style={{ fontSize: 10.5, color: '#c4b193', display: 'flex', justifyContent: 'space-between' }}>
                    <span>✨ GLM AI 무료 대화</span>
                    <span>
                      {aiQuota
                        ? `오늘 남은 횟수 ${aiQuota.remaining}/${aiQuota.limit}`
                        : '일일 무료 한도 내 운영'}
                    </span>
                  </div>
                </form>

                {/* Action Buttons */}
                <div className="companion-actions">
                  <button
                    className={`hanji-action-btn ${showMemoBox ? 'active' : ''}`}
                    onClick={() => setShowMemoBox((v) => !v)}
                  >
                    <MessageSquarePlus size={15} />
                    <span>메모</span>
                  </button>
                  <button
                    className={`hanji-action-btn ${isHighlighted ? 'active' : ''}`}
                    onClick={() =>
                      onToggleHighlight(book.id, currentPageNum, page.featuredQuote)
                    }
                  >
                    <Highlighter size={15} />
                    <span>{isHighlighted ? '저장됨' : '하이라이트'}</span>
                  </button>
                  <button
                    className="hanji-action-btn"
                    onClick={() => setModalMode('records')}
                  >
                    <MoreHorizontal size={15} />
                    <span>더 보기</span>
                  </button>
                </div>

                {/* Inline Memo Composer */}
                {showMemoBox && (
                  <div className="memo-composer">
                    <textarea
                      className="memo-textarea"
                      placeholder={`${book.title} ${currentPageNum}쪽 감상을 남겨 보세요 (브라우저에 자동 저장됩니다)`}
                      value={memoDraft}
                      onChange={(e) => setMemoDraft(e.target.value)}
                    />
                    <div className="memo-submit-row">
                      <button
                        className="small-ghost-btn"
                        onClick={() => setShowMemoBox(false)}
                      >
                        닫기
                      </button>
                      <button className="small-primary-btn" onClick={handleSaveMemo}>
                        메모 저장 (+20 XP)
                      </button>
                    </div>
                  </div>
                )}

                {/* Existing memos on this page */}
                {pageMemos.length > 0 && (
                  <div
                    style={{
                      background: 'rgba(255, 246, 229, 0.08)',
                      borderRadius: 10,
                      padding: '9px 11px',
                      fontSize: 12,
                      color: '#eadbc2',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <div style={{ fontWeight: 700, color: '#d9b26f' }}>
                      이 페이지 내 메모 ({pageMemos.length})
                    </div>
                    {pageMemos.slice(0, 2).map((m) => (
                      <div
                        key={m.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: 8,
                          alignItems: 'flex-start',
                        }}
                      >
                        <span>• {m.text}</span>
                        <button
                          onClick={() => onDeleteMemo(m.id)}
                          style={{ color: '#c49d80', flexShrink: 0 }}
                          title="메모 삭제"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </aside>
            )}

            {panels.calendar && (
              <aside className="hanji-side-card reader-calendar-panel">
                <div>
                  <div className="panel-card-head">
                    <div className="hanji-side-title">문장 캘린더</div>
                    <button
                      type="button"
                      className="panel-close-btn"
                      onClick={() => togglePanel('calendar')}
                      title="캘린더 닫기"
                    >
                      <X size={15} />
                    </button>
                  </div>
                  <div className="hanji-side-sub">매일 한 줄의 지혜</div>
                  <div
                    style={{
                      marginTop: 12,
                      padding: '10px 10px',
                      background: 'rgba(255,250,240,0.68)',
                      borderRadius: 8,
                      border: '1px solid #cdb388',
                      fontFamily: 'var(--font-serif)',
                      fontSize: 12.5,
                      lineHeight: 1.55,
                    }}
                  >
                    “{calendarItem.quote}”
                    <div style={{ fontSize: 11, color: '#6b5642', marginTop: 6 }}>
                      {calendarItem.hanja}
                    </div>
                  </div>
                </div>
                <img
                  className="hanji-side-art"
                  src="/assets/images/ink_mountain.webp"
                  alt="수묵 산수화"
                />
                <button
                  className="hanji-dark-btn"
                  onClick={() => setCalendarIdx((i) => i + 1)}
                >
                  다음 문장 보기 ›
                </button>
              </aside>
            )}
          </div>
        )}
      </main>

      {/* Bottom Pagination Bar */}
      <footer className="reader-bottom-bar">
        <button
          className="page-nav-btn"
          disabled={currentPageNum <= 1}
          onClick={() => onSetPage(book.id, currentPageNum - 1)}
        >
          <ChevronLeft size={16} />
          이전 페이지
        </button>

        <div className="progress-center">
          <div className="progress-slider-row">
            <input
              type="range"
              className="progress-slider"
              min={1}
              max={totalPages}
              value={currentPageNum}
              onChange={(e) => onSetPage(book.id, Number(e.target.value))}
            />
            <strong>{progressPercent}%</strong>
          </div>
          <div className="page-pills">
            {visiblePageNumbers.map((num, idx) => {
              const prevNum = visiblePageNumbers[idx - 1];
              const showGap = prevNum !== undefined && num - prevNum > 1;
              return (
                <React.Fragment key={num}>
                  {showGap && (
                    <span style={{ color: '#a99474', fontSize: 12, padding: '0 2px' }}>…</span>
                  )}
                  <button
                    className={`page-pill ${num === currentPageNum ? 'active' : ''}`}
                    onClick={() => onSetPage(book.id, num)}
                  >
                    {num}
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        </div>

        <button
          className="page-nav-btn"
          disabled={currentPageNum >= totalPages}
          onClick={() => onSetPage(book.id, currentPageNum + 1)}
        >
          다음 페이지
          <ChevronRight size={16} />
        </button>
      </footer>

      {/* Modal: Book Shelf / Chapters / Records */}
      {modalMode && (
        <div
          className="hanok-modal-backdrop"
          onClick={() => setModalMode(null)}
        >
          <div
            className={`hanok-modal ${modalMode === 'shelf' ? 'shelf-modal' : ''}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div className="modal-title">
                {modalMode === 'shelf' && `한옥도서관 서고 (${allBooks.length}권)`}
                {modalMode === 'chapters' && `『${book.title}』 목차 및 챕터`}
                {modalMode === 'records' && '내 독서 메모 · 하이라이트 · 북마크'}
              </div>
              <button
                onClick={() => setModalMode(null)}
                style={{ color: '#4a3525' }}
              >
                <X size={20} />
              </button>
            </div>

            {modalMode === 'shelf' && (
              <div className="shelf-modal-body">
                {/* Compact Search + EPUB Upload Row */}
                <div className="shelf-toolbar-row">
                  <div className="shelf-search-wrap">
                    <Search size={15} color="#7c654d" />
                    <input
                      type="text"
                      placeholder="책 제목, 저자, 장르 검색..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        style={{ color: '#7c654d', display: 'inline-flex' }}
                        title="검색어 지우기"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    className="shelf-upload-btn"
                    disabled={epubImporting}
                    onClick={() => epubInputRef.current?.click()}
                    title="이 브라우저에만 저장되며 서버로 전송되지 않습니다 (.epub 전용)"
                  >
                    <Upload size={14} />
                    <span>{epubImporting ? '불러오는 중...' : '내 책 넣기 (.epub)'}</span>
                  </button>
                </div>

                {/* Genre Filter Tabs */}
                <div className="shelf-genre-tabs" role="tablist" aria-label="도서 장르 분류">
                  {shelfGenreTabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={shelfGenre === tab.id}
                      className={`shelf-genre-tab ${shelfGenre === tab.id ? 'active' : ''}`}
                      onClick={() => setShelfGenre(tab.id)}
                    >
                      <span>{tab.label}</span>
                      <em>{tab.count}</em>
                    </button>
                  ))}
                </div>

                {epubError && (
                  <div className="book-translate-error" style={{ marginBottom: 10 }}>
                    {epubError}
                  </div>
                )}

                {filteredBooks.length === 0 ? (
                  <div className="shelf-empty-state">
                    조건에 맞는 책이 없습니다. 다른 장르를 선택하거나 검색어를 지워 보세요.
                  </div>
                ) : (
                  <div className="shelf-book-list">
                    {filteredBooks.map((b) => {
                      const savedPage = store.readingProgress[b.id] ?? 1;
                      const isCustom = b.id.startsWith('epub-');
                      const pct = b.gutenbergId
                        ? null
                        : Math.min(100, Math.round((savedPage / Math.max(1, b.pages.length)) * 100));
                      return (
                        <div
                          key={b.id}
                          className={`shelf-book-card ${b.id === book.id ? 'active' : ''}`}
                          style={{ borderLeftColor: b.coverAccent }}
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            onSelectBook(b.id);
                            setModalMode(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onSelectBook(b.id);
                              setModalMode(null);
                            }
                          }}
                        >
                          <div className="shelf-card-top">
                            <span
                              className="shelf-card-genre"
                              style={{ color: b.coverAccent }}
                            >
                              {b.categoryLabel}
                            </span>
                            <div className="shelf-card-badges">
                              <span className="seal-stamp">{b.sealText}</span>
                              {isCustom && (
                                <button
                                  type="button"
                                  className="shelf-del-btn"
                                  title="이 브라우저에서 삭제"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void onDeleteCustomBook(b.id);
                                  }}
                                >
                                  <Trash2 size={11} />
                                  삭제
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="shelf-card-title">『{b.title}』</div>
                          <div className="shelf-card-author">{b.author}</div>
                          <div className="shelf-card-summary">{b.summary}</div>
                          <div className="shelf-card-foot">
                            {b.gutenbergId ? (
                              <span>🌐 구텐베르크 원문 · 자동번역 지원</span>
                            ) : (
                              <>
                                <span>
                                  {savedPage > 1 ? `읽는 중 ${savedPage}/${b.pages.length}쪽` : `총 ${b.pages.length}쪽`}
                                </span>
                                {pct !== null && (
                                  <div className="shelf-mini-bar">
                                    <i style={{ width: `${pct}%`, background: b.coverAccent }} />
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {modalMode === 'chapters' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {book.chapters.map((ch) => (
                  <button
                    key={ch.index}
                    className={`shelf-book-card ${ch.index === page.chapterIndex ? 'active' : ''}`}
                    onClick={() => {
                      onSetPage(book.id, ch.startPage);
                      setModalMode(null);
                    }}
                  >
                    <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 700, fontSize: 15 }}>
                      {ch.title}
                    </div>
                    <div style={{ fontSize: 12, color: '#6b5642' }}>
                      {ch.startPage}쪽부터 시작
                    </div>
                  </button>
                ))}
              </div>
            )}

            {modalMode === 'records' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div>
                  <h3 style={{ fontFamily: 'var(--font-serif)', marginBottom: 8 }}>
                    저장한 하이라이트 ({store.highlights.length})
                  </h3>
                  {store.highlights.length === 0 ? (
                    <p style={{ fontSize: 13, color: '#6b5642' }}>아직 저장된 하이라이트가 없습니다.</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {store.highlights.map((h) => {
                        const b = allBooks.find((item) => item.id === h.bookId) ?? BOOKS[0];
                        return (
                          <div
                            key={h.id}
                            className="featured-quote-box highlighted"
                            style={{ cursor: 'pointer' }}
                            onClick={() => {
                              onSelectBook(h.bookId, h.pageNumber);
                              setModalMode(null);
                            }}
                          >
                            <div style={{ fontSize: 11.5, color: '#655140', marginBottom: 3 }}>
                              『{b.title}』 {h.pageNumber}쪽 · {h.createdAt}
                            </div>
                            “{h.quote}”
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <h3 style={{ fontFamily: 'var(--font-serif)', marginBottom: 8 }}>
                    내 독서 메모 ({store.memos.length})
                  </h3>
                  {store.memos.length === 0 ? (
                    <p style={{ fontSize: 13, color: '#6b5642' }}>아직 작성한 메모가 없습니다.</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {store.memos.map((m) => {
                        const b = allBooks.find((item) => item.id === m.bookId) ?? BOOKS[0];
                        return (
                          <div
                            key={m.id}
                            style={{
                              background: '#fffaf0',
                              border: '1px solid #cbb187',
                              borderRadius: 10,
                              padding: '10px 12px',
                              display: 'flex',
                              justifyContent: 'space-between',
                              gap: 10,
                            }}
                          >
                            <div
                              style={{ cursor: 'pointer' }}
                              onClick={() => {
                                onSelectBook(m.bookId, m.pageNumber);
                                setModalMode(null);
                              }}
                            >
                              <div style={{ fontSize: 11.5, color: '#6b5642', marginBottom: 3 }}>
                                『{b.title}』 {m.pageNumber}쪽 · {m.createdAt}
                              </div>
                              <div style={{ fontSize: 13.5 }}>{m.text}</div>
                            </div>
                            <button
                              onClick={() => onDeleteMemo(m.id)}
                              style={{ color: '#9c4338' }}
                              title="삭제"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
