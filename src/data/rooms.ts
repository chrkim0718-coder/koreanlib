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
        id: 'npc-hall-1',
        name: '한옥탐험가',
        sprite: '/assets/images/avatar_scholar_green.webp',
        x: 42,
        y: 65,
        bookId: 'chunhyang',
        lines: ['『춘향전』 광한루 장면이 참 곱네요.', '좌측 지도에서 다른 방도 구경해 보세요!'],
      },
      {
        id: 'npc-hall-2',
        name: '고전마스터',
        sprite: '/assets/images/avatar_hanbok_purple.webp',
        x: 54,
        y: 56,
        bookId: 'honggildong',
        lines: ['이 책 정말 재미있어요!', '『홍길동전』 율도국 대목 읽고 있어요.'],
      },
      {
        id: 'npc-hall-3',
        name: '한옥지기',
        sprite: '/assets/images/avatar_hanbok_sage.webp',
        x: 65,
        y: 67,
        bookId: 'hanja-story',
        lines: ['『한자야 놀자』 쉴 휴(休) 이야기 추천해요!', '천천히 머물다 가세요 🍵'],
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
      { id: 'arch-chunhyang', label: '고서 서가 · 춘향전', bookId: 'chunhyang', x: 28, y: 40 },
      { id: 'arch-simcheong', label: '판소리 서가 · 심청전', bookId: 'simcheong', x: 52, y: 36 },
      { id: 'arch-hong', label: '한글소설 서가 · 홍길동전', bookId: 'honggildong', x: 76, y: 40 },
    ],
    npcs: [
      {
        id: 'npc-arch-1',
        name: '책읽는도령',
        sprite: '/assets/images/avatar_scholar_blue.webp',
        x: 36,
        y: 62,
        bookId: 'simcheong',
        lines: ['고서실은 등불 아래 옛 책 냄새가 참 좋습니다.', '『심청전』 마지막 장은 언제 읽어도 뭉클해요.'],
      },
      {
        id: 'npc-arch-2',
        name: '고전해설가',
        sprite: '/assets/images/avatar_scholar_green.webp',
        x: 66,
        y: 58,
        bookId: 'honggildong',
        lines: ['허균의 『홍길동전』은 최초의 한글 소설이지요.', '조용히 한 장씩 넘겨 보시지요.'],
      },
    ],
  },
  lounge: {
    id: 'lounge',
    name: '휴게실 · 다실',
    shortName: '휴게실',
    subtitle: '따뜻한 차 한 잔과 함께 한자 이야기를 나누는 쉼터',
    backgroundCss: "url('/assets/images/bg_lobby.webp')",
    spawn: { x: 50, y: 76 },
    hotspots: [
      { id: 'lounge-hanja', label: '찻상 책바구니 · 한자야 놀자', bookId: 'hanja-story', x: 52, y: 44 },
      { id: 'lounge-simcheong', label: '따뜻한 추천작 · 심청전', bookId: 'simcheong', x: 30, y: 42 },
    ],
    npcs: [
      {
        id: 'npc-lounge-1',
        name: '서책애호가',
        sprite: '/assets/images/avatar_hanbok_pink.webp',
        x: 38,
        y: 64,
        bookId: 'hanja-story',
        lines: ['대추차 한 잔 마시며 한자 이야기 읽고 있어요 🍵', '쉴 휴(休) 글자가 딱 여기 분위기네요!'],
      },
      {
        id: 'npc-lounge-2',
        name: '다실지기',
        sprite: '/assets/images/avatar_hanbok_sage.webp',
        x: 68,
        y: 62,
        bookId: 'simcheong',
        lines: ['독서하다 눈이 피곤할 땐 휴게실에서 쉬어 가세요.', '방명록에 오늘 마신 차도 남겨 보세요!'],
      },
    ],
  },
  garden: {
    id: 'garden',
    name: '정원 · 후원',
    shortName: '정원',
    subtitle: '소나무와 돌담 너머 바람 소리가 들리는 한옥 정원',
    backgroundCss: "url('/assets/images/bg_garden.webp'), url('/assets/images/bg_hall.webp')",
    spawn: { x: 50, y: 74 },
    hotspots: [
      { id: 'garden-aesop', label: '정자 마루 · 이솝 우화 선집', bookId: 'aesop', x: 42, y: 40 },
      { id: 'garden-chunhyang', label: '매화 벤치 · 춘향전', bookId: 'chunhyang', x: 70, y: 42 },
    ],
    npcs: [
      {
        id: 'npc-garden-1',
        name: '정원산책객',
        sprite: '/assets/images/avatar_modern_beige.webp',
        x: 34,
        y: 63,
        bookId: 'aesop',
        lines: ['정원 바람 맞으며 이솝 우화 읽으니 상쾌해요!', '사자와 생쥐 이야기 기억나시나요?'],
      },
      {
        id: 'npc-garden-2',
        name: '매화선비',
        sprite: '/assets/images/avatar_hanbok_purple.webp',
        x: 64,
        y: 60,
        bookId: 'chunhyang',
        lines: ['봄바람이 불면 광한루 생각이 나곤 합니다.', '정원에서도 다른 방문자와 대화할 수 있어요!'],
      },
    ],
  },
};

export const ROOM_ORDER: RoomKey[] = ['archive', 'main-hall', 'lounge', 'garden'];
