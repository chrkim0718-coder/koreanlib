export type RoomKey = 'main-hall' | 'archive' | 'lounge' | 'garden';

export interface RoomHotspot {
  id: string;
  label: string;
  bookId: string;
  x: number;
  y: number;
}

export interface RoomNpc {
  id: string;
  name: string;
  sprite: string;
  x: number;
  y: number;
  bookId: string;
  lines: string[];
}

export interface HanokRoomConfig {
  id: RoomKey;
  name: string;
  shortName: string;
  subtitle: string;
  backgroundCss: string;
  spawn: { x: number; y: number };
  hotspots: RoomHotspot[];
  npcs: RoomNpc[];
}

export const HANOK_ROOMS: Record<RoomKey, HanokRoomConfig> = {
  'main-hall': {
    id: 'main-hall',
    name: '열람실 중앙',
    shortName: '열람실',
    subtitle: '햇살이 스며드는 한옥도서관의 중앙 마루',
    backgroundCss: "url('/assets/images/bg_hall.webp')",
    spawn: { x: 50, y: 74 },
    hotspots: [
      { id: 'hall-classic', label: '고서실 서가 · 춘향전', bookId: 'chunhyang', x: 58, y: 35 },
      { id: 'hall-hanja', label: '한자이야기방 · 한자야 놀자', bookId: 'hanja-story', x: 80, y: 37 },
      { id: 'hall-world', label: '세계고전서가 · 이솝 우화', bookId: 'aesop', x: 37, y: 39 },
    ],
    npcs: [
      {
        id: 'npc-hall-host',
        name: '한옥지기',
        sprite: '/assets/images/avatar_hanbok_sage.webp',
        x: 66,
        y: 66,
        bookId: 'hanja-story',
        lines: ['안녕하세요! 한옥도서관 AI 지기입니다 🍵 대화창에 말을 걸어 주시면 답해 드려요.'],
      },
    ],
  },
  archive: {
    id: 'archive',
    name: '고서실',
    shortName: '고서실',
    subtitle: '조선의 고전문학과 귀중한 필사본이 모인 고요한 서고',
    backgroundCss: "url('/assets/images/bg_reader.webp')",
    spawn: { x: 48, y: 75 },
    hotspots: [
      { id: 'arch-chunhyang', label: '고서 서가 · 춘향전', bookId: 'chunhyang', x: 24, y: 40 },
      { id: 'arch-guunmong', label: '몽자 서가 · 구운몽', bookId: 'guunmong', x: 44, y: 36 },
      { id: 'arch-heungbu', label: '판소리 서가 · 흥부전', bookId: 'heungbu', x: 64, y: 36 },
      { id: 'arch-hong', label: '한글소설 서가 · 홍길동전', bookId: 'honggildong', x: 82, y: 40 },
    ],
    npcs: [],
  },
  lounge: {
    id: 'lounge',
    name: '휴게실 · 다실',
    shortName: '휴게실',
    subtitle: '따뜻한 차 한 잔과 함께 한자 이야기를 나누는 쉼터',
    backgroundCss: "url('/assets/images/bg_lobby.webp')",
    spawn: { x: 50, y: 76 },
    hotspots: [
      { id: 'lounge-yoon', label: '시집 서가 · 윤동주 시선', bookId: 'yoon-dongju', x: 30, y: 42 },
      { id: 'lounge-hanja', label: '찻상 책바구니 · 한자야 놀자', bookId: 'hanja-story', x: 52, y: 44 },
      { id: 'lounge-lucky', label: '근대단편 · 운수 좋은 날', bookId: 'lucky-day', x: 74, y: 42 },
    ],
    npcs: [],
  },
  garden: {
    id: 'garden',
    name: '정원 · 후원',
    shortName: '정원',
    subtitle: '소나무와 돌담 너머 바람 소리가 들리는 한옥 정원',
    backgroundCss: "url('/assets/images/bg_garden.webp'), url('/assets/images/bg_hall.webp')",
    spawn: { x: 50, y: 74 },
    hotspots: [
      { id: 'garden-buckwheat', label: '달밤 정자 · 메밀꽃 필 무렵', bookId: 'buckwheat', x: 34, y: 40 },
      { id: 'garden-aesop', label: '소나무 서가 · 이솝 우화', bookId: 'aesop', x: 56, y: 38 },
      { id: 'garden-geumo', label: '매화 벤치 · 금오신화', bookId: 'geumo', x: 76, y: 42 },
    ],
    npcs: [],
  },
};

export const ROOM_ORDER: RoomKey[] = ['archive', 'main-hall', 'lounge', 'garden'];
