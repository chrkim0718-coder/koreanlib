import { AccessoryId, AvatarOption, CompanionReader, GuestbookEntry } from '../types';

export const COMPANION_READERS: CompanionReader[] = [
  {
    id: 'seoyeon',
    name: '서연',
    role: '고전문학 애독가',
    portrait: '/assets/images/companion_seoyeon.webp',
    greeting: '따뜻한 차 한 잔과 함께 천천히 읽어 보아요.',
    badgeColor: '#A85C4F',
  },
  {
    id: 'jihoon',
    name: '지훈',
    role: '한옥도서관 단골',
    portrait: '/assets/images/companion_jihoon.webp',
    greeting: '오늘도 좋은 문장을 하나 발견하면 좋겠어요!',
    badgeColor: '#5E714C',
  },
  {
    id: 'doryeong',
    name: '책읽는도령',
    role: '한자·고서 해설가',
    portrait: '/assets/images/companion_doryeong.webp',
    greeting: '옛 글자 속에는 오늘을 비추는 지혜가 담겨 있답니다.',
    badgeColor: '#3E5A6C',
  },
];

export const AVATAR_OPTIONS: AvatarOption[] = [
  {
    id: 'avatar_modern_beige',
    name: '모던 베이지 셔츠',
    styleLabel: '현대 캐주얼',
    sprite: '/assets/images/avatar_modern_beige.webp',
    description: '한옥의 고즈넉함과 어울리는 따뜻한 베이지 린넨 셔츠 차림',
  },
  {
    id: 'avatar_scholar_green',
    name: '청록 도포 선비',
    styleLabel: '전통 선비',
    sprite: '/assets/images/avatar_scholar_green.webp',
    description: '단정한 청록빛 두루마기와 갓을 쓴 조선의 책읽는 도령',
  },
  {
    id: 'avatar_hanbok_pink',
    name: '연분홍 봄빛 한복',
    styleLabel: '전통 한복',
    sprite: '/assets/images/avatar_hanbok_pink.webp',
    description: '꽃비녀와 화사한 분홍 치마저고리가 돋보이는 고전 애독가',
  },
  {
    id: 'avatar_hanbok_purple',
    name: '연보라 달빛 한복',
    styleLabel: '전통 한복',
    sprite: '/assets/images/avatar_hanbok_purple.webp',
    description: '은은한 달빛을 닮은 연보라 한복과 단아한 미소',
  },
  {
    id: 'avatar_scholar_blue',
    name: '남색 먹빛 도포',
    styleLabel: '전통 선비',
    sprite: '/assets/images/avatar_scholar_blue.webp',
    description: '깊은 밤하늘 같은 남색 도포를 입은 고서실 탐험가',
  },
  {
    id: 'avatar_hanbok_sage',
    name: '쑥빛 저고리 독자',
    styleLabel: '전통 한복',
    sprite: '/assets/images/avatar_hanbok_sage.webp',
    description: '한옥 정원의 솔잎을 닮은 차분한 쑥빛 한복 차림',
  },
];

export const ACCESSORY_OPTIONS: {
  id: AccessoryId;
  label: string;
  badge: string;
  description: string;
}[] = [
  { id: 'none', label: '기본 차림', badge: '✨', description: '소품 없이 단정한 기본 모습' },
  { id: 'glasses', label: '둥근 독서 안경', badge: '👓', description: '지적인 금테 둥근 안경' },
  { id: 'lantern', label: '청사초롱 등불', badge: '🏮', description: '은은한 금빛을 비추는 전통 등불' },
  { id: 'flower', label: '매화 꽃장식', badge: '🌸', description: '흩날리는 분홍 매화 꽃잎' },
  { id: 'scroll', label: '고서 두루마리', badge: '📜', description: '붉은 낙관이 찍힌 한지 두루마리' },
  { id: 'fan', label: '수묵 합죽선', badge: '🪭', description: '한옥 바람을 부르는 전통 부채' },
  { id: 'tea', label: '청자 다완 찻잔', badge: '🍵', description: '따뜻한 김이 오르는 한옥 찻잔' },
  { id: 'brush', label: '문방사우 붓', badge: '🖌️', description: '먹향이 스며든 선비의 붓' },
  { id: 'gat', label: '대나무 책갈피', badge: '🎋', description: '푸른 대나무 잎과 책갈피' },
  { id: 'moon', label: '보름달 후광', badge: '🌙', description: '등 뒤로 은은히 빛나는 한옥 달빛' },
  { id: 'cat', label: '도서관 치즈냥', badge: '🐱', description: '발치에서 함께 산책하는 고양이' },
  { id: 'butterfly', label: '호접몽 나비', badge: '🦋', description: '주위를 맴도는 푸른 나비' },
];

export const DAILY_CALENDAR_QUOTES = [
  {
    quote: '사람은 마음의 눈으로 서로를 알아보는 것이라.',
    source: '『춘향전』 중에서',
    hanja: '以心傳心 (이심전심)',
  },
  {
    quote: '옛것을 익히고 그것을 미루어 새것을 알면 능히 스승이 될 수 있다.',
    source: '『한자야 놀자』 온고지신',
    hanja: '溫故知新 (온고지신)',
  },
  {
    quote: '대장부가 세상에 태어나 어찌 뜻한 바를 펼치지 못하리오.',
    source: '『홍길동전』 중에서',
    hanja: '靑雲之志 (청운지지)',
  },
  {
    quote: '작은 정성이 모여 바다를 움직이고 연꽃을 피운다.',
    source: '『심청전』 중에서',
    hanja: '至誠感天 (지성감천)',
  },
  {
    quote: '작은 친절이라도 결코 헛되지 않는다.',
    source: '『이솝 우화』 사자와 생쥐',
    hanja: '積善之家 (적선지가)',
  },
];

export const INITIAL_GUESTBOOK: GuestbookEntry[] = [
  {
    id: 'gb-1',
    author: '한옥탐험가',
    bookTitle: '춘향전',
    message: '창호지 너머 햇살 받으며 『춘향전』 읽으니 마음이 차분해져요.',
    timestamp: '오늘 오전 10:12',
  },
  {
    id: 'gb-2',
    author: '고전마스터',
    bookTitle: '홍길동전',
    message: '홍길동이 율도국을 세우는 대목은 언제 읽어도 통쾌하네요!',
    timestamp: '오늘 오전 11:30',
  },
  {
    id: 'gb-3',
    author: '한옥지기',
    bookTitle: '한자야 놀자 이야기책',
    message: '쉴 휴(休)가 사람이 나무에 기댄 모습이라니, 한자가 그림 같아요.',
    timestamp: '오늘 오후 1:05',
  },
  {
    id: 'gb-4',
    author: '책읽는도령',
    bookTitle: '심청전',
    message: '모두 좋은 하루 보내세요! 오늘도 한 쪽씩 천천히 읽어 보아요 📖',
    timestamp: '오늘 오후 2:20',
  },
];
