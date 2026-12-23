import { DurableObject } from 'cloudflare:workers';

export interface Env {
  HANOK_ROOM: DurableObjectNamespace<HanokRoom>;
  ASSETS: Fetcher;
}

interface PeerAttachment {
  id: string;
  nickname: string;
  avatarId: string;
  accessory: string;
  x: number;
  y: number;
  currentBook?: string;
  lastChatAt: number;
}

interface GuestbookRow {
  id: string;
  author: string;
  book_title: string | null;
  message: string;
  created_at: number;
}

const VALID_AVATARS = new Set([
  'avatar_modern_beige',
  'avatar_scholar_green',
  'avatar_hanbok_pink',
  'avatar_hanbok_purple',
  'avatar_scholar_blue',
  'avatar_hanbok_sage',
]);

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));
}

function sanitizeText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

function formatKstTime(ts: number): string {
  try {
    const d = new Date(ts);
    return new Intl.DateTimeFormat('ko-KR', {
      timeZone: 'Asia/Seoul',
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return '방금 전';
  }
}

export class HanokRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS guestbook (
          id TEXT PRIMARY KEY,
          author TEXT NOT NULL,
          book_title TEXT,
          message TEXT NOT NULL,
          created_at INTEGER NOT NULL
        )
      `);

      const countRow = this.ctx.storage.sql
        .exec<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM guestbook')
        .one();
      if (countRow.cnt === 0) {
        const now = Date.now();
        const seeds: [string, string, string, string, number][] = [
          [
            'seed-1',
            '한옥탐험가',
            '춘향전',
            '창호지 너머 햇살 받으며 『춘향전』 읽으니 마음이 차분해져요.',
            now - 3600_000 * 3,
          ],
          [
            'seed-2',
            '고전마스터',
            '홍길동전',
            '홍길동이 율도국을 세우는 대목은 언제 읽어도 통쾌하네요!',
            now - 3600_000 * 2,
          ],
          [
            'seed-3',
            '한옥지기',
            '한자야 놀자 이야기책',
            '한옥도서관에 오신 것을 환영합니다. 조용히 독서와 대화를 나누어 보세요 🍵',
            now - 3600_000,
          ],
        ];
        for (const row of seeds) {
          this.ctx.storage.sql.exec(
            'INSERT OR IGNORE INTO guestbook (id, author, book_title, message, created_at) VALUES (?, ?, ?, ?, ?)',
            ...row
          );
        }
      }
    });
  }

  private getRecentGuestbook() {
    const rows = this.ctx.storage.sql
      .exec<GuestbookRow>(
        'SELECT id, author, book_title, message, created_at FROM guestbook ORDER BY created_at DESC LIMIT 40'
      )
      .toArray()
      .reverse();

    return rows.map((r) => ({
      id: r.id,
      author: r.author,
      bookTitle: r.book_title ?? undefined,
      message: r.message,
      timestamp: formatKstTime(r.created_at),
    }));
  }

  private getAllPeers(exclude?: WebSocket): PeerAttachment[] {
    const peers: PeerAttachment[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === exclude) continue;
      const att = ws.deserializeAttachment() as PeerAttachment | null;
      if (att && att.id) {
        peers.push(att);
      }
    }
    return peers;
  }

  private broadcast(payload: unknown, exclude?: WebSocket) {
    const data = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === exclude) continue;
      try {
        ws.send(data);
      } catch {
        // Ignore broken sockets; hibernation cleanup handles them
      }
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.endsWith('/guestbook') && request.method === 'GET') {
      return Response.json(
        { entries: this.getRecentGuestbook() },
        {
          headers: {
            'Access-Control-Allow-Origin': '*',
          },
        }
      );
    }

    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    const peerId = crypto.randomUUID().slice(0, 8);
    const initialAttachment: PeerAttachment = {
      id: peerId,
      nickname: '방문자',
      avatarId: 'avatar_modern_beige',
      accessory: 'none',
      x: 50,
      y: 74,
      lastChatAt: 0,
    };

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(initialAttachment);

    server.send(
      JSON.stringify({
        type: 'init',
        selfId: peerId,
        peers: this.getAllPeers(server),
        guestbook: this.getRecentGuestbook(),
        onlineCount: this.ctx.getWebSockets().length,
      })
    );

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, rawMessage: string | ArrayBuffer) {
    if (typeof rawMessage !== 'string') return;
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(rawMessage) as Record<string, unknown>;
    } catch {
      return;
    }

    const current = (ws.deserializeAttachment() as PeerAttachment | null) ?? {
      id: crypto.randomUUID().slice(0, 8),
      nickname: '방문자',
      avatarId: 'avatar_modern_beige',
      accessory: 'none',
      x: 50,
      y: 74,
      lastChatAt: 0,
    };

    if (msg.type === 'join' || msg.type === 'profile') {
      const nickname = sanitizeText(msg.nickname, 14) || current.nickname;
      const avatarId =
        typeof msg.avatarId === 'string' && VALID_AVATARS.has(msg.avatarId)
          ? msg.avatarId
          : current.avatarId;
      const accessory = sanitizeText(msg.accessory, 16) || 'none';
      const x = clamp(Number(msg.x ?? current.x), 16, 86);
      const y = clamp(Number(msg.y ?? current.y), 43, 82);
      const currentBook = sanitizeText(msg.currentBook, 30) || undefined;

      const updated: PeerAttachment = {
        ...current,
        nickname,
        avatarId,
        accessory,
        x,
        y,
        currentBook,
      };
      ws.serializeAttachment(updated);

      this.broadcast(
        {
          type: 'peer_upsert',
          peer: updated,
          onlineCount: this.ctx.getWebSockets().length,
        },
        ws
      );
      return;
    }

    if (msg.type === 'move') {
      const x = clamp(Number(msg.x), 16, 86);
      const y = clamp(Number(msg.y), 43, 82);
      const updated: PeerAttachment = { ...current, x, y };
      ws.serializeAttachment(updated);

      this.broadcast(
        {
          type: 'peer_move',
          id: updated.id,
          x,
          y,
        },
        ws
      );
      return;
    }

    if (msg.type === 'chat') {
      const now = Date.now();
      if (now - current.lastChatAt < 1000) {
        return; // Simple 1s anti-spam cooldown
      }
      const text = sanitizeText(msg.message, 100);
      if (!text) return;

      const bookTitle = sanitizeText(msg.bookTitle, 30) || null;
      const entryId = `gb-${now}-${current.id}`;
      this.ctx.storage.sql.exec(
        'INSERT INTO guestbook (id, author, book_title, message, created_at) VALUES (?, ?, ?, ?, ?)',
        entryId,
        current.nickname,
        bookTitle,
        text,
        now
      );

      // Keep table lean (latest 150 entries)
      this.ctx.storage.sql.exec(`
        DELETE FROM guestbook
        WHERE id NOT IN (
          SELECT id FROM guestbook ORDER BY created_at DESC LIMIT 150
        )
      `);

      const updated: PeerAttachment = { ...current, lastChatAt: now };
      ws.serializeAttachment(updated);

      this.broadcast({
        type: 'chat',
        peerId: current.id,
        entry: {
          id: entryId,
          author: current.nickname,
          bookTitle: bookTitle ?? undefined,
          message: text,
          timestamp: formatKstTime(now),
        },
      });
    }
  }

  async webSocketClose(ws: WebSocket) {
    const att = ws.deserializeAttachment() as PeerAttachment | null;
    if (att?.id) {
      this.broadcast(
        {
          type: 'peer_leave',
          id: att.id,
          onlineCount: Math.max(0, this.ctx.getWebSockets().length - 1),
        },
        ws
      );
    }
  }

  async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/room/')) {
      const parts = url.pathname.split('/').filter(Boolean); // ['api', 'room', roomId, action]
      const roomId = parts[2] || 'main-hall';
      const stub = env.HANOK_ROOM.getByName(roomId);
      return stub.fetch(request);
    }

    if (url.pathname === '/api/health') {
      return Response.json({ ok: true, service: '한옥도서관' });
    }

    return env.ASSETS.fetch(request);
  },
};
