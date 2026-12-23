import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Home,
  Palette,
  Search,
  Send,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BOOKS } from '../data/books';
import { ACCESSORY_OPTIONS, AVATAR_OPTIONS } from '../data/companions';
import { useRoomSocket } from '../hooks/useRoomSocket';
import { LibraryStorage, ScreenId } from '../types';

interface HanokHallScreenProps {
  store: LibraryStorage;
  onNavigate: (screen: ScreenId) => void;
  onOpenBook: (bookId: string) => void;
  onAddGuestbook: (message: string, bookTitle?: string) => void;
  onToggleBgm: () => void;
}

interface NpcReader {
  id: string;
  name: string;
  sprite: string;
  x: number; // percentage 0..100
  y: number; // percentage 0..100
  lines: string[];
  bookId: string;
}

const INITIAL_NPCS: NpcReader[] = [
  {
    id: 'npc-1',
    name: '한옥탐험가',
    sprite: '/assets/images/avatar_scholar_green.webp',
    x: 43,
    y: 65,
    bookId: 'chunhyang',
    lines: [
      '『춘향전』 광한루 장면이 참 곱네요.',
      '오늘 창호지 너머 햇살이 따뜻해요.',
    ],
  },
  {
    id: 'npc-2',
    name: '고전마스터',
    sprite: '/assets/images/avatar_hanbok_purple.webp',
    x: 52,
    y: 55,
    bookId: 'honggildong',
    lines: [
      '이 책 정말 재미있어요!',
      '『홍길동전』 율도국 대목 읽고 있어요.',
    ],
  },
  {
    id: 'npc-3',
    name: '한옥지기',
    sprite: '/assets/images/avatar_hanbok_sage.webp',
    x: 61,
    y: 66,
    bookId: 'hanja-story',
    lines: [
      '『한자야 놀자』 쉴 휴(休) 이야기 추천해요!',
      '천천히 머물다 가세요 🍵',
    ],
  },
  {
    id: 'npc-4',
    name: '책읽는도령',
    sprite: '/assets/images/avatar_scholar_blue.webp',
    x: 71,
    y: 53,
    bookId: 'simcheong',
    lines: [
      '이 부분에 대해 어떻게 생각하세요?',
      '『심청전』 연꽃 장면은 언제 읽어도 뭉클해요.',
    ],
  },
  {
    id: 'npc-5',
    name: '서책애호가',
    sprite: '/assets/images/avatar_hanbok_pink.webp',
    x: 29,
    y: 62,
    bookId: 'aesop',
    lines: [
      '이솝 우화 원문도 같이 읽을 수 있어요!',
      '조용히 책 읽는 시간이 제일 좋아요 📖',
    ],
  },
];

const SHELF_HOTSPOTS = [
  {
    id: 'shelf-classic',
    label: '고서실 · 춘향전',
    bookId: 'chunhyang',
    x: 58,
    y: 35,
  },
  {
    id: 'shelf-hanja',
    label: '한자이야기방 · 한자야 놀자',
    bookId: 'hanja-story',
    x: 80,
    y: 37,
  },
  {
    id: 'shelf-world',
    label: '세계고전서가 · 이솝 우화',
    bookId: 'aesop',
    x: 37,
    y: 39,
  },
];

// Walkable floor bounds inside the Hanok hall (prevents walking into walls/ceiling)
const WALK_BOUNDS = { minX: 16, maxX: 86, minY: 43, maxY: 82 };

export const HanokHallScreen: React.FC<HanokHallScreenProps> = ({
  store,
  onNavigate,
  onOpenBook,
  onAddGuestbook,
  onToggleBgm,
}) => {
  const [playerPos, setPlayerPos] = useState({ x: 50, y: 74 });
  const [playerBubble, setPlayerBubble] = useState<string>('');
  const [npcPositions, setNpcPositions] = useState(
    INITIAL_NPCS.map((n) => ({ id: n.id, x: n.x, y: n.y, lineIdx: 0 }))
  );
  const [activeNpcBubble, setActiveNpcBubble] = useState<string>('npc-2');
  const [guestDraft, setGuestDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const keysPressed = useRef<Set<string>>(new Set());
  const stageRef = useRef<HTMLDivElement | null>(null);
  const guestbookListRef = useRef<HTMLDivElement | null>(null);

  const {
    status: wsStatus,
    peers: remotePeers,
    onlineCount,
    remoteGuestbook,
    sendMove,
    sendChat,
  } = useRoomSocket({
    roomId: 'main-hall',
    profile: store.profile,
    initialPos: playerPos,
  });

  const displayedGuestbook = remoteGuestbook ?? store.guestbook;

  useEffect(() => {
    if (guestbookListRef.current) {
      guestbookListRef.current.scrollTop = guestbookListRef.current.scrollHeight;
    }
  }, [displayedGuestbook.length]);

  const playerAvatar =
    AVATAR_OPTIONS.find((a) => a.id === store.profile.avatarId) ??
    AVATAR_OPTIONS[0];
  const accessory = ACCESSORY_OPTIONS.find(
    (a) => a.id === store.profile.accessory
  );

  // Smooth WASD / Arrow movement loop
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        keysPressed.current.add(k);
      }
      if (k === 'e') {
        // Interact with nearest shelf
        const nearest = SHELF_HOTSPOTS.find(
          (s) => Math.hypot(s.x - playerPos.x, s.y - playerPos.y) < 18
        );
        if (nearest) onOpenBook(nearest.bookId);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysPressed.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const timer = window.setInterval(() => {
      const keys = keysPressed.current;
      if (keys.size === 0) return;
      let dx = 0;
      let dy = 0;
      if (keys.has('a') || keys.has('arrowleft')) dx -= 1.1;
      if (keys.has('d') || keys.has('arrowright')) dx += 1.1;
      if (keys.has('w') || keys.has('arrowup')) dy -= 0.9;
      if (keys.has('s') || keys.has('arrowdown')) dy += 0.9;
      if (dx === 0 && dy === 0) return;

      setPlayerPos((prev) => {
        const nextX = Math.min(WALK_BOUNDS.maxX, Math.max(WALK_BOUNDS.minX, prev.x + dx));
        const nextY = Math.min(WALK_BOUNDS.maxY, Math.max(WALK_BOUNDS.minY, prev.y + dy));
        sendMove(nextX, nextY);
        return { x: nextX, y: nextY };
      });
    }, 32);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.clearInterval(timer);
    };
  }, [onOpenBook, playerPos.x, playerPos.y, sendMove]);

  // Gentle ambient NPC speech & subtle strolling (stocksafari cozy vibe)
  useEffect(() => {
    const interval = window.setInterval(() => {
      const pick = INITIAL_NPCS[Math.floor(Math.random() * INITIAL_NPCS.length)];
      setActiveNpcBubble(pick.id);
      setNpcPositions((prev) =>
        prev.map((p) => {
          if (p.id !== pick.id) return p;
          const base = INITIAL_NPCS.find((n) => n.id === p.id)!;
          const jitterX = (Math.random() - 0.5) * 5;
          const jitterY = (Math.random() - 0.5) * 4;
          return {
            ...p,
            x: Math.min(WALK_BOUNDS.maxX - 4, Math.max(WALK_BOUNDS.minX + 4, base.x + jitterX)),
            y: Math.min(WALK_BOUNDS.maxY - 4, Math.max(WALK_BOUNDS.minY + 4, base.y + jitterY)),
            lineIdx: (p.lineIdx + 1) % base.lines.length,
          };
        })
      );
    }, 4800);
    return () => window.clearInterval(interval);
  }, []);

  const handleFloorClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;
    const nextX = Math.min(WALK_BOUNDS.maxX, Math.max(WALK_BOUNDS.minX, xPct));
    const nextY = Math.min(WALK_BOUNDS.maxY, Math.max(WALK_BOUNDS.minY, yPct));
    setPlayerPos({ x: nextX, y: nextY });
    sendMove(nextX, nextY);
  };

  const handleGuestbookSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = guestDraft.trim();
    if (!trimmed) return;
    const sentOnline = sendChat(trimmed);
    if (!sentOnline) {
      onAddGuestbook(trimmed);
    }
    setPlayerBubble(trimmed);
    setGuestDraft('');
    window.setTimeout(() => {
      setPlayerBubble((cur) => (cur === trimmed ? '' : cur));
    }, 6500);
  };

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return BOOKS.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.categoryLabel.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const currentZone =
    playerPos.x < 35
      ? '정원 창가'
      : playerPos.y < 52
      ? '고서실 앞'
      : playerPos.x > 72
      ? '휴게실'
      : '열람실 중앙';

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
            <div className="brand-sub" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: wsStatus === 'connected' ? '#77c768' : '#c8a97e',
                  display: 'inline-block',
                }}
              />
              {wsStatus === 'connected'
                ? `실시간 마루 접속 중 · ${onlineCount}명`
                : '방문자 흔적과 한 줄 방명록'}
            </div>
          </div>
        </div>

        {/* Center Search Box */}
        <div style={{ position: 'relative', width: '100%', maxWidth: 340 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background: '#f5ebd5',
              color: '#2a1d13',
              borderRadius: 999,
              padding: '6px 14px',
              border: '1.5px solid #c5a676',
            }}
          >
            <Search size={16} color="#6b5540" />
            <input
              type="text"
              placeholder="책 검색하기... (춘향전, 심청전, 한자)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                border: 'none',
                outline: 'none',
                background: 'transparent',
                flex: 1,
                fontSize: 13,
                color: '#2a1d13',
              }}
            />
          </div>
          {searchResults.length > 0 && (
            <div
              style={{
                position: 'absolute',
                top: '110%',
                left: 0,
                right: 0,
                background: '#f7eedb',
                color: '#2a1d13',
                borderRadius: 12,
                border: '1.5px solid #b59465',
                boxShadow: '0 12px 28px rgba(0,0,0,0.4)',
                overflow: 'hidden',
                zIndex: 50,
              }}
            >
              {searchResults.map((b) => (
                <button
                  key={b.id}
                  onClick={() => {
                    setSearchQuery('');
                    onOpenBook(b.id);
                  }}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '10px 14px',
                    borderBottom: '1px solid rgba(154,125,83,0.2)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 13,
                  }}
                >
                  <strong>『{b.title}』</strong>
                  <span style={{ color: '#6b5642', fontSize: 11.5 }}>{b.categoryLabel}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Nav */}
        <div className="topbar-nav">
          <button className="nav-pill" onClick={() => onNavigate('lobby')}>
            <Home size={14} />
            로비
          </button>
          <button className="nav-pill active" onClick={() => onNavigate('reader')}>
            <BookOpen size={14} />
            책 읽기
          </button>
          <button className="nav-pill" onClick={() => onNavigate('studio')}>
            <Palette size={14} />
            꾸미기
          </button>
          <button
            className={`icon-btn ${store.bgmEnabled ? 'active' : ''}`}
            onClick={onToggleBgm}
            title="한옥 BGM 토글"
          >
            {store.bgmEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
          </button>
        </div>
      </header>

      {/* Interactive Hanok Hall Stage */}
      <main className="hall-stage-wrap">
        <div
          ref={stageRef}
          className="hall-canvas"
          style={{ backgroundImage: `url('/assets/images/bg_hall.webp')` }}
          onClick={handleFloorClick}
        >
          {/* Interactive Bookshelf Hotspots */}
          {SHELF_HOTSPOTS.map((shelf) => {
            const near =
              Math.hypot(shelf.x - playerPos.x, shelf.y - playerPos.y) < 18;
            return (
              <button
                key={shelf.id}
                className={`hall-hotspot ${near ? 'nearby' : ''}`}
                style={{ left: `${shelf.x}%`, top: `${shelf.y}%` }}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenBook(shelf.bookId);
                }}
              >
                <BookOpen size={13} color="#d9b26f" />
                <span>{shelf.label}</span>
                {near && <span style={{ fontSize: 10, color: '#e6f5d6' }}>[E]</span>}
              </button>
            );
          })}

          {/* NPC Quiet Readers */}
          {INITIAL_NPCS.map((npc) => {
            const state = npcPositions.find((p) => p.id === npc.id)!;
            const showBubble = activeNpcBubble === npc.id;
            return (
              <div
                key={npc.id}
                className="hall-character npc"
                style={{
                  left: `${state.x}%`,
                  top: `${state.y}%`,
                  zIndex: Math.round(state.y),
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveNpcBubble(npc.id);
                }}
                title="클릭하여 독서 감상 보기"
              >
                {showBubble && (
                  <div className="speech-bubble">{npc.lines[state.lineIdx]}</div>
                )}
                <div className="nameplate">{npc.name}</div>
                <img className="hall-sprite" src={npc.sprite} alt={npc.name} />
              </div>
            );
          })}

          {/* Real-Time Multiplayer Peers (Cloudflare Durable Objects) */}
          {remotePeers.map((peer) => {
            const peerAvatar =
              AVATAR_OPTIONS.find((a) => a.id === peer.avatarId) ??
              AVATAR_OPTIONS[0];
            const peerAcc = ACCESSORY_OPTIONS.find(
              (a) => a.id === peer.accessory
            );
            return (
              <div
                key={peer.id}
                className="hall-character"
                style={{
                  left: `${peer.x}%`,
                  top: `${peer.y}%`,
                  zIndex: Math.round(peer.y),
                }}
                onClick={(e) => e.stopPropagation()}
              >
                {peer.bubble && <div className="speech-bubble">{peer.bubble}</div>}
                <div
                  className="nameplate"
                  style={{ background: 'rgba(55, 86, 118, 0.92)', borderColor: '#b7d4f2' }}
                >
                  {peer.nickname}{' '}
                  {peerAcc && peerAcc.id !== 'none' ? peerAcc.badge : ''}
                </div>
                <img
                  className="hall-sprite"
                  src={peerAvatar.sprite}
                  alt={peer.nickname}
                />
              </div>
            );
          })}

          {/* Player Avatar */}
          <div
            className="hall-character"
            style={{
              left: `${playerPos.x}%`,
              top: `${playerPos.y}%`,
              zIndex: Math.round(playerPos.y) + 1,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {playerBubble && <div className="speech-bubble">{playerBubble}</div>}
            <div className="nameplate player">
              {store.profile.nickname}{' '}
              {accessory && accessory.id !== 'none' ? accessory.badge : ''}
            </div>
            <img
              className="hall-sprite"
              src={playerAvatar.sprite}
              alt={store.profile.nickname}
            />
          </div>

          {/* Bottom-Left Minimap */}
          <div
            className="hall-minimap"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                fontFamily: 'var(--font-serif)',
                fontSize: 13,
                fontWeight: 700,
                display: 'flex',
                justifyContent: 'space-between',
              }}
            >
              <span>한옥도서관 지도</span>
              <span style={{ fontSize: 11, color: '#c5b495' }}>WASD / 클릭</span>
            </div>
            <div className="minimap-grid">
              <button
                type="button"
                className="minimap-zone"
                style={{ left: 6, top: 6 }}
                onClick={() => {
                  setPlayerPos({ x: 56, y: 46 });
                  sendMove(56, 46);
                }}
                title="고서실 앞으로 이동"
              >
                고서실
              </button>
              <button
                type="button"
                className="minimap-zone"
                style={{ left: '40%', top: 6 }}
                onClick={() => {
                  setPlayerPos({ x: 50, y: 66 });
                  sendMove(50, 66);
                }}
                title="열람실 중앙으로 이동"
              >
                열람실
              </button>
              <button
                type="button"
                className="minimap-zone"
                style={{ right: 6, top: 6 }}
                onClick={() => {
                  setPlayerPos({ x: 78, y: 64 });
                  sendMove(78, 64);
                }}
                title="휴게실로 이동"
              >
                휴게실
              </button>
              <button
                type="button"
                className="minimap-zone"
                style={{ left: 6, bottom: 6 }}
                onClick={() => {
                  setPlayerPos({ x: 24, y: 68 });
                  sendMove(24, 68);
                }}
                title="정원 창가로 이동"
              >
                정원
              </button>
              <div
                className="minimap-dot"
                style={{ left: `${playerPos.x}%`, top: `${playerPos.y}%` }}
              />
            </div>
            <div style={{ fontSize: 11.5, color: '#e8d8ba' }}>
              🪷 현재 위치: <strong>{currentZone}</strong>
            </div>
          </div>

          {/* Bottom-Center Quick Action Dock */}
          <div
            className="hall-bottom-dock"
            onClick={(e) => e.stopPropagation()}
          >
            <button className="dock-btn" onClick={() => onNavigate('reader')}>
              <BookOpen size={15} />
              책 읽기
            </button>
            <button className="dock-btn" onClick={() => onOpenBook('hanja-story')}>
              <Sparkles size={15} />
              한자야 놀자
            </button>
            <button className="dock-btn" onClick={() => onNavigate('studio')}>
              <Palette size={15} />
              캐릭터 꾸미기
            </button>
          </div>

          {/* Bottom-Right Cozy One-Line Guestbook (한 줄 방명록) */}
          <div
            className="hall-guestbook"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                fontFamily: 'var(--font-serif)',
                fontSize: 13.5,
                fontWeight: 700,
                color: '#f7ecda',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span>{wsStatus === 'connected' ? '실시간 대화 · 방명록' : '한 줄 방명록'}</span>
              <span style={{ fontSize: 11, color: '#b7cca3', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Users size={12} />
                {wsStatus === 'connected' ? `${onlineCount}명 접속` : '조용한 독서 흔적'}
              </span>
            </div>
            <div className="guestbook-list" ref={guestbookListRef}>
              {displayedGuestbook.slice(-12).map((entry) => (
                <div key={entry.id}>
                  <strong style={{ color: entry.isUser ? '#f4c77b' : '#b7d39c' }}>
                    {entry.author}:
                  </strong>{' '}
                  <span style={{ color: '#f3e7d0' }}>{entry.message}</span>
                </div>
              ))}
            </div>
            <form className="guestbook-input-row" onSubmit={handleGuestbookSubmit}>
              <input
                className="guestbook-input"
                type="text"
                maxLength={80}
                placeholder="한 줄 감상 남기기..."
                value={guestDraft}
                onChange={(e) => setGuestDraft(e.target.value)}
              />
              <button
                type="submit"
                className="icon-btn active"
                title="방명록 남기기"
              >
                <Send size={15} />
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
};
