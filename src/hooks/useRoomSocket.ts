import { useCallback, useEffect, useRef, useState } from 'react';
import { GuestbookEntry, UserProfile } from '../types';

export interface RemotePeer {
  id: string;
  nickname: string;
  avatarId: string;
  accessory: string;
  x: number;
  y: number;
  bubble?: string;
}

export type ConnectionStatus = 'connecting' | 'connected' | 'offline';

interface UseRoomSocketOptions {
  roomId?: string;
  profile: UserProfile;
  initialPos: { x: number; y: number };
  onIncomingChat?: (entry: GuestbookEntry, isSelf: boolean) => void;
}

export function useRoomSocket({
  roomId = 'main-hall',
  profile,
  initialPos,
  onIncomingChat,
}: UseRoomSocketOptions) {
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [peers, setPeers] = useState<Record<string, RemotePeer>>({});
  const [onlineCount, setOnlineCount] = useState<number>(1);
  const [remoteGuestbook, setRemoteGuestbook] = useState<GuestbookEntry[] | null>(null);
  const [aiNpcBubble, setAiNpcBubble] = useState<string>('');

  const wsRef = useRef<WebSocket | null>(null);
  const selfIdRef = useRef<string>('');
  const lastMoveSentRef = useRef<number>(0);
  const profileRef = useRef(profile);
  const posRef = useRef(initialPos);
  const onChatRef = useRef(onIncomingChat);

  profileRef.current = profile;
  posRef.current = initialPos;
  onChatRef.current = onIncomingChat;

  useEffect(() => {
    let closed = false;
    let reconnectTimer: number | undefined;

    // Immediately clear previous room's peers & chat when switching rooms
    setPeers({});
    setRemoteGuestbook([]);
    setOnlineCount(1);

    const connect = () => {
      if (closed) return;
      setStatus('connecting');

      const DEFAULT_WORKER_ORIGIN = 'https://hanok-library.justseoul.workers.dev';
      const configuredOrigin =
        import.meta.env.VITE_API_ORIGIN ||
        (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
          ? DEFAULT_WORKER_ORIGIN
          : window.location.hostname.endsWith('.workers.dev')
          ? window.location.origin
          : DEFAULT_WORKER_ORIGIN);
      const wsBase = configuredOrigin.replace(/^http/, 'ws');
      const wsUrl = `${wsBase}/api/room/${encodeURIComponent(roomId)}/ws`;

      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl);
      } catch {
        setStatus('offline');
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        if (closed) return;
        setStatus('connected');
        ws.send(
          JSON.stringify({
            type: 'join',
            nickname: profileRef.current.nickname,
            avatarId: profileRef.current.avatarId,
            accessory: profileRef.current.accessory,
            x: posRef.current.x,
            y: posRef.current.y,
          })
        );
      };

      ws.onmessage = (event) => {
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        if (data.type === 'init') {
          selfIdRef.current = String(data.selfId ?? '');
          const list = Array.isArray(data.peers) ? (data.peers as RemotePeer[]) : [];
          const nextPeers: Record<string, RemotePeer> = {};
          for (const p of list) {
            if (p.id && p.id !== selfIdRef.current) {
              nextPeers[p.id] = p;
            }
          }
          setPeers(nextPeers);
          if (typeof data.onlineCount === 'number') {
            setOnlineCount(data.onlineCount);
          }
          if (Array.isArray(data.guestbook)) {
            setRemoteGuestbook((data.guestbook as GuestbookEntry[]).slice(-30));
          }
          return;
        }

        if (data.type === 'peer_upsert' && data.peer) {
          const peer = data.peer as RemotePeer;
          if (peer.id && peer.id !== selfIdRef.current) {
            setPeers((prev) => ({
              ...prev,
              [peer.id]: { ...prev[peer.id], ...peer },
            }));
          }
          if (typeof data.onlineCount === 'number') {
            setOnlineCount(data.onlineCount);
          }
          return;
        }

        if (data.type === 'peer_move' && typeof data.id === 'string') {
          const id = data.id;
          if (id === selfIdRef.current) return;
          setPeers((prev) => {
            const existing = prev[id];
            if (!existing) return prev;
            return {
              ...prev,
              [id]: {
                ...existing,
                x: Number(data.x ?? existing.x),
                y: Number(data.y ?? existing.y),
              },
            };
          });
          return;
        }

        if (data.type === 'peer_leave' && typeof data.id === 'string') {
          const id = data.id;
          setPeers((prev) => {
            const copy = { ...prev };
            delete copy[id];
            return copy;
          });
          if (typeof data.onlineCount === 'number') {
            setOnlineCount(data.onlineCount);
          }
          return;
        }

        if (data.type === 'chat_reset') {
          setRemoteGuestbook([]);
          return;
        }

        if (data.type === 'ai_reply' && data.entry) {
          const entry = data.entry as GuestbookEntry;
          setRemoteGuestbook((prev) => {
            const list = prev ?? [];
            if (list.some((item) => item.id === entry.id)) return list;
            return [...list, entry].slice(-30);
          });
          setAiNpcBubble(entry.message);
          window.setTimeout(() => {
            setAiNpcBubble((cur) => (cur === entry.message ? '' : cur));
          }, 9000);
          return;
        }

        if (data.type === 'chat' && data.entry) {
          const entry = data.entry as GuestbookEntry;
          const peerId = String(data.peerId ?? '');
          const isSelf = peerId === selfIdRef.current;

          setRemoteGuestbook((prev) => {
            const list = prev ?? [];
            if (list.some((item) => item.id === entry.id)) return list;
            return [...list, { ...entry, isUser: isSelf }].slice(-30);
          });

          if (!isSelf && peerId) {
            setPeers((prev) => {
              const target = prev[peerId];
              if (!target) return prev;
              return {
                ...prev,
                [peerId]: { ...target, bubble: entry.message },
              };
            });
            window.setTimeout(() => {
              setPeers((prev) => {
                const target = prev[peerId];
                if (!target || target.bubble !== entry.message) return prev;
                return { ...prev, [peerId]: { ...target, bubble: undefined } };
              });
            }, 6500);
          }

          onChatRef.current?.({ ...entry, isUser: isSelf }, isSelf);
        }
      };

      ws.onclose = () => {
        if (closed) return;
        setStatus('offline');
        reconnectTimer = window.setTimeout(connect, 4500);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      closed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [roomId]);

  // Sync profile changes if already connected
  useEffect(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'profile',
          nickname: profile.nickname,
          avatarId: profile.avatarId,
          accessory: profile.accessory,
          x: posRef.current.x,
          y: posRef.current.y,
        })
      );
    }
  }, [profile.nickname, profile.avatarId, profile.accessory]);

  const sendMove = useCallback((x: number, y: number) => {
    const now = Date.now();
    if (now - lastMoveSentRef.current < 80) return;
    lastMoveSentRef.current = now;
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'move', x, y }));
    }
  }, []);

  const sendChat = useCallback(
    (message: string, bookTitle?: string): boolean => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'chat', roomId, message, bookTitle }));
        return true;
      }
      return false;
    },
    [roomId]
  );

  return {
    status,
    peers: Object.values(peers),
    onlineCount,
    remoteGuestbook,
    aiNpcBubble,
    sendMove,
    sendChat,
  };
}
