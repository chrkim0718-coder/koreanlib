import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Home,
  MapPin,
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
import { HANOK_ROOMS, RoomKey } from '../data/rooms';
import { useRoomSocket } from '../hooks/useRoomSocket';
import { LibraryStorage, ScreenId } from '../types';

interface HanokHallScreenProps {
  store: LibraryStorage;
  onNavigate: (screen: ScreenId) => void;
  onOpenBook: (bookId: string) => void;
  onAddGuestbook: (message: string, bookTitle?: string) => void;
  onToggleBgm: () => void;
  bgmTitle?: string;
  onNextBgm?: () => void;
  ambientControl?: React.ReactNode;
}

const WALK_BOUNDS = { minX: 16, maxX: 86, minY: 43, maxY: 82 };

export const HanokHallScreen: React.FC<HanokHallScreenProps> = ({
  store,
  onNavigate,
  onOpenBook,
  onAddGuestbook,
  onToggleBgm,
  bgmTitle,
  onNextBgm,
  ambientControl,
}) => {
  const [roomKey, setRoomKey] = useState<RoomKey>('main-hall');
  const room = HANOK_ROOMS[roomKey];

  const [playerPos, setPlayerPos] = useState(room.spawn);
  const [playerBubble, setPlayerBubble] = useState<string>('');
  const [roomToast, setRoomToast] = useState<string>('');
  const [npcPositions, setNpcPositions] = useState(() =>
    room.npcs.map((n) => ({ id: n.id, x: n.x, y: n.y, lineIdx: 0 }))
  );
  const [activeNpcBubble, setActiveNpcBubble] = useState<string>(room.npcs[0]?.id ?? '');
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
    roomId: roomKey,
    profile: store.profile,
    initialPos: playerPos,
  });

  const displayedGuestbook = remoteGuestbook ?? store.guestbook;

  // Reset NPCs and player spawn whenever switching rooms
  const enterRoom = (nextKey: RoomKey) => {
    if (nextKey === roomKey) return;
    const target = HANOK_ROOMS[nextKey];
    setRoomKey(nextKey);
    setPlayerPos(target.spawn);
    setNpcPositions(
      target.npcs.map((n) => ({ id: n.id, x: n.x, y: n.y, lineIdx: 0 }))
    );
    setActiveNpcBubble(target.npcs[0]?.id ?? '');
    setRoomToast(`${target.name}에 입장했습니다 — ${target.subtitle}`);
    window.setTimeout(() => {
      setRoomToast((cur) =>
        cur.startsWith(target.name) ? '' : cur
      );
    }, 3200);
  };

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
        const nearest = room.hotspots.find(
          (s) => Math.hypot(s.x - playerPos.x, s.y - playerPos.y) < 20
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
  }, [onOpenBook, playerPos.x, playerPos.y, room.hotspots, sendMove]);

  // Gentle ambient NPC speech & subtle strolling
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (room.npcs.length === 0) return;
      const pick = room.npcs[Math.floor(Math.random() * room.npcs.length)];
      setActiveNpcBubble(pick.id);
      setNpcPositions((prev) =>
        prev.map((p) => {
          if (p.id !== pick.id) return p;
          const base = room.npcs.find((n) => n.id === p.id);
          if (!base) return p;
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
  }, [room.npcs]);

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
                ? `${room.name} 실시간 접속 중 · ${onlineCount}명`
                : `${room.name} · 방문자 흔적과 방명록`}
            </div>
          </div>
        </div>

        {/* Center Search Box */}
        <div style={{ position: 'relative', width: '100%', maxWidth: 320 }}>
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
          {ambientControl}
          <button
            className={`icon-btn ${store.bgmEnabled ? 'active' : ''}`}
            onClick={onToggleBgm}
            title={store.bgmEnabled ? `재생 중: ${bgmTitle ?? '한옥 BGM'}` : '한옥 BGM 켜기 (10곡)'}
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

      {/* Interactive Hanok Multi-Room Stage */}
      <main className="hall-stage-wrap">
        <div
          ref={stageRef}
          className="hall-canvas"
          style={{ backgroundImage: room.backgroundCss }}
          onClick={handleFloorClick}
        >
          {/* Current Room Badge (top-left) */}
          <div
            style={{
              position: 'absolute',
              left: 14,
              top: 14,
              zIndex: 20,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '7px 13px',
              borderRadius: 12,
              background: 'rgba(26, 18, 12, 0.82)',
              border: '1px solid rgba(217, 178, 111, 0.45)',
              backdropFilter: 'blur(6px)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <MapPin size={15} color="#d9b26f" />
            <div>
              <div style={{ fontFamily: 'var(--font-serif)', fontSize: 13.5, fontWeight: 700 }}>
                {room.name}
              </div>
              <div style={{ fontSize: 11, color: '#d4c09f' }}>{room.subtitle}</div>
            </div>
          </div>

          {/* Room Transition Toast */}
          {roomToast && (
            <div
              style={{
                position: 'absolute',
                left: '50%',
                top: 16,
                transform: 'translateX(-50%)',
                zIndex: 30,
                padding: '8px 16px',
                borderRadius: 999,
                background: 'rgba(40, 58, 43, 0.94)',
                border: '1px solid #9ab886',
                color: '#f8f2e4',
                fontSize: 12.5,
                fontWeight: 600,
                boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
              }}
            >
              🏮 {roomToast}
            </div>
          )}

          {/* Interactive Bookshelf Hotspots for Current Room */}
          {room.hotspots.map((shelf) => {
            const near =
              Math.hypot(shelf.x - playerPos.x, shelf.y - playerPos.y) < 20;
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

          {/* NPC Quiet Readers in Current Room */}
          {room.npcs.map((npc) => {
            const state = npcPositions.find((p) => p.id === npc.id) ?? {
              id: npc.id,
              x: npc.x,
              y: npc.y,
              lineIdx: 0,
            };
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

          {/* Bottom-Left Interactive Room Minimap */}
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
              <span style={{ fontSize: 10.5, color: '#c5b495' }}>방 클릭 이동</span>
            </div>
            <div className="minimap-grid">
              <button
                type="button"
                className={`minimap-zone ${roomKey === 'archive' ? 'active' : ''}`}
                style={{ left: 6, top: 6 }}
                onClick={() => enterRoom('archive')}
              >
                고서실
              </button>
              <button
                type="button"
                className={`minimap-zone ${roomKey === 'main-hall' ? 'active' : ''}`}
                style={{ left: '37%', top: 6 }}
                onClick={() => enterRoom('main-hall')}
              >
                열람실
              </button>
              <button
                type="button"
                className={`minimap-zone ${roomKey === 'lounge' ? 'active' : ''}`}
                style={{ right: 6, top: 6 }}
                onClick={() => enterRoom('lounge')}
              >
                휴게실
              </button>
              <button
                type="button"
                className={`minimap-zone ${roomKey === 'garden' ? 'active' : ''}`}
                style={{ left: 6, bottom: 6 }}
                onClick={() => enterRoom('garden')}
              >
                정원
              </button>
              <div
                className="minimap-dot"
                style={{ left: `${playerPos.x}%`, top: `${playerPos.y}%` }}
              />
            </div>
            <div style={{ fontSize: 11.5, color: '#e8d8ba' }}>
              🪷 현재 공간: <strong>{room.name}</strong>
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

          {/* Bottom-Right Real-Time Chat / Guestbook */}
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
              <span>{wsStatus === 'connected' ? `${room.shortName} 대화 · 방명록` : '한 줄 방명록'}</span>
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
                placeholder={`${room.shortName}에 한 줄 남기기...`}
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
