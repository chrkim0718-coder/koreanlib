import { DurableObject } from 'cloudflare:workers';

export interface Env {
  HANOK_ROOM: DurableObjectNamespace<HanokRoom>;
  ASSETS: Fetcher;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  AI?: { run: (model: string, input: Record<string, unknown>) => Promise<any> };
}

const DAILY_FREE_AI_LIMIT = 180; // Safely within Cloudflare Workers AI 10,000 Neurons/day free tier
const GLM_MODEL = '@cf/zai-org/glm-4.7-flash';

const COMPANION_PERSONAS: Record<string, { name: string; prompt: string }> = {
  seoyeon: {
    name: '서연',
    prompt:
      '당신은 한옥도서관에서 함께 고전문학을 읽는 다정하고 서정적인 독자 "서연"입니다. 따뜻한 해요체로 2~3문장 이내로 간결하고 깊이 있게 답해 주세요.',
  },
  jihoon: {
    name: '지훈',
    prompt:
      '당신은 한옥도서관 단골 독자 "지훈"입니다. 친근하고 호기심 넘치는 해요체로 2~3문장 이내로 공감하며 답해 주세요.',
  },
  doryeong: {
    name: '책읽는도령',
    prompt:
      '당신은 한자와 고서 해설에 능통한 "책읽는도령"입니다. 품격 있고 다정한 해요체(~지요, ~랍니다)로 2~3문장 이내로 배경 지식을 곁들여 답해 주세요.',
  },
};

interface PeerAttachment {
  id: string;
  mode?: 'hanok' | 'hallasan';
  nickname: string;
  avatarId: string;
  accessory: string;
  x: number;
  y: number;
  z?: number;
  yaw?: number;
  preset?: string;
  gender?: string;
  hat?: string;
  build?: string;
  heightCm?: number;
  tint?: string;
  moving?: boolean;
  sprinting?: boolean;
  resting?: boolean;
  jumping?: boolean;
  distKm?: number;
  lastSeenAt?: number;
  lastActiveAt?: number;
  ghost?: boolean;
  currentBook?: string;
  lastChatAt: number;
  lastChatText?: string;
}

const CHAT_COOLDOWN_MS = 3000;
const CHAT_RESET_INTERVAL_MS = 60 * 60 * 1000; // 1 hour
const HALLASAN_ZOMBIE_MS = 45_000; // Drop unresponsive/dead sockets after 45s
const HALLASAN_AFK_KICK_MS = 5 * 60 * 1000; // Auto-kick AFK hikers after 5 minutes of no movement/chat

function currentHourStart(now = Date.now()): number {
  return Math.floor(now / CHAT_RESET_INTERVAL_MS) * CHAT_RESET_INTERVAL_MS;
}
const PROFANITY_PATTERNS: RegExp[] = [
  /시\s*발|씨\s*발|씨\s*팔|시\s*팔|ㅅ\s*ㅂ|ㅆ\s*ㅂ/i,
  /병\s*신|ㅂ\s*ㅅ|지\s*랄|ㅈ\s*ㄹ|개\s*새\s*끼|새\s*끼/i,
  /존\s*나|ㅈ\s*ㄴ|미\s*친\s*놈|미\s*친\s*년|썅|쌍\s*놈|쌍\s*년/i,
  /꺼\s*져|닥\s*쳐|엿\s*먹|느\s*금\s*마|애\s*미|애\s*비/i,
  /\bfuck\b|\bshit\b|\bbitch\b|\basshole\b|\bbastard\b/i,
];
const REPEATED_CHAR_PATTERN = /(.)\1{7,}/;

function parseGutenbergPlainText(raw: string, gid: number) {
  let body = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');

  const startMatch = body.match(/\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i);
  if (startMatch && startMatch.index !== undefined) {
    body = body.slice(startMatch.index + startMatch[0].length);
  }
  const endMatch = body.match(/\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i);
  if (endMatch && endMatch.index !== undefined) {
    body = body.slice(0, endMatch.index);
  }

  // Split into clean paragraphs
  const rawBlocks = body
    .split(/\n{2,}/)
    .map((b) => b.replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((b) => b.length >= 2 && !/^\[illustration/i.test(b) && !/^transcriber['’]s note/i.test(b));

  // Skip front-matter table of contents if a clear Chapter 1 appears early
  const firstChapIdx = rawBlocks.findIndex(
    (b, idx) => idx > 0 && idx < 60 && /^(CHAPTER\s+(I|1)\b|CHAPTER\s+I\.|I\.\s+[A-Z]|THE\s+GOLDEN\s+BIRD|THE\s+EMPEROR)/i.test(b)
  );
  const blocks = firstChapIdx > 0 ? rawBlocks.slice(firstChapIdx) : rawBlocks;

  const isChapterHeading = (s: string) =>
    s.length <= 80 &&
    (/^(CHAPTER|STORY|PART|BOOK)\s+[IVXLCDM0-9]+/i.test(s) ||
      /^[IVXLCDM]+\.\s+[A-Z]/.test(s));

  const chapters: { index: number; title: string; startPage: number }[] = [];
  const pages: {
    pageNumber: number;
    chapterIndex: number;
    chapterTitle: string;
    heading: string;
    paragraphs: string[];
    featuredQuote: string;
    commentary: string;
    companionComments: Record<string, string>;
  }[] = [];

  let pageNumber = 1;
  let chapterIndex = 1;
  let chapterTitle = 'Chapter 1';
  let bucket: string[] = [];
  let bucketLen = 0;

  const pickQuote = (paras: string[]) => {
    for (const p of paras) {
      const first = p.split(/(?<=[.!?])\s+/)[0]?.trim() ?? p;
      if (first.length >= 16 && first.length <= 120) return first;
    }
    const fb = paras[0] ?? '';
    return fb.length > 100 ? `${fb.slice(0, 100)}…` : fb;
  };

  const flush = () => {
    if (bucket.length === 0) return;
    if (chapters.length === 0) {
      chapters.push({ index: chapterIndex, title: chapterTitle, startPage: pageNumber });
    }
    pages.push({
      pageNumber,
      chapterIndex,
      chapterTitle,
      heading: chapterTitle,
      paragraphs: bucket,
      featuredQuote: pickQuote(bucket),
      commentary: `Project Gutenberg #${gid} 공개 영문 원문입니다. 상단의 [자동번역]을 켜면 문단별 한글 번역이, [영문 낭독]을 누르면 원어민 발음이 함께 제공됩니다.`,
      companionComments: {
        seoyeon: '영문 동화 원문을 한지 위에서 읽으니 색다른 매력이 있어요. 자동번역과 함께 천천히 읽어 보아요.',
        jihoon: '문단별로 번역이 바로 붙어서 모르는 표현도 부담 없이 읽을 수 있네요!',
        doryeong: '영어 원서 읽기는 하루 두세 쪽씩 소리 내어 듣는 것이 가장 좋은 공부법이랍니다.',
      },
    });
    pageNumber += 1;
    bucket = [];
    bucketLen = 0;
  };

  for (const b of blocks) {
    if (pages.length >= 240) break;
    if (isChapterHeading(b)) {
      flush();
      chapterIndex = chapters.length + 1;
      chapterTitle = b.slice(0, 56);
      chapters.push({ index: chapterIndex, title: chapterTitle, startPage: pageNumber });
      continue;
    }
    if (bucket.length > 0 && (bucketLen + b.length > 560 || bucket.length >= 4)) {
      flush();
    }
    bucket.push(b);
    bucketLen += b.length;
  }
  flush();

  return { chapters, pages };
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
  private lastAiReplyAt = 0;
  private afkGhostKeys = new Map<string, number>(); // "nick|rx|rz" -> expireAtMs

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
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS ai_daily_usage (
          day TEXT PRIMARY KEY,
          used INTEGER NOT NULL
        )
      `);
      this.pruneExpiredGuestbook();
    });
  }

  private pruneExpiredGuestbook(now = Date.now()) {
    const cutoff = currentHourStart(now);
    this.ctx.storage.sql.exec('DELETE FROM guestbook WHERE created_at < ?', cutoff);
  }

  private async ensureHourlyAlarm(now = Date.now()) {
    const nextResetAt = currentHourStart(now) + CHAT_RESET_INTERVAL_MS;
    const existing = await this.ctx.storage.getAlarm();
    if (!existing || existing > nextResetAt || existing <= now) {
      await this.ctx.storage.setAlarm(nextResetAt);
    }
  }

  private ghostKey(nick: string, x: number, z: number): string {
    return `${nick}|${Math.round(x)}|${Math.round(z)}`;
  }

  private pruneStaleHallasanPeers(now = Date.now()): Set<string> {
    // Clean expired ghost keys
    for (const [k, exp] of this.afkGhostKeys) {
      if (exp <= now) this.afkGhostKeys.delete(k);
    }
    const sockets = this.ctx.getWebSockets();
    const removedIds = new Set<string>();
    for (const ws of sockets) {
      const att = ws.deserializeAttachment() as PeerAttachment | null;
      if (!att || att.mode !== 'hallasan') continue;
      const lastSeen = att.lastSeenAt ?? 0;
      const lastAct = att.lastActiveAt ?? 0;
      const isZombie = lastSeen > 0 ? (now - lastSeen > HALLASAN_ZOMBIE_MS) : true;
      const isAfk = lastAct > 0 ? (now - lastAct > HALLASAN_AFK_KICK_MS) : true;
      if (isZombie || isAfk) {
        // Remember this frozen (nickname, x, z) for 30 min so unrefreshed old tabs can't ghost-reconnect!
        this.afkGhostKeys.set(this.ghostKey(att.nickname, att.x, att.z ?? 0), now + 30 * 60_000);
        if (isAfk && !isZombie) {
          try {
            ws.send(JSON.stringify({
              type: 'h_kicked',
              reason: 'afk',
              message: '5분 이상 움직임이 없어 멀티방에서 자동 퇴장했습니다.',
            }));
          } catch {}
        }
        try { ws.close(1000, isAfk ? 'afk' : 'timeout'); } catch {}
        removedIds.add(att.id);
      }
    }
    if (removedIds.size) {
      const remain = this.getActiveCount(removedIds);
      for (const id of removedIds) {
        this.broadcast({ type: 'h_peer_leave', id, onlineCount: remain });
      }
    }
    return removedIds;
  }

  private getActiveCount(excludeIds?: Set<string>): number {
    let count = 0;
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as PeerAttachment | null;
      if (!att || !att.id || att.ghost) continue;
      if (excludeIds?.has(att.id)) continue;
      count++;
    }
    return count;
  }

  private async ensureHallasanAlarm(now = Date.now()) {
    const nextAt = now + 30_000;
    const existing = await this.ctx.storage.getAlarm();
    if (!existing || existing > nextAt || existing <= now) {
      await this.ctx.storage.setAlarm(nextAt);
    }
  }

  async alarm() {
    const now = Date.now();
    this.pruneStaleHallasanPeers(now);
    const hasHallasan = this.ctx.getWebSockets().some(
      (ws) => (ws.deserializeAttachment() as PeerAttachment | null)?.mode === 'hallasan'
    );
    if (hasHallasan) {
      await this.ensureHallasanAlarm(now);
      return;
    }
    this.pruneExpiredGuestbook(now);
    this.broadcast({
      type: 'chat_reset',
      guestbook: [],
      resetAt: now,
    });
    if (this.ctx.getWebSockets().length > 0) {
      await this.ensureHourlyAlarm(now);
    }
  }

  private getRecentGuestbook() {
    this.pruneExpiredGuestbook();
    const rows = this.ctx.storage.sql
      .exec<GuestbookRow>(
        'SELECT id, author, book_title, message, created_at FROM guestbook ORDER BY created_at DESC LIMIT 30'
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

  private getAllPeers(exclude?: WebSocket, excludeIds?: Set<string>): PeerAttachment[] {
    const peers: PeerAttachment[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === exclude) continue;
      const att = ws.deserializeAttachment() as PeerAttachment | null;
      if (att && att.id && !att.ghost && !excludeIds?.has(att.id)) {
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

    if (url.pathname.endsWith('/ai-quota') && request.method === 'POST') {
      const today = new Date().toISOString().slice(0, 10);
      const row = this.ctx.storage.sql
        .exec<{ used: number }>('SELECT used FROM ai_daily_usage WHERE day = ?', today)
        .toArray()[0];
      const used = row?.used ?? 0;
      if (used >= DAILY_FREE_AI_LIMIT) {
        return Response.json({ allowed: false, used, remaining: 0, limit: DAILY_FREE_AI_LIMIT });
      }
      const nextUsed = used + 1;
      this.ctx.storage.sql.exec(
        'INSERT INTO ai_daily_usage (day, used) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET used = excluded.used',
        today,
        nextUsed
      );
      // Keep only recent 7 days
      this.ctx.storage.sql.exec(
        'DELETE FROM ai_daily_usage WHERE day < ?',
        new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10)
      );
      return Response.json({
        allowed: true,
        used: nextUsed,
        remaining: Math.max(0, DAILY_FREE_AI_LIMIT - nextUsed),
        limit: DAILY_FREE_AI_LIMIT,
      });
    }

    if (url.pathname.endsWith('/ai-quota') && request.method === 'GET') {
      const today = new Date().toISOString().slice(0, 10);
      const row = this.ctx.storage.sql
        .exec<{ used: number }>('SELECT used FROM ai_daily_usage WHERE day = ?', today)
        .toArray()[0];
      const used = row?.used ?? 0;
      return Response.json({
        used,
        remaining: Math.max(0, DAILY_FREE_AI_LIMIT - used),
        limit: DAILY_FREE_AI_LIMIT,
      });
    }

    if (url.pathname.endsWith('/count') && request.method === 'GET') {
      const removed = this.pruneStaleHallasanPeers();
      return Response.json(
        { count: this.getActiveCount(removed) },
        { headers: { 'Access-Control-Allow-Origin': '*' } }
      );
    }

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

    const isHallasan = url.searchParams.get('mode') === 'hallasan';
    const removed = isHallasan ? this.pruneStaleHallasanPeers() : undefined;
    if (isHallasan && this.getActiveCount(removed) >= 24) {
      return new Response('Room full', { status: 503 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    const peerId = crypto.randomUUID().slice(0, 8);
    const nowTs = Date.now();
    const initialAttachment: PeerAttachment = {
      id: peerId,
      mode: isHallasan ? 'hallasan' : 'hanok',
      nickname: isHallasan ? '산객-' + peerId.slice(0, 4) : '방문자',
      avatarId: 'avatar_modern_beige',
      accessory: 'none',
      x: isHallasan ? 0 : 50,
      y: isHallasan ? 750 : 74,
      z: 0,
      yaw: 0,
      preset: 'woman_hike',
      gender: 'female',
      hat: 'none',
      build: 'normal',
      heightCm: 168,
      tint: '#ffffff',
      distKm: 0,
      lastSeenAt: nowTs,
      lastActiveAt: nowTs,
      lastChatAt: 0,
    };

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(initialAttachment);

    if (isHallasan) {
      await this.ensureHallasanAlarm(nowTs);
      server.send(
        JSON.stringify({
          type: 'h_init',
          selfId: peerId,
          peers: this.getAllPeers(server, removed),
          onlineCount: this.getActiveCount(removed),
        })
      );
      return new Response(null, { status: 101, webSocket: client });
    }

    await this.ensureHourlyAlarm();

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

    if (msg.type === 'h_ping') {
      const now = Date.now();
      ws.serializeAttachment({ ...current, lastSeenAt: now });
      this.pruneStaleHallasanPeers(now);
      return;
    }

    if (msg.type === 'h_join') {
      const now = Date.now();
      const nick = sanitizeText(msg.nickname, 14) || current.nickname;
      const nx = clamp(Number(msg.x ?? 0), -20000, 20000);
      const nz = clamp(Number(msg.z ?? 0), -20000, 20000);
      const gk = this.ghostKey(nick, nx, nz);
      const isGhost = (this.afkGhostKeys.get(gk) ?? 0) > now;
      const updated: PeerAttachment = {
        ...current,
        mode: 'hallasan',
        nickname: nick,
        preset: sanitizeText(msg.preset, 20) || 'woman_hike',
        gender: msg.gender === 'male' ? 'male' : 'female',
        hat: sanitizeText(msg.hat, 12) || 'none',
        build: sanitizeText(msg.build, 12) || 'normal',
        heightCm: clamp(Number(msg.heightCm ?? 168), 155, 195),
        tint: sanitizeText(msg.tint, 12) || '#ffffff',
        x: nx,
        y: clamp(Number(msg.y ?? 750), 0, 3000),
        z: nz,
        yaw: Number.isFinite(Number(msg.yaw)) ? Number(msg.yaw) : 0,
        moving: !!msg.moving,
        sprinting: !!msg.sprinting,
        resting: !!msg.resting,
        jumping: !!msg.jumping,
        distKm: clamp(Number(msg.distKm ?? 0), 0, 20),
        lastSeenAt: now,
        lastActiveAt: now,
        ghost: isGhost,
      };
      ws.serializeAttachment(updated);
      if (!isGhost) {
        this.broadcast(
          { type: 'h_peer_upsert', peer: updated, onlineCount: this.getActiveCount() },
          ws
        );
      }
      return;
    }

    if (msg.type === 'h_state') {
      const now = Date.now();
      const nx = clamp(Number(msg.x ?? current.x), -20000, 20000);
      const ny = clamp(Number(msg.y ?? current.y), 0, 3000);
      const nz = clamp(Number(msg.z ?? current.z ?? 0), -20000, 20000);
      const moved = Math.hypot(nx - (current.x ?? 0), nz - (current.z ?? 0)) > 0.12 || !!msg.moving || !!msg.jumping;
      const wasGhost = !!current.ghost;
      const stillGhost = wasGhost && !moved;
      if (wasGhost && moved) {
        this.afkGhostKeys.delete(this.ghostKey(current.nickname, current.x, current.z ?? 0));
      }
      const updated: PeerAttachment = {
        ...current,
        x: nx,
        y: ny,
        z: nz,
        yaw: Number.isFinite(Number(msg.yaw)) ? Number(msg.yaw) : (current.yaw ?? 0),
        moving: !!msg.moving,
        sprinting: !!msg.sprinting,
        resting: !!msg.resting,
        jumping: !!msg.jumping,
        distKm: clamp(Number(msg.distKm ?? current.distKm ?? 0), 0, 20),
        lastSeenAt: now,
        lastActiveAt: moved ? now : (current.lastActiveAt ?? now),
        ghost: stillGhost,
      };
      ws.serializeAttachment(updated);
      if (stillGhost) return;
      if (wasGhost && moved) {
        this.broadcast({ type: 'h_peer_upsert', peer: updated, onlineCount: this.getActiveCount() }, ws);
        return;
      }
      this.broadcast(
        {
          type: 'h_peer_state',
          id: updated.id,
          x: updated.x,
          y: updated.y,
          z: updated.z,
          yaw: updated.yaw,
          moving: updated.moving,
          sprinting: updated.sprinting,
          resting: updated.resting,
          jumping: updated.jumping,
          distKm: updated.distKm,
        },
        ws
      );
      return;
    }

    if (msg.type === 'h_chat') {
      const now = Date.now();
      if (now - current.lastChatAt < 2000) return;
      const text = sanitizeText(msg.message, 100);
      if (!text || PROFANITY_PATTERNS.some((re) => re.test(text)) || REPEATED_CHAR_PATTERN.test(text)) {
        try {
          ws.send(JSON.stringify({ type: 'h_chat_error', message: '부적절하거나 반복된 메시지는 전송할 수 없습니다.' }));
        } catch {}
        return;
      }
      ws.serializeAttachment({ ...current, lastChatAt: now, lastChatText: text, lastSeenAt: now, lastActiveAt: now });
      this.broadcast({
        type: 'h_chat',
        id: current.id,
        nickname: current.nickname,
        message: text,
        distKm: current.distKm ?? 0,
        timestamp: formatKstTime(now),
      });
      return;
    }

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
      const elapsed = now - current.lastChatAt;
      if (elapsed < CHAT_COOLDOWN_MS) {
        try {
          ws.send(
            JSON.stringify({
              type: 'chat_error',
              code: 'cooldown',
              message: `잠시 후 다시 남겨 주세요 (${Math.ceil((CHAT_COOLDOWN_MS - elapsed) / 1000)}초)`,
            })
          );
        } catch {
          // ignore closed socket
        }
        return;
      }
      const text = sanitizeText(msg.message, 80);
      if (!text) return;

      if (
        PROFANITY_PATTERNS.some((re) => re.test(text)) ||
        REPEATED_CHAR_PATTERN.test(text) ||
        (current.lastChatText && current.lastChatText === text)
      ) {
        try {
          ws.send(
            JSON.stringify({
              type: 'chat_error',
              code: 'filtered',
              message: '조용한 독서 공간에 어울리지 않거나 반복된 메시지는 등록할 수 없습니다.',
            })
          );
        } catch {
          // ignore closed socket
        }
        return;
      }

      this.pruneExpiredGuestbook(now);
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
      await this.ensureHourlyAlarm(now);

      // Keep table lean (latest 100 entries)
      this.ctx.storage.sql.exec(`
        DELETE FROM guestbook
        WHERE id NOT IN (
          SELECT id FROM guestbook ORDER BY created_at DESC LIMIT 100
        )
      `);

      const updated: PeerAttachment = { ...current, lastChatAt: now, lastChatText: text };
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

      // Trigger live GLM AI reply from the single Hanok Hall host ('한옥지기') in main-hall
      if (msg.roomId === 'main-hall' && this.env.AI && now - this.lastAiReplyAt >= 5000) {
        this.lastAiReplyAt = now;
        this.ctx.waitUntil(this.replyAsHallHost(current.nickname, text));
      }
    }
  }

  private async replyAsHallHost(senderName: string, userText: string) {
    if (!this.env.AI) return;
    try {
      const quotaStub = this.env.HANOK_ROOM.getByName('__ai_quota__');
      const qRes = await quotaStub.fetch(
        new Request('https://internal/api/room/__ai_quota__/ai-quota', { method: 'POST' })
      );
      const quota = (await qRes.json()) as { allowed: boolean };
      if (!quota.allowed) return;

      const aiResp = await this.env.AI.run(GLM_MODEL, {
        messages: [
          {
            role: 'system',
            content:
              '당신은 한옥도서관 중앙 마루를 지키는 유일한 AI 안내원 "한옥지기"입니다. 방문자의 말에 다정하고 차분한 한국어 해요체로 1~2문장(75자 이내)으로 짧게 답해 주세요. 마크다운 기호는 쓰지 마세요.',
          },
          { role: 'user', content: `${senderName}: ${userText}` },
        ],
        max_tokens: 512,
        temperature: 0.7,
        chat_template_kwargs: { enable_thinking: false },
      });

      const rawReply =
        aiResp?.choices?.[0]?.message?.content ??
        aiResp?.response ??
        aiResp?.result?.response ??
        '';
      const reply = sanitizeText(rawReply, 110);
      if (!reply) return;

      const replyNow = Date.now();
      const replyId = `ai-${replyNow}`;
      this.ctx.storage.sql.exec(
        'INSERT INTO guestbook (id, author, book_title, message, created_at) VALUES (?, ?, ?, ?, ?)',
        replyId,
        '한옥지기 (AI)',
        null,
        reply,
        replyNow
      );

      this.broadcast({
        type: 'ai_reply',
        npcId: 'npc-hall-host',
        entry: {
          id: replyId,
          author: '한옥지기 (AI)',
          message: reply,
          timestamp: formatKstTime(replyNow),
        },
      });
    } catch {
      // Silently skip on transient AI error
    }
  }

  async webSocketClose(ws: WebSocket) {
    const att = ws.deserializeAttachment() as PeerAttachment | null;
    if (att?.id) {
      const evType = att.mode === 'hallasan' ? 'h_peer_leave' : 'peer_leave';
      this.broadcast(
        {
          type: evType,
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

    if (url.pathname === '/api/hallasan/ws') {
      const roomName = sanitizeText(url.searchParams.get('room'), 24) || 'hallasan-main';
      const stub = env.HANOK_ROOM.getByName(roomName);
      const fwdUrl = new URL(request.url);
      fwdUrl.searchParams.set('mode', 'hallasan');
      return stub.fetch(new Request(fwdUrl.toString(), request));
    }

    if (url.pathname === '/api/hallasan/count') {
      const roomName = sanitizeText(url.searchParams.get('room'), 24) || 'hallasan-main';
      const stub = env.HANOK_ROOM.getByName(roomName);
      return stub.fetch(new Request(`https://internal/api/room/${roomName}/count`));
    }

    if (url.pathname === '/api/ai/hallasan') {
      const corsHeaders = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      };
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: corsHeaders });
      }
      const quotaStub = env.HANOK_ROOM.getByName('__ai_quota__');
      if (request.method === 'GET') {
        const qRes = await quotaStub.fetch(new Request('https://internal/api/room/__ai_quota__/ai-quota'));
        const qData = await qRes.json();
        return Response.json(qData, { headers: corsHeaders });
      }
      if (request.method !== 'POST') {
        return new Response('Method Not Allowed', { status: 405, headers: corsHeaders });
      }
      try {
        const body = (await request.json()) as {
          npcName?: string;
          npcRole?: string;
          elevation?: number;
          location?: string;
          distanceKm?: number;
          totalKm?: number;
          remainingKm?: number;
          progressPct?: number;
          nextStation?: string;
          nextStationKm?: number;
          stamina?: number;
          tempC?: number;
          bioZone?: string;
          weather?: string;
          season?: string;
          userMessage?: string;
          history?: Array<{ role?: string; content?: string }>;
        };
        const userMessage = sanitizeText(body.userMessage, 180);
        if (!userMessage) {
          return Response.json({ error: '메시지를 입력해 주세요.' }, { status: 400, headers: corsHeaders });
        }
        const qRes = await quotaStub.fetch(
          new Request('https://internal/api/room/__ai_quota__/ai-quota', { method: 'POST' })
        );
        const quota = (await qRes.json()) as { allowed: boolean; remaining: number; limit: number };
        if (!quota.allowed || !env.AI) {
          return Response.json(
            {
              reply: `오늘의 무료 AI 대화 한도(${DAILY_FREE_AI_LIMIT}회)를 모두 사용했어요. 내일 자정(UTC)에 초기화되니 백록담까지 즐거운 산행 이어가세요! 🏔️`,
              remaining: 0,
              limit: DAILY_FREE_AI_LIMIT,
              limitReached: true,
              source: 'fallback',
            },
            { headers: corsHeaders }
          );
        }

        const npcName = sanitizeText(body.npcName, 24) || '한라산 동행 등산객';
        const npcRole = sanitizeText(body.npcRole, 60) || '성판악 코스를 함께 오르는 친절한 제주 등산객';
        const elev = Number.isFinite(body.elevation) ? Math.round(body.elevation as number) : 1200;
        const location = sanitizeText(body.location, 40) || '성판악 탐방로';
        const totalKm = Number.isFinite(body.totalKm) ? Number(body.totalKm) : 9.6;
        const distanceKm = Number.isFinite(body.distanceKm) ? Number(body.distanceKm) : 0;
        const remainingKm = Number.isFinite(body.remainingKm)
          ? Math.max(0, Number(body.remainingKm))
          : Math.max(0, +(totalKm - distanceKm).toFixed(2));
        const progressPct = Number.isFinite(body.progressPct) ? Math.round(body.progressPct as number) : Math.round((distanceKm / totalKm) * 100);
        const remainingElev = Math.max(0, 1950 - elev);
        const nextStation = sanitizeText(body.nextStation, 30);
        const nextStationKm = Number.isFinite(body.nextStationKm) ? Math.max(0, Number(body.nextStationKm)) : null;
        const nextInfo = nextStation && nextStationKm !== null
          ? `${nextStation}까지 약 ${nextStationKm.toFixed(2)}km`
          : (remainingKm <= 0.08 ? '백록담 정상 도착 완료' : `백록담 정상까지 약 ${remainingKm.toFixed(2)}km`);
        const stamina = Number.isFinite(body.stamina) ? Math.round(body.stamina as number) : 100;
        const tempC = Number.isFinite(body.tempC) ? Math.round(body.tempC as number) : 12;
        const bioZone = sanitizeText(body.bioZone, 40) || '한라산 탐방로';
        const weather = sanitizeText(body.weather, 20) || '맑음';
        const season = sanitizeText(body.season, 20) || '봄';

        const recentHistory = Array.isArray(body.history)
          ? body.history
              .slice(-4)
              .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
              .map((m) => ({ role: m.role as 'user' | 'assistant', content: sanitizeText(m.content, 160) }))
          : [];

        const aiResp = await env.AI.run(GLM_MODEL, {
          messages: [
            {
              role: 'system',
              content:
                `당신은 제주 한라산 성판악 코스에서 만난 "${npcName}"(${npcRole})입니다.\n` +
                `[실시간 산행 정보]\n` +
                `- 현재 구간: ${location} (해발 ${elev}m · ${bioZone})\n` +
                `- 진행 거리: ${distanceKm.toFixed(2)}km / 전체 ${totalKm.toFixed(1)}km (${progressPct}%)\n` +
                `- 백록담 정상까지 남은 거리: ${remainingKm.toFixed(2)}km (남은 고도 약 ${remainingElev}m)\n` +
                `- 다음 주요 지점: ${nextInfo}\n` +
                `- 플레이어 체력: ${stamina}%, 계절: ${season}, 날씨: ${weather}, 기온: ${tempC}°C\n` +
                `남은 거리·고도·다음 쉼터·날씨를 물어보면 위 실시간 수치를 정확히 인용해 따뜻한 한국어 해요체 2~3문장(120자 이내)으로 답해 주세요. 마크다운 기호는 쓰지 마세요.`,
            },
            ...recentHistory,
            { role: 'user', content: userMessage },
          ],
          max_tokens: 384,
          temperature: 0.68,
          chat_template_kwargs: { enable_thinking: false },
        });

        const rawReply =
          aiResp?.choices?.[0]?.message?.content ??
          aiResp?.response ??
          aiResp?.result?.response ??
          '';
        const reply = sanitizeText(rawReply, 180);

        return Response.json(
          {
            reply: reply || '반가워요! 오늘 한라산 공기가 정말 상쾌하네요. 정상까지 천천히 함께 올라가요!',
            remaining: quota.remaining,
            limit: quota.limit,
            limitReached: quota.remaining <= 0,
            source: 'glm-4.7-flash',
          },
          { headers: corsHeaders }
        );
      } catch {
        return Response.json(
          {
            reply: '잠시 숨을 고르는 중이에요. 조금 뒤에 다시 말을 걸어 주실래요? 🥾',
            remaining: 0,
            limit: DAILY_FREE_AI_LIMIT,
            limitReached: false,
            source: 'fallback',
          },
          { headers: corsHeaders }
        );
      }
    }

    if (url.pathname === '/api/ai/companion') {
      const corsHeaders = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      };
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: corsHeaders });
      }
      const quotaStub = env.HANOK_ROOM.getByName('__ai_quota__');
      if (request.method === 'GET') {
        const qRes = await quotaStub.fetch(new Request('https://internal/api/room/__ai_quota__/ai-quota'));
        const qData = await qRes.json();
        return Response.json(qData, { headers: corsHeaders });
      }
      if (request.method !== 'POST') {
        return new Response('Method Not Allowed', { status: 405, headers: corsHeaders });
      }
      try {
        const body = (await request.json()) as {
          companionId?: string;
          bookTitle?: string;
          pageHeading?: string;
          pageExcerpt?: string;
          userMessage?: string;
        };
        const companionId = typeof body.companionId === 'string' && COMPANION_PERSONAS[body.companionId]
          ? body.companionId
          : 'seoyeon';
        const persona = COMPANION_PERSONAS[companionId];
        const userMessage = sanitizeText(body.userMessage, 180);
        if (!userMessage) {
          return Response.json({ error: '질문을 입력해 주세요.' }, { status: 400, headers: corsHeaders });
        }

        const qRes = await quotaStub.fetch(
          new Request('https://internal/api/room/__ai_quota__/ai-quota', { method: 'POST' })
        );
        const quota = (await qRes.json()) as {
          allowed: boolean;
          remaining: number;
          limit: number;
        };

        if (!quota.allowed || !env.AI) {
          return Response.json(
            {
              reply: `오늘의 무료 AI 대화 한도(${DAILY_FREE_AI_LIMIT}회)를 모두 사용했어요. 내일 자정(UTC)에 다시 열리니 그동안 천천히 책장을 넘겨 보세요 🍵`,
              remaining: 0,
              limit: DAILY_FREE_AI_LIMIT,
              limitReached: true,
              source: 'fallback',
            },
            { headers: corsHeaders }
          );
        }

        const bookTitle = sanitizeText(body.bookTitle, 60);
        const pageHeading = sanitizeText(body.pageHeading, 80);
        const pageExcerpt = sanitizeText(body.pageExcerpt, 500);

        const aiResp = await env.AI.run(GLM_MODEL, {
          messages: [
            {
              role: 'system',
              content: `${persona.prompt}\n현재 독자가 읽고 있는 책: 『${bookTitle}』 (${pageHeading})\n본문 발췌: ${pageExcerpt}\n반드시 한국어로만 자연스럽게 답하고, 마크다운 기호나 긴 목록은 쓰지 마세요.`,
            },
            { role: 'user', content: userMessage },
          ],
          max_tokens: 512,
          temperature: 0.7,
          chat_template_kwargs: { enable_thinking: false },
        });

        const rawReply =
          aiResp?.choices?.[0]?.message?.content ??
          aiResp?.response ??
          aiResp?.result?.response ??
          '';
        const reply = String(rawReply).trim();

        return Response.json(
          {
            reply:
              reply ||
              '좋은 감상이네요. 이 대목을 차분히 곱씹어 보면 더 깊은 여운이 느껴집니다.',
            remaining: quota.remaining,
            limit: quota.limit,
            limitReached: quota.remaining <= 0,
            source: 'glm-4.7-flash',
          },
          { headers: corsHeaders }
        );
      } catch {
        return Response.json(
          {
            reply:
              '잠시 생각을 정리하는 중이에요. 조금 뒤에 다시 말을 걸어 주실래요? 🍵',
            remaining: 0,
            limit: DAILY_FREE_AI_LIMIT,
            limitReached: false,
            source: 'fallback',
          },
          { headers: corsHeaders }
        );
      }
    }

    if (url.pathname === '/api/rooms/counts') {
      const corsHeaders = {
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
      };
      const roomKeys = ['archive', 'main-hall', 'lounge', 'garden'];
      const entries = await Promise.all(
        roomKeys.map(async (key) => {
          try {
            const stub = env.HANOK_ROOM.getByName(key);
            const res = await stub.fetch(new Request(`https://internal/api/room/${key}/count`));
            const data = (await res.json()) as { count?: number };
            return [key, Number(data.count ?? 0)] as const;
          } catch {
            return [key, 0] as const;
          }
        })
      );
      return Response.json({ counts: Object.fromEntries(entries) }, { headers: corsHeaders });
    }

    if (url.pathname.startsWith('/api/room/')) {
      const parts = url.pathname.split('/').filter(Boolean); // ['api', 'room', roomId, action]
      const roomId = parts[2] || 'main-hall';
      const stub = env.HANOK_ROOM.getByName(roomId);
      return stub.fetch(request);
    }

    if (url.pathname === '/api/health') {
      return Response.json({ ok: true, service: '한옥도서관' });
    }

    if (url.pathname === '/api/translate') {
      const corsHeaders = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      };
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: corsHeaders });
      }
      if (request.method !== 'POST') {
        return new Response('Method Not Allowed', { status: 405, headers: corsHeaders });
      }
      try {
        const body = (await request.json()) as { paragraphs?: unknown; tl?: string };
        const rawList = Array.isArray(body.paragraphs) ? body.paragraphs : [];
        const paragraphs = rawList
          .slice(0, 16)
          .map((p) => (typeof p === 'string' ? p.trim().slice(0, 1200) : ''));
        const tl = body.tl === 'en' ? 'en' : 'ko';

        // Translate all paragraphs in a single batched Google Translate call using a safe delimiter
        const DELIM = '\n\n[[P_SEP]]\n\n';
        const nonEmptyIndices: number[] = [];
        const nonEmptyTexts: string[] = [];
        paragraphs.forEach((p, idx) => {
          if (p) {
            nonEmptyIndices.push(idx);
            nonEmptyTexts.push(p);
          }
        });

        const translations = paragraphs.map(() => '');
        if (nonEmptyTexts.length > 0) {
          const translateBatch = async (text: string): Promise<string | null> => {
            const endpoint = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${tl}&dt=t&q=${encodeURIComponent(text)}`;
            for (let attempt = 0; attempt < 2; attempt++) {
              const res = await fetch(endpoint, {
                headers: {
                  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
                },
                cf: { cacheTtl: 86400, cacheEverything: true },
              });
              if (res.ok) {
                const data = (await res.json()) as unknown[];
                const segments = Array.isArray(data?.[0]) ? (data[0] as unknown[][]) : [];
                const joined = segments
                  .map((seg) => (typeof seg?.[0] === 'string' ? seg[0] : ''))
                  .join('')
                  .trim();
                if (joined) return joined;
              }
              if (attempt === 0) {
                await new Promise((r) => setTimeout(r, 250));
              }
            }
            return null;
          };

          const combined = nonEmptyTexts.join(DELIM);
          const combinedTranslated = await translateBatch(combined);
          if (combinedTranslated) {
            const split = combinedTranslated.split(/\s*\[\[P_SEP\]\]\s*/i);
            if (split.length === nonEmptyTexts.length) {
              nonEmptyIndices.forEach((origIdx, i) => {
                translations[origIdx] = split[i].trim();
              });
            } else {
              // Fallback: translate each paragraph sequentially if delimiter was altered
              for (let i = 0; i < nonEmptyTexts.length; i++) {
                const t = await translateBatch(nonEmptyTexts[i]);
                translations[nonEmptyIndices[i]] = t ?? '';
              }
            }
          } else {
            return Response.json(
              { error: '구글 번역 서버 응답이 지연되고 있습니다. 잠시 후 다시 시도해 주세요.' },
              { status: 502, headers: corsHeaders }
            );
          }
        }

        return Response.json(
          { translations },
          {
            headers: {
              ...corsHeaders,
              'Cache-Control': 'public, max-age=3600',
            },
          }
        );
      } catch {
        return Response.json(
          { error: '번역 요청을 처리할 수 없습니다.' },
          { status: 500, headers: corsHeaders }
        );
      }
    }

    if (url.pathname.startsWith('/api/gutenberg/')) {
      const corsHeaders = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
      };
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: corsHeaders });
      }
      const idStr = url.pathname.split('/').pop() ?? '';
      const gid = Number(idStr);
      const ALLOWED_GUTENBERG_IDS = new Set([11, 55, 16, 113, 45, 500, 2591, 1597, 289, 120]);
      if (!ALLOWED_GUTENBERG_IDS.has(gid)) {
        return Response.json({ error: 'Unsupported Gutenberg ID' }, { status: 400, headers: corsHeaders });
      }

      try {
        const pgUrl = `https://www.gutenberg.org/cache/epub/${gid}/pg${gid}.txt`;
        const res = await fetch(pgUrl, {
          headers: { 'User-Agent': 'HanokLibrary/1.0 (+https://lib.chatgpts.kr)' },
          cf: { cacheTtl: 604800, cacheEverything: true },
        });
        if (!res.ok) {
          return Response.json({ error: 'Failed to fetch from Gutenberg' }, { status: 502, headers: corsHeaders });
        }
        const raw = await res.text();
        const parsed = parseGutenbergPlainText(raw, gid);
        return Response.json(parsed, {
          headers: {
            ...corsHeaders,
            'Cache-Control': 'public, max-age=86400',
          },
        });
      } catch {
        return Response.json({ error: 'Gutenberg parse error' }, { status: 500, headers: corsHeaders });
      }
    }

    return env.ASSETS.fetch(request);
  },
};
