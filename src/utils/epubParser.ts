import { Book, BookChapter, BookPage } from '../types';

interface ZipEntry {
  name: string;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

function findEocdOffset(view: DataView): number {
  const minOffset = Math.max(0, view.byteLength - 65557);
  for (let i = view.byteLength - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      return i;
    }
  }
  return -1;
}

function parseZipEntries(buffer: ArrayBuffer): Map<string, ZipEntry> {
  const view = new DataView(buffer);
  const decoder = new TextDecoder('utf-8');
  const eocdOffset = findEocdOffset(view);
  if (eocdOffset < 0) {
    throw new Error('올바른 EPUB(ZIP) 파일이 아닙니다.');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const entries = new Map<string, ZipEntry>();

  let offset = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (view.getUint32(offset, true) !== 0x02014b50) break;
    const compressionMethod = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const uncompressedSize = view.getUint32(offset + 24, true);
    const fileNameLen = view.getUint16(offset + 28, true);
    const extraLen = view.getUint16(offset + 30, true);
    const commentLen = view.getUint16(offset + 32, true);
    const localHeaderOffset = view.getUint32(offset + 42, true);

    const nameBytes = new Uint8Array(buffer, offset + 46, fileNameLen);
    const name = decoder.decode(nameBytes);
    entries.set(name, {
      name,
      compressionMethod,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    });

    offset += 46 + fileNameLen + extraLen + commentLen;
  }

  return entries;
}

async function readZipEntryBytes(
  buffer: ArrayBuffer,
  entry: ZipEntry
): Promise<Uint8Array> {
  const view = new DataView(buffer);
  const lh = entry.localHeaderOffset;
  if (view.getUint32(lh, true) !== 0x04034b50) {
    throw new Error(`EPUB 내부 항목을 읽을 수 없습니다: ${entry.name}`);
  }
  const fileNameLen = view.getUint16(lh + 26, true);
  const extraLen = view.getUint16(lh + 28, true);
  const dataOffset = lh + 30 + fileNameLen + extraLen;
  const raw = new Uint8Array(buffer, dataOffset, entry.compressedSize);

  if (entry.compressionMethod === 0) {
    return raw;
  }
  if (entry.compressionMethod === 8) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('이 브라우저는 EPUB 압축 해제를 지원하지 않습니다.');
    }
    const stream = new Blob([raw])
      .stream()
      .pipeThrough(new DecompressionStream('deflate-raw'));
    const decompressed = await new Response(stream).arrayBuffer();
    return new Uint8Array(decompressed);
  }
  throw new Error(`지원하지 않는 압축 방식입니다 (${entry.compressionMethod}).`);
}

async function readZipText(
  buffer: ArrayBuffer,
  entries: Map<string, ZipEntry>,
  path: string
): Promise<string | null> {
  const normalized = path.replace(/^\/+/, '');
  const entry =
    entries.get(normalized) ??
    entries.get(decodeURIComponent(normalized));
  if (!entry) return null;
  const bytes = await readZipEntryBytes(buffer, entry);
  return new TextDecoder('utf-8').decode(bytes);
}

function resolveRelativePath(baseFile: string, relativeHref: string): string {
  const cleanHref = relativeHref.split('#')[0].split('?')[0];
  const baseParts = baseFile.split('/');
  baseParts.pop();
  const relParts = cleanHref.split('/');
  const out = [...baseParts];
  for (const part of relParts) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}

function extractParagraphsFromXhtml(xhtml: string): {
  heading: string;
  paragraphs: string[];
} {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xhtml, 'text/html');
  doc.querySelectorAll('script, style, svg, nav').forEach((el) => el.remove());

  const headingEl = doc.querySelector('h1, h2, h3, title');
  const heading = (headingEl?.textContent ?? '').replace(/\s+/g, ' ').trim();

  const blocks: string[] = [];
  const pNodes = doc.querySelectorAll('p, blockquote, li');
  if (pNodes.length > 0) {
    pNodes.forEach((node) => {
      const text = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (text.length >= 2) {
        blocks.push(text);
      }
    });
  }

  if (blocks.length === 0) {
    const rawBody = (doc.body?.textContent ?? '').trim();
    rawBody
      .split(/\n{2,}|\r\n\r\n/)
      .map((s) => s.replace(/\s+/g, ' ').trim())
      .filter((s) => s.length >= 2)
      .forEach((s) => blocks.push(s));
  }

  // Split any unusually long single paragraph so pages remain readable
  const refined: string[] = [];
  for (const b of blocks) {
    if (b.length <= 420) {
      refined.push(b);
    } else {
      const sentences = b.match(/[^.!?。！？]+[.!?。！？]*/g) ?? [b];
      let chunk = '';
      for (const s of sentences) {
        if ((chunk + ' ' + s).trim().length > 360 && chunk) {
          refined.push(chunk.trim());
          chunk = s.trim();
        } else {
          chunk = (chunk + ' ' + s).trim();
        }
      }
      if (chunk) refined.push(chunk.trim());
    }
  }

  return { heading, paragraphs: refined };
}

function pickQuote(paragraphs: string[]): string {
  for (const p of paragraphs) {
    const firstSentence = p.split(/(?<=[.!?。！？])\s+/)[0]?.trim() ?? p;
    if (firstSentence.length >= 12 && firstSentence.length <= 110) {
      return firstSentence;
    }
  }
  const fallback = paragraphs[0] ?? '';
  return fallback.length > 90 ? `${fallback.slice(0, 90)}…` : fallback;
}

export async function parseEpubFile(file: File): Promise<Book> {
  if (!file.name.toLowerCase().endsWith('.epub')) {
    throw new Error('EPUB(.epub) 파일만 넣을 수 있습니다.');
  }
  if (file.size > 30 * 1024 * 1024) {
    throw new Error('30MB 이하의 EPUB 파일만 지원합니다.');
  }

  const buffer = await file.arrayBuffer();
  const entries = parseZipEntries(buffer);

  const containerXml = await readZipText(buffer, entries, 'META-INF/container.xml');
  if (!containerXml) {
    throw new Error('EPUB 메타데이터(container.xml)를 찾을 수 없습니다.');
  }

  const domParser = new DOMParser();
  const containerDoc = domParser.parseFromString(containerXml, 'application/xml');
  const rootfile = containerDoc.querySelector('rootfile');
  const opfPath = rootfile?.getAttribute('full-path');
  if (!opfPath) {
    throw new Error('EPUB 패키지 경로(OPF)를 찾을 수 없습니다.');
  }

  const opfXml = await readZipText(buffer, entries, opfPath);
  if (!opfXml) {
    throw new Error('EPUB 패키지 파일(OPF)을 읽을 수 없습니다.');
  }

  const opfDoc = domParser.parseFromString(opfXml, 'application/xml');
  const rawTitle =
    opfDoc.querySelector('title')?.textContent?.trim() ||
    file.name.replace(/\.epub$/i, '');
  const rawAuthor =
    opfDoc.querySelector('creator')?.textContent?.trim() || '내 브라우저 서재';

  const manifestMap = new Map<string, { href: string; mediaType: string }>();
  opfDoc.querySelectorAll('manifest > item').forEach((item) => {
    const id = item.getAttribute('id');
    const href = item.getAttribute('href');
    const mediaType = item.getAttribute('media-type') ?? '';
    if (id && href) {
      manifestMap.set(id, { href, mediaType });
    }
  });

  const spineIds: string[] = [];
  opfDoc.querySelectorAll('spine > itemref').forEach((ref) => {
    const idref = ref.getAttribute('idref');
    if (idref) spineIds.push(idref);
  });

  const chapters: BookChapter[] = [];
  const pages: BookPage[] = [];
  let pageNumber = 1;
  let chapterIndex = 0;

  for (const idref of spineIds) {
    const item = manifestMap.get(idref);
    if (!item) continue;
    if (item.mediaType && !/html|xml/i.test(item.mediaType)) continue;

    const fullPath = resolveRelativePath(opfPath, item.href);
    const xhtml = await readZipText(buffer, entries, fullPath);
    if (!xhtml) continue;

    const { heading, paragraphs } = extractParagraphsFromXhtml(xhtml);
    if (paragraphs.length === 0) continue;

    chapterIndex += 1;
    const chapterTitle =
      heading && heading !== rawTitle
        ? heading.slice(0, 42)
        : `제 ${String(chapterIndex).padStart(2, '0')} 장`;

    chapters.push({
      index: chapterIndex,
      title: chapterTitle,
      startPage: pageNumber,
    });

    // Paginate paragraphs into comfortable Hanji pages (~560 chars per page)
    let bucket: string[] = [];
    let bucketLen = 0;

    const flushBucket = () => {
      if (bucket.length === 0) return;
      pages.push({
        pageNumber,
        chapterIndex,
        chapterTitle,
        heading: chapterTitle,
        paragraphs: bucket,
        featuredQuote: pickQuote(bucket),
        commentary: `이 브라우저의 개인 서재에 담은 『${rawTitle}』입니다. 파일은 외부 서버로 전송되지 않습니다.`,
        companionComments: {
          seoyeon: '직접 가져오신 책이 한지 위에 펼쳐지니 분위기가 한층 차분해지네요.',
          jihoon: '좋은 문장이 나오면 클릭해서 하이라이트나 메모로 남겨 두어 보세요!',
          doryeong: '이 책은 오직 이 브라우저에만 보관되니 편하게 천천히 읽어 보시지요.',
        },
      });
      pageNumber += 1;
      bucket = [];
      bucketLen = 0;
    };

    for (const para of paragraphs) {
      if (bucket.length > 0 && (bucketLen + para.length > 560 || bucket.length >= 4)) {
        flushBucket();
      }
      bucket.push(para);
      bucketLen += para.length;
    }
    flushBucket();

    // Safety cap to keep browser memory smooth for giant multi-volume EPUBs
    if (pages.length >= 800) break;
  }

  if (pages.length === 0) {
    throw new Error('EPUB에서 읽을 수 있는 본문 텍스트를 찾지 못했습니다. (DRM이 걸린 파일은 지원되지 않습니다)');
  }

  const sealText = rawTitle.replace(/\s+/g, '').slice(0, 2) || '私書';

  return {
    id: `epub-${Date.now()}`,
    title: rawTitle.slice(0, 48),
    subtitle: '이 브라우저에만 보관되는 내 EPUB 도서',
    author: rawAuthor.slice(0, 32),
    era: '내 서재 (EPUB)',
    category: 'korean-classic',
    categoryLabel: '내 EPUB 서재',
    sealText,
    shelfZone: '고서실',
    coverAccent: '#7C6245',
    summary: `직접 불러온 EPUB 도서입니다. 총 ${pages.length}쪽으로 구성되었으며 이 브라우저에만 안전하게 저장됩니다.`,
    chapters,
    pages,
  };
}
