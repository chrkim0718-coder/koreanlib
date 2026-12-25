import { Book } from '../types';

interface GutenbergMeta {
  gutenbergId: number;
  title: string;
  koTitle: string;
  author: string;
  era: string;
  sealText: string;
  coverAccent: string;
  summary: string;
}

const GUTENBERG_META: GutenbergMeta[] = [
  {
    gutenbergId: 11,
    title: "Alice's Adventures in Wonderland",
    koTitle: '이상한 나라의 앨리스',
    author: 'Lewis Carroll',
    era: '1865 · Project Gutenberg #11',
    sealText: '仙境',
    coverAccent: '#4A6B8A',
    summary:
      '흰 토끼를 따라 토끼굴로 떨어진 앨리스의 기상천외한 모험! 영문 원문과 문단별 구글 자동번역·영문 낭독을 함께 즐겨 보세요.',
  },
  {
    gutenbergId: 55,
    title: 'The Wonderful Wizard of Oz',
    koTitle: '오즈의 마법사',
    author: 'L. Frank Baum',
    era: '1900 · Project Gutenberg #55',
    sealText: '오즈',
    coverAccent: '#4E7A5B',
    summary:
      '회오리바람을 타고 오즈의 나라에 도착한 도로시와 허수아비·양철 나무꾼·겁쟁이 사자의 노란 벽돌길 여정입니다.',
  },
  {
    gutenbergId: 16,
    title: 'Peter Pan',
    koTitle: '피터 팬',
    author: 'J. M. Barrie',
    era: '1911 · Project Gutenberg #16',
    sealText: '네버',
    coverAccent: '#3D6E6B',
    summary:
      '어른이 되지 않는 소년 피터 팬과 웬디 남매가 팅커벨과 함께 네버랜드로 날아가는 영원한 동심의 고전입니다.',
  },
  {
    gutenbergId: 113,
    title: 'The Secret Garden',
    koTitle: '비밀의 화원',
    author: 'Frances Hodgson Burnett',
    era: '1911 · Project Gutenberg #113',
    sealText: '花園',
    coverAccent: '#6B7E52',
    summary:
      '굳게 닫혀 있던 저택의 비밀 정원을 열쇠로 열어 가꾸며 마음을 치유해 가는 메리와 친구들의 따뜻한 성장 이야기입니다.',
  },
  {
    gutenbergId: 45,
    title: 'Anne of Green Gables',
    koTitle: '빨간 머리 앤',
    author: 'L. M. Montgomery',
    era: '1908 · Project Gutenberg #45',
    sealText: '초록',
    coverAccent: '#A65D47',
    summary:
      '풍부한 상상력과 밝은 에너지를 지닌 소녀 앤 셜리가 초록 지붕 집에서 펼쳐 나가는 사랑스러운 일상과 우정입니다.',
  },
  {
    gutenbergId: 500,
    title: 'The Adventures of Pinocchio',
    koTitle: '피노키오의 모험',
    author: 'Carlo Collodi',
    era: '1883 · Project Gutenberg #500',
    sealText: '木偶',
    coverAccent: '#9A6B3C',
    summary:
      '제페토 할아버지가 만든 말썽꾸러기 나무 인형 피노키오가 수많은 모험을 거쳐 진짜 소년이 되어 가는 이야기입니다.',
  },
  {
    gutenbergId: 2591,
    title: "Grimm's Fairy Tales",
    koTitle: '그림 형제 동화집',
    author: 'Jacob & Wilhelm Grimm',
    era: '1812 · Project Gutenberg #2591',
    sealText: '童話',
    coverAccent: '#6E5573',
    summary:
      '황금 새, 헨젤과 그레텔, 라푼젤 등 전 세계 어린이들에게 사랑받아 온 그림 형제의 대표 영문 동화 선집입니다.',
  },
  {
    gutenbergId: 1597,
    title: "Andersen's Fairy Tales",
    koTitle: '안데르센 동화집',
    author: 'Hans Christian Andersen',
    era: '1835 · Project Gutenberg #1597',
    sealText: '北歐',
    coverAccent: '#4F6580',
    summary:
      '벌거숭이 임금님, 미운 오리 새끼, 엄지공주 등 시적이고 깊은 여운을 남기는 안데르센의 영문 동화 모음입니다.',
  },
  {
    gutenbergId: 289,
    title: 'The Wind in the Willows',
    koTitle: '버드나무에 부는 바람',
    author: 'Kenneth Grahame',
    era: '1908 · Project Gutenberg #289',
    sealText: '柳風',
    coverAccent: '#5A7858',
    summary:
      '강변에 사는 두더지, 물쥐, 오소리, 그리고 허풍쟁이 두꺼비의 유쾌하고 평화로운 사계절 모험을 담은 영국 아동 고전입니다.',
  },
  {
    gutenbergId: 120,
    title: 'Treasure Island',
    koTitle: '보물섬',
    author: 'Robert Louis Stevenson',
    era: '1883 · Project Gutenberg #120',
    sealText: '寶島',
    coverAccent: '#7C4B3B',
    summary:
      '낡은 보물 지도를 손에 넣은 소년 짐 호킨스가 히스파니올라 호를 타고 해적 존 실버와 맞서는 바다 모험의 고전입니다.',
  },
];

export const GUTENBERG_KIDS_BOOKS: Book[] = GUTENBERG_META.map((m) => ({
  id: `gutenberg-${m.gutenbergId}`,
  gutenbergId: m.gutenbergId,
  title: `${m.koTitle} (${m.title})`,
  subtitle: `${m.title} · Project Gutenberg 영문 원문`,
  author: m.author,
  era: m.era,
  category: 'world-classic',
  categoryLabel: '구텐베르크 영문 동화',
  sealText: m.sealText,
  shelfZone: '세계고전서가',
  coverAccent: m.coverAccent,
  summary: m.summary,
  chapters: [{ index: 1, title: 'Loading Project Gutenberg...', startPage: 1 }],
  pages: [
    {
      pageNumber: 1,
      chapterIndex: 1,
      chapterTitle: m.title,
      heading: `${m.title}`,
      paragraphs: [
        `Loading full English text of "${m.title}" from Project Gutenberg (#${m.gutenbergId})...`,
      ],
      featuredQuote: m.summary,
      commentary: `Project Gutenberg #${m.gutenbergId} 공개 영문 원문을 실시간으로 불러오고 있습니다. 상단의 [자동번역]과 [영문 낭독]을 함께 활용해 보세요.`,
      companionComments: {
        seoyeon: '영문 원문을 한지 위에서 읽으니 색다른 운치가 느껴져요. 자동번역 버튼도 켜 보세요!',
        jihoon: '구텐베르크 원문 전체가 연결되어 있어서 영어 원서 읽기 연습에 딱 좋네요!',
        doryeong: '상단의 영문 낭독과 문단별 자동번역을 함께 켜면 귀와 눈으로 편하게 읽을 수 있답니다.',
      },
    },
  ],
}));
