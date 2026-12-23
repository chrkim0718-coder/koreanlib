import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Highlighter,
  Library,
  List,
  MessageSquarePlus,
  MoreHorizontal,
  PenLine,
  Search,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { BOOKS, getBookById } from '../data/books';
import { COMPANION_READERS, DAILY_CALENDAR_QUOTES } from '../data/companions';
import { useSpeechReader } from '../hooks/useSpeechReader';
import { LibraryStorage, ScreenId } from '../types';

interface ReaderScreenProps {
  store: LibraryStorage;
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
  bgmTitle?: string;
  onNextBgm?: () => void;
  ambientControl?: React.ReactNode;
}

type ModalMode = null | 'shelf' | 'chapters' | 'records';

export const ReaderScreen: React.FC<ReaderScreenProps> = ({
  store,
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
  bgmTitle,
  onNextBgm,
  ambientControl,
}) => {
  const book = useMemo(() => getBookById(store.currentBookId), [store.currentBookId]);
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
  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [calendarIdx, setCalendarIdx] = useState(0);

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

  const filteredBooks = BOOKS.filter((b) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      b.title.toLowerCase().includes(q) ||
      b.subtitle.toLowerCase().includes(q) ||
      b.categoryLabel.toLowerCase().includes(q)
    );
  });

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
        <div className="topbar-nav">
          <button
            className="nav-pill"
            onClick={() => onNavigate('lobby')}
          >
            로비
          </button>
          <button
            className="nav-pill"
            onClick={() => onNavigate('hall')}
          >
            <Library size={14} />
            한옥도서관 마루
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
        </div>
      </header>

      {/* Main 4-Column Reading Workspace */}
      <main className="reader-main">
        {/* Far Left: Commentary & Book Shelf */}
        <aside className="hanji-side-card">
          <div>
            <div className="hanji-side-title">고전문학 해설</div>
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
            서가 책 고르기 ({BOOKS.length}권) ›
          </button>
        </aside>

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
          </div>

          <article className="book-page-content">
            <div>
              <div className="book-heading-row">
                <h1 className="book-heading-title">
                  <span className="cloud-ornament">☁</span>
                  <span>{page.heading}</span>
                </h1>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  {tts.supported && (
                    <>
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
                        <span>{tts.isSpeaking ? '낭독 중지' : '낭독 듣기'}</span>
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
                {page.paragraphs.map((para, idx) => (
                  <p
                    key={idx}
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
                    {para}
                  </p>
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

        {/* Center-Right: Together Reader (함께 읽는 독자) */}
        <aside className="companion-card">
          <div className="companion-header">
            <div>
              <div className="companion-title">함께 읽는 독자</div>
              <div className="reading-status">
                <span className="pulse-dot" />
                <span>{companion.name} · 읽는 중...</span>
              </div>
            </div>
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
              {page.companionComments[companion.id] ?? companion.greeting}
            </div>
          </div>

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

        {/* Far Right: Classic Sentence Calendar */}
        <aside className="hanji-side-card">
          <div>
            <div className="hanji-side-title">
              한옥도서관
              <br />
              문장 캘린더
            </div>
            <div className="hanji-side-sub">매일 한 줄의 지혜</div>
            <div
              style={{
                marginTop: 12,
                padding: '10px 8px',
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
            {book.pages.map((p) => (
              <button
                key={p.pageNumber}
                className={`page-pill ${p.pageNumber === currentPageNum ? 'active' : ''}`}
                onClick={() => onSetPage(book.id, p.pageNumber)}
              >
                {p.pageNumber}
              </button>
            ))}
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
          <div className="hanok-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">
                {modalMode === 'shelf' && '한옥도서관 서고 (도서 선택)'}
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
              <div>
                <input
                  type="text"
                  placeholder="책 제목, 분류(고전문학, 한자 이야기책) 검색..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: 10,
                    border: '1.5px solid #bfa274',
                    background: '#fffaf0',
                    marginBottom: 14,
                    fontSize: 13.5,
                  }}
                />
                <div className="shelf-book-list">
                  {filteredBooks.map((b) => {
                    const savedPage = store.readingProgress[b.id] ?? 1;
                    return (
                      <button
                        key={b.id}
                        className={`shelf-book-card ${b.id === book.id ? 'active' : ''}`}
                        onClick={() => {
                          onSelectBook(b.id);
                          setModalMode(null);
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            width: '100%',
                          }}
                        >
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              color: b.coverAccent,
                            }}
                          >
                            {b.categoryLabel} · {b.shelfZone}
                          </span>
                          <span className="seal-stamp">{b.sealText}</span>
                        </div>
                        <div
                          style={{
                            fontFamily: 'var(--font-serif)',
                            fontSize: 17,
                            fontWeight: 700,
                          }}
                        >
                          『{b.title}』
                        </div>
                        <div style={{ fontSize: 12, color: '#655140', lineHeight: 1.45 }}>
                          {b.summary}
                        </div>
                        <div style={{ fontSize: 11.5, color: '#5e714c', fontWeight: 600, marginTop: 4 }}>
                          읽는 중: {savedPage} / {b.pages.length}쪽
                        </div>
                      </button>
                    );
                  })}
                </div>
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
                        const b = getBookById(h.bookId);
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
                        const b = getBookById(m.bookId);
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
