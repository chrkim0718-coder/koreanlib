export type ScreenId = 'reader' | 'lobby' | 'hall' | 'studio';

export type BookCategory = 'korean-classic' | 'hanja-story' | 'world-classic';

export interface BookPage {
  pageNumber: number;
  chapterIndex: number;
  chapterTitle: string;
  heading: string;
  paragraphs: string[];
  featuredQuote: string;
  commentary: string;
  /** Companion comments keyed by companion id (e.g. seoyeon, jihoon, doryeong) */
  companionComments: Record<string, string>;
  /** Optional Hanja vocabulary cards for Hanja Story books */
  hanjaCards?: {
    char: string;
    meaning: string;
    reading: string;
    note: string;
  }[];
}

export interface BookChapter {
  index: number;
  title: string;
  startPage: number;
}

export interface Book {
  id: string;
  title: string;
  subtitle: string;
  author: string;
  era: string;
  category: BookCategory;
  categoryLabel: string;
  sealText: string;
  shelfZone: '고서실' | '한자이야기방' | '세계고전서가';
  coverAccent: string;
  summary: string;
  gutenbergId?: number;
  chapters: BookChapter[];
  pages: BookPage[];
}

export interface CompanionReader {
  id: string;
  name: string;
  role: string;
  portrait: string;
  greeting: string;
  badgeColor: string;
}

export interface AvatarOption {
  id: string;
  name: string;
  styleLabel: string;
  sprite: string;
  description: string;
}

export type AccessoryId =
  | 'none'
  | 'glasses'
  | 'flower'
  | 'scroll'
  | 'lantern'
  | 'fan'
  | 'tea'
  | 'brush'
  | 'gat'
  | 'moon'
  | 'cat'
  | 'butterfly';

export interface UserProfile {
  nickname: string;
  title: string;
  avatarId: string;
  accessory: AccessoryId;
  companionId: string;
  xp: number;
  points: number;
  pagesReadCount: number;
}

export interface PageMemo {
  id: string;
  bookId: string;
  pageNumber: number;
  text: string;
  createdAt: string;
}

export interface PageHighlight {
  id: string;
  bookId: string;
  pageNumber: number;
  quote: string;
  createdAt: string;
}

export interface GuestbookEntry {
  id: string;
  author: string;
  bookTitle?: string;
  message: string;
  timestamp: string;
  isUser?: boolean;
}

export interface LibraryStorage {
  profile: UserProfile;
  currentBookId: string;
  readingProgress: Record<string, number>; // bookId -> pageNumber (1-based)
  bookmarks: Record<string, number[]>; // bookId -> pageNumbers
  memos: PageMemo[];
  highlights: PageHighlight[];
  guestbook: GuestbookEntry[];
  fontSize: 'sm' | 'md' | 'lg';
  bgmEnabled: boolean;
}
