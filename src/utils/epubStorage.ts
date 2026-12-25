import { Book } from '../types';

const DB_NAME = 'hanok_library_local_epubs';
const DB_VERSION = 1;
const STORE_NAME = 'books';

function openEpubDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('이 브라우저는 로컬 저장소(IndexedDB)를 지원하지 않습니다.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('로컬 서재를 열 수 없습니다.'));
  });
}

export async function loadCustomEpubBooks(): Promise<Book[]> {
  try {
    const db = await openEpubDb();
    return await new Promise<Book[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? (req.result as Book[]) : [];
        // Show most recently imported first
        list.sort((a, b) => b.id.localeCompare(a.id));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveCustomEpubBook(book: Book): Promise<void> {
  const db = await openEpubDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(book);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('EPUB 저장에 실패했습니다.'));
  });
}

export async function deleteCustomEpubBook(bookId: string): Promise<void> {
  const db = await openEpubDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(bookId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('EPUB 삭제에 실패했습니다.'));
  });
}
