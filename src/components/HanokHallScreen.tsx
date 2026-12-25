import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Home,
  Library,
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
import { validateGuestbookMessage } from '../utils/chatFilter';
import { AvatarWithAccessory } from './AvatarWithAccessory';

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
  const [roomCounts, setRoomCounts] = useState<Record<RoomKey, number>>({
    archive: 0,
    'main-hall': 0,
    lounge: 0,
    garden: 0,
  });
  const [npcPositions, setNpcPositions] = useState(() =>
    room.npcs.map((n) => ({ id: n.id, x: n.x, y: n.y, lineIdx: 0 }))
  );
  const [activeNpcBubble, setActiveNpcBubble] = useState<string>(room.npcs[0]?.id ?? '');
  const [guestDraft, setGuestDraft] = useState('');
  const [chatNotice, setChatNotice] = useState('');
  const [cooldownSec, setCooldownSec] = useState(0);
  const lastChatSentAtRef = useRef<number>(0);
  const lastChatTextRef = useRef<string>('');
  const [searchQuery, setSearchQuery] = useState('');

  const keysPressed = useRef<Set<string>>(new Set());
  const targetPosRef = useRef<{ x: number; y: number } | null>(null);
  const draggingPointerId = useRef<number | null>(null);
  const [tapRipple, setTapRipple] = useState<{ x: number; y: number; key: number } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const guestbookListRef = useRef<HTMLDivElement | null>(null);

  const {
    status: wsStatus,
    peers: remotePeers,
    onlineCount,
    remoteGuestbook,
    aiNpcBubble,
    sendMove,
    sendChat,
  } = useRoomSocket({
    roomId: roomKey,
    profile: store.profile,
    initialPos: playerPos,
  });

  const displayedGuestbook = wsStatus === 'connected' ? (remoteGuestbook ?? []) : store.guestbook;

  // Poll live per-room real user counts so the minimap shows where people actually are
  useEffect(() => {
    const apiOrigin =
      import.meta.env.VITE_API_ORIGIN ||
      (window.location.hostname.endsWith('.workers.dev')
        ? window.location.origin
        : 'https://hanok-library.justseoul.workers.dev');
    let active = true;
    const fetchCounts = () => {
      fetch(`${apiOrigin}/api/rooms/counts`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { counts?: Partial<Record<RoomKey, number>> } | null) => {
          if (!active || !data?.counts) return;
          setRoomCounts((prev) => ({ ...prev, ...data.counts }));
        })
        .catch(() => {
          // ignore offline
        });
    };
    fetchCounts();
    const timer = window.setInterval(fetchCounts, 10000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [roomKey, onlineCount]);

  // Reset NPCs and player spawn whenever switching rooms
  const enterRoom = (nextKey: RoomKey) => {
    if (nextKey === roomKey) return;
    const target = HANOK_ROOMS[nextKey];
    targetPosRef.current = null;
    draggingPointerId.current = null;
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

  // Smooth WASD / Arrow + Touch/Click walk-to-target movement loop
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
        targetPosRef.current = null;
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
      if (keys.size > 0) {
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
        return;
      }

      const target = targetPosRef.current;
      if (!target) return;

      setPlayerPos((prev) => {
        const dx = target.x - prev.x;
        const dy = target.y - prev.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 1.25) {
          if (draggingPointerId.current === null) {
            targetPosRef.current = null;
          }
          if (dist > 0.05) {
            sendMove(target.x, target.y);
            return { x: target.x, y: target.y };
          }
          return prev;
        }
        const step = 1.35;
        const nextX = Math.min(WALK_BOUNDS.maxX, Math.max(WALK_BOUNDS.minX, prev.x + (dx / dist) * step));
        const nextY = Math.min(WALK_BOUNDS.maxY, Math.max(WALK_BOUNDS.minY, prev.y + (dy / dist) * step));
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

  const getStageCoords = (clientX: number, clientY: number) => {
    if (!stageRef.current) return null;
    const rect = stageRef.current.getBoundingClientRect();
    const xPct = ((clientX - rect.left) / rect.width) * 100;
    const yPct = ((clientY - rect.top) / rect.height) * 100;
    return {
      x: Math.min(WALK_BOUNDS.maxX, Math.max(WALK_BOUNDS.minX, xPct)),
      y: Math.min(WALK_BOUNDS.maxY, Math.max(WALK_BOUNDS.minY, yPct)),
    };
  };

  const isInteractiveOverlay = (target: EventTarget | null) => {
    if (!(target instanceof HTMLElement)) return false;
    return Boolean(
      target.closest(
        'button, input, textarea, .hall-minimap, .hall-bottom-dock, .hall-guestbook, .hall-hotspot, .hall-character, .hall-room-badge'
      )
    );
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (isInteractiveOverlay(e.target)) return;
    const coords = getStageCoords(e.clientX, e.clientY);
    if (!coords) return;
    draggingPointerId.current = e.pointerId;
    targetPosRef.current = coords;
    setTapRipple({ x: coords.x, y: coords.y, key: Date.now() });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingPointerId.current !== e.pointerId) return;
    const coords = getStageCoords(e.clientX, e.clientY);
    if (!coords) return;
    targetPosRef.current = coords;
  };

  const handleStagePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingPointerId.current !== e.pointerId) return;
    draggingPointerId.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = window.setInterval(() => {
      const remain = Math.ceil((3000 - (Date.now() - lastChatSentAtRef.current)) / 1000);
      setCooldownSec(remain > 0 ? remain : 0);
    }, 250);
    return () => window.clearInterval(t);
  }, [cooldownSec]);

  const handleGuestbookSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const now = Date.now();
    const remainMs = 3000 - (now - lastChatSentAtRef.current);
    if (remainMs > 0) {
      const sec = Math.ceil(remainMs / 1000);
      setCooldownSec(sec);
      setChatNotice(`잠시 후 다시 남겨 주세요 (${sec}초)`);
      return;
    }

    const check = validateGuestbookMessage(guestDraft, lastChatTextRef.current);
    if (!check.ok) {
      setChatNotice(check.reason);
      return;
    }

    lastChatSentAtRef.current = now;
    lastChatTextRef.current = check.text;
    setCooldownSec(3);
    setChatNotice('');

    const sentOnline = sendChat(check.text);
    if (!sentOnline) {
      onAddGuestbook(check.text);
    }
    setPlayerBubble(check.text);
    setGuestDraft('');
    window.setTimeout(() => {
      setPlayerBubble((cur) => (cur === check.text ? '' : cur));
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
        <nav className="topbar-nav">
          <button className="nav-pill" onClick={() => onNavigate('lobby')}>
            <Home size={14} />
            로비
          </button>
          <button className="nav-pill" onClick={() => onNavigate('reader')}>
            <BookOpen size={14} />
            열람실
          </button>
          <button className="nav-pill active" onClick={() => onNavigate('hall')}>
            <Library size={14} />
            마루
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
        </nav>
      </header>

      {/* Interactive Hanok Multi-Room Stage */}
      <main className="hall-stage-wrap">
        <div
          ref={stageRef}
          className="hall-canvas"
          style={{ backgroundImage: room.backgroundCss }}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerEnd}
          onPointerCancel={handleStagePointerEnd}
        >
          {tapRipple && (
            <div
              key={tapRipple.key}
              className="hall-tap-ripple"
              style={{ left: `${tapRipple.x}%`, top: `${tapRipple.y}%` }}
            />
          )}

          {/* Current Room Badge (top-left) */}
          <div
            className="hall-room-badge"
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
            const bubbleText = aiNpcBubble || (activeNpcBubble === npc.id ? npc.lines[state.lineIdx] : '');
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
                title="클릭하거나 대화창에 말을 걸어 보세요 (GLM AI)"
              >
                {bubbleText && (
                  <div className="speech-bubble">{bubbleText}</div>
                )}
                <div className="nameplate npc-ai">
                  <span className="nameplate-tag ai">AI</span>
                  <span>{npc.name}</span>
                </div>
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
                <div className="nameplate peer-live">
                  <span className="live-user-dot" aria-hidden="true" />
                  <span>
                    {peer.nickname}{' '}
                    {peerAcc && peerAcc.id !== 'none' ? peerAcc.badge : ''}
                  </span>
                </div>
                <AvatarWithAccessory
                  avatarId={peerAvatar.id}
                  sprite={peerAvatar.sprite}
                  alt={peer.nickname}
                  accessory={peer.accessory}
                  size="hall"
                  imgClassName="hall-sprite"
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
              <span className="live-user-dot self" aria-hidden="true" />
              <span>
                {store.profile.nickname}{' '}
                {accessory && accessory.id !== 'none' ? accessory.badge : ''}
              </span>
            </div>
            <AvatarWithAccessory
              avatarId={playerAvatar.id}
              sprite={playerAvatar.sprite}
              alt={store.profile.nickname}
              accessory={store.profile.accessory}
              size="hall"
              imgClassName="hall-sprite"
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
                고서실{(roomKey === 'archive' ? onlineCount : roomCounts.archive) > 0 ? ` · ${roomKey === 'archive' ? onlineCount : roomCounts.archive}` : ''}
              </button>
              <button
                type="button"
                className={`minimap-zone ${roomKey === 'main-hall' ? 'active' : ''}`}
                style={{ left: '36%', top: 6 }}
                onClick={() => enterRoom('main-hall')}
              >
                열람실{(roomKey === 'main-hall' ? onlineCount : roomCounts['main-hall']) > 0 ? ` · ${roomKey === 'main-hall' ? onlineCount : roomCounts['main-hall']}` : ''}
              </button>
              <button
                type="button"
                className={`minimap-zone ${roomKey === 'lounge' ? 'active' : ''}`}
                style={{ right: 6, top: 6 }}
                onClick={() => enterRoom('lounge')}
              >
                휴게실{(roomKey === 'lounge' ? onlineCount : roomCounts.lounge) > 0 ? ` · ${roomKey === 'lounge' ? onlineCount : roomCounts.lounge}` : ''}
              </button>
              <button
                type="button"
                className={`minimap-zone ${roomKey === 'garden' ? 'active' : ''}`}
                style={{ left: 6, bottom: 6 }}
                onClick={() => enterRoom('garden')}
              >
                정원{(roomKey === 'garden' ? onlineCount : roomCounts.garden) > 0 ? ` · ${roomKey === 'garden' ? onlineCount : roomCounts.garden}` : ''}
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
              {displayedGuestbook.length === 0 ? (
                <div style={{ color: '#c8bca6', fontSize: 11.5, padding: '6px 2px' }}>
                  매 정시(1시간 단위)에 대화가 새로 비워집니다. 첫 인사를 남겨 보세요.
                </div>
              ) : (
                displayedGuestbook.slice(-30).map((entry) => (
                  <div key={entry.id}>
                    <strong style={{ color: entry.isUser ? '#f4c77b' : '#b7d39c' }}>
                      {entry.author}:
                    </strong>{' '}
                    <span style={{ color: '#f3e7d0' }}>{entry.message}</span>
                  </div>
                ))
              )}
            </div>
            <div className={`guestbook-quiet-note ${chatNotice ? 'warn' : ''}`}>
              {chatNotice || '🌿 조용한 독서 공간입니다 · 대화는 매 정시(1시간마다) 초기화됩니다.'}
            </div>
            <form className="guestbook-input-row" onSubmit={handleGuestbookSubmit}>
              <input
                className="guestbook-input"
                type="text"
                maxLength={80}
                placeholder={
                  cooldownSec > 0
                    ? `${cooldownSec}초 후 다시 입력할 수 있습니다...`
                    : `${room.shortName}에 한 줄 남기기...`
                }
                value={guestDraft}
                onChange={(e) => {
                  setGuestDraft(e.target.value);
                  if (chatNotice) setChatNotice('');
                }}
              />
              <button
                type="submit"
                className="icon-btn active"
                disabled={cooldownSec > 0}
                title={cooldownSec > 0 ? `${cooldownSec}초 대기` : '방명록 남기기'}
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
