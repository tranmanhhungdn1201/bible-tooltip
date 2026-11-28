import { BIBLE_BOOKS, findBookByAlias, type BibleBook } from './books';

export interface ParsedReference {
  rawText: string;
  book: BibleBook;
  chapter: number;
  verseStart: number;
  verseEnd?: number;
}

export interface ReferenceMatch {
  start: number;
  end: number;
  reference: ParsedReference;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Builds the comprehensive regex pattern for all book aliases
 */
function buildBibleRegex(): RegExp {
  const allAliases: string[] = [];

  for (const book of BIBLE_BOOKS) {
    allAliases.push(book.name);
    allAliases.push(book.shortName);
    allAliases.push(book.osis);
    for (const alias of book.aliases) {
      allAliases.push(alias);
    }
  }

  // Remove duplicates and sort longest first to match compounds before sub-words
  const uniqueAliases = Array.from(new Set(allAliases)).sort((a, b) => b.length - a.length);
  const aliasPattern = uniqueAliases.map(escapeRegex).join('|');

  // Regex breakdown:
  // (?<=^|[^\p{L}\p{N}]) - lookbehind: preceded by start of string or non-letter/digit
  // (${aliasPattern})   - Group 1: matched book alias
  // \.?\s*              - optional abbreviation dot and optional spaces
  // (\d{1,3})           - Group 2: chapter number (1-3 digits)
  // (?:
  //   \s*[:.,]\s*       - chapter:verse separator (: or . or ,)
  //   (\d{1,3})([a-d])? - Group 3: starting verse, Group 4: optional part suffix (a-d)
  //   (?:\s*[-–—]\s*(?:(\d{1,3})[a-d]?|([a-d])))? - Group 5: ending verse, Group 6: letter-only end suffix (e.g. 38a-b)
  // )?                  - chapter-only references (like Thi Thiên 23) are optional on verses
  // (?=$|[^\p{L}\p{N}]) - lookahead: followed by end of string or non-letter/digit
  return new RegExp(
    `(?<=^|[^\\p{L}\\p{N}])(${aliasPattern})\\.?\\s*(\\d{1,3})(?:\\s*[:.,]\\s*(\\d{1,3})([a-d])?(?:\\s*[-–—]\\s*(?:(\\d{1,3})[a-d]?|([a-d])))?)?(?=$|[^\\p{L}\\p{N}])`,
    'giu'
  );
}

export const BIBLE_REFERENCE_REGEX = buildBibleRegex();

const CONTINUATION_SEP_REGEX = /^\s*([,;])\s*/;
const CONT_CH_VERSE_COLON_REGEX =
  /^(\d{1,3})\s*[:.]\s*(\d{1,3})([a-d])?(?:\s*[-–—]\s*(?:(\d{1,3})[a-d]?|([a-d])))?(?=$|[^\p{L}\p{N}])/iu;
const CONT_CH_VERSE_ANY_REGEX =
  /^(\d{1,3})\s*[:.,]\s*(\d{1,3})([a-d])?(?:\s*[-–—]\s*(?:(\d{1,3})[a-d]?|([a-d])))?(?=$|[^\p{L}\p{N}])/iu;
const CONT_VERSE_ONLY_REGEX =
  /^(\d{1,3})([a-d])?(?:\s*[-–—]\s*(?:(\d{1,3})[a-d]?|([a-d])))?(?=$|[^\p{L}\p{N}])/iu;
const CONT_CHAPTER_ONLY_REGEX = /^(\d{1,3})(?=$|[^\p{L}\p{N}])/u;

function parseMatchedVerseRange(
  verseStartStr: string,
  verseStartSuffix: string | undefined,
  verseEndStr: string | undefined,
  verseEndSuffixOnly: string | undefined
): { verseStart: number; verseEnd?: number } | null {
  const verseStart = parseInt(verseStartStr, 10);
  if (verseStart <= 0) return null;

  if (verseEndSuffixOnly && !verseStartSuffix) {
    return null;
  }

  const verseEnd = verseEndStr ? parseInt(verseEndStr, 10) : undefined;
  if (verseEnd !== undefined && verseEnd < verseStart) {
    return null;
  }

  return { verseStart, verseEnd };
}

function validateBookMatch(match: RegExpExecArray): ParsedReference | null {
  const book = findBookByAlias(match[1]);
  if (!book) return null;

  const chapter = parseInt(match[2], 10);
  if (chapter <= 0 || chapter > book.maxChapters) return null;

  if (match[3]) {
    const range = parseMatchedVerseRange(match[3], match[4], match[5], match[6]);
    if (!range) return null;
    return {
      rawText: match[0],
      book,
      chapter,
      verseStart: range.verseStart,
      verseEnd: range.verseEnd,
    };
  }

  return {
    rawText: match[0],
    book,
    chapter,
    verseStart: 1,
    verseEnd: undefined,
  };
}

/**
 * Finds all Vietnamese Bible references in a text string, including compound continuations
 * such as "Giăng 1:38a", "Giăng 7:1, 19; 18:4", or "Giăng 1:38a,Giăng 7:1, 19; 18:4".
 */
export function findReferences(text: string): ReferenceMatch[] {
  const results: ReferenceMatch[] = [];
  const regex = new RegExp(BIBLE_REFERENCE_REGEX.source, 'giu');
  const stickyBookRegex = new RegExp(BIBLE_REFERENCE_REGEX.source, 'iyu');

  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const parsed = validateBookMatch(match);
    if (!parsed) continue;

    const start = match.index;
    let cursor = start + match[0].length;
    results.push({ start, end: cursor, reference: parsed });

    const currentBook = parsed.book;
    let currentChapter = parsed.chapter;
    let hasVerse = Boolean(match[3]);

    while (cursor < text.length) {
      const sepMatch = CONTINUATION_SEP_REGEX.exec(text.slice(cursor));
      if (!sepMatch) break;

      const sep = sepMatch[1];
      const afterSepIndex = cursor + sepMatch[0].length;

      // If a new book-prefixed reference starts right after the separator (e.g. ", 1 Giăng 2:1" or ",Giăng 7:1"),
      // stop the continuation so the main loop handles the new book reference.
      stickyBookRegex.lastIndex = afterSepIndex;
      const nextBookMatch = stickyBookRegex.exec(text);
      if (nextBookMatch && validateBookMatch(nextBookMatch)) {
        break;
      }

      const rest = text.slice(afterSepIndex);

      // 1. Try chapter:verse continuation (after ';', allow [:.,]; after ',', allow [:.])
      const chVerseRegex = sep === ';' ? CONT_CH_VERSE_ANY_REGEX : CONT_CH_VERSE_COLON_REGEX;
      const chVerseMatch = chVerseRegex.exec(rest);
      if (chVerseMatch) {
        const nextChapter = parseInt(chVerseMatch[1], 10);
        if (nextChapter <= 0 || nextChapter > currentBook.maxChapters) break;

        const range = parseMatchedVerseRange(
          chVerseMatch[2],
          chVerseMatch[3],
          chVerseMatch[4],
          chVerseMatch[5]
        );
        if (!range) break;

        currentChapter = nextChapter;
        hasVerse = true;
        const end = afterSepIndex + chVerseMatch[0].length;
        results.push({
          start: afterSepIndex,
          end,
          reference: {
            rawText: chVerseMatch[0],
            book: currentBook,
            chapter: currentChapter,
            verseStart: range.verseStart,
            verseEnd: range.verseEnd,
          },
        });
        cursor = end;
        continue;
      }

      // 2. Try verse-only continuation in the same chapter (after ',')
      if (hasVerse && sep === ',') {
        const verseMatch = CONT_VERSE_ONLY_REGEX.exec(rest);
        if (verseMatch) {
          const range = parseMatchedVerseRange(
            verseMatch[1],
            verseMatch[2],
            verseMatch[3],
            verseMatch[4]
          );
          if (!range) break;

          const end = afterSepIndex + verseMatch[0].length;
          results.push({
            start: afterSepIndex,
            end,
            reference: {
              rawText: verseMatch[0],
              book: currentBook,
              chapter: currentChapter,
              verseStart: range.verseStart,
              verseEnd: range.verseEnd,
            },
          });
          cursor = end;
          continue;
        }
      }

      // 3. Try chapter-only continuation (after ';' when previous reference was chapter-only)
      if (!hasVerse && sep === ';') {
        const chMatch = CONT_CHAPTER_ONLY_REGEX.exec(rest);
        if (chMatch) {
          const nextChapter = parseInt(chMatch[1], 10);
          if (nextChapter <= 0 || nextChapter > currentBook.maxChapters) break;

          currentChapter = nextChapter;
          const end = afterSepIndex + chMatch[0].length;
          results.push({
            start: afterSepIndex,
            end,
            reference: {
              rawText: chMatch[0],
              book: currentBook,
              chapter: currentChapter,
              verseStart: 1,
              verseEnd: undefined,
            },
          });
          cursor = end;
          continue;
        }
      }

      break;
    }

    regex.lastIndex = cursor;
  }

  return results;
}

/**
 * Parses all reference strings (including compound continuations) into structured ParsedReference items
 */
export function parseReferences(text: string): ParsedReference[] {
  return findReferences(text).map((m) => m.reference);
}

/**
 * Parses a single reference string into a structured ParsedReference, or null if invalid
 */
export function parseReference(text: string): ParsedReference | null {
  const matches = findReferences(text);
  return matches.length > 0 ? matches[0].reference : null;
}

export interface TaggingOptions {
  className?: string;
  excludeSelectors?: string[];
}

const DEFAULT_EXCLUDE_SELECTORS = [
  'a',
  'button',
  'input',
  'textarea',
  'select',
  'script',
  'style',
  'code',
  'pre',
  'noscript',
  'template',
  'head',
  '.vb-ref',
  '[data-no-bible-ref]',
  '.no-bible-ref',
];

/**
 * Scans an HTMLElement or DocumentFragment, finds all Vietnamese Bible citations,
 * and wraps them in interactive reference elements.
 */
export function tagContainer(
  container: HTMLElement,
  options: TaggingOptions = {}
): HTMLElement[] {
  const className = options.className || 'vb-ref';
  const excludeQuery = (options.excludeSelectors || DEFAULT_EXCLUDE_SELECTORS).join(', ');

  const textNodes: Text[] = [];
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
    acceptNode(node: Node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (parent.closest(excludeQuery)) {
        return NodeFilter.FILTER_REJECT;
      }
      if (!node.nodeValue || node.nodeValue.trim().length === 0) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  let currentNode: Node | null;
  while ((currentNode = walker.nextNode())) {
    textNodes.push(currentNode as Text);
  }

  const taggedElements: HTMLElement[] = [];

  for (const textNode of textNodes) {
    const text = textNode.nodeValue;
    if (!text) continue;

    const matches = findReferences(text);
    if (matches.length === 0) continue;

    let lastIndex = 0;
    const fragment = document.createDocumentFragment();

    for (const { start, end, reference } of matches) {
      const { book, chapter, verseStart, verseEnd, rawText } = reference;

      // Append text preceding the match
      if (start > lastIndex) {
        fragment.appendChild(document.createTextNode(text.substring(lastIndex, start)));
      }

      // Create interactive reference span
      const refSpan = document.createElement('span');
      refSpan.className = className;
      refSpan.setAttribute('role', 'button');
      refSpan.setAttribute('tabindex', '0');
      refSpan.setAttribute('aria-haspopup', 'dialog');
      refSpan.dataset.vbBookNumber = String(book.number);
      refSpan.dataset.vbBookName = book.name;
      refSpan.dataset.vbOsis = book.osis;
      refSpan.dataset.vbYvCode = book.youVersionCode;
      refSpan.dataset.vbChapter = String(chapter);
      refSpan.dataset.vbVerseStart = String(verseStart);
      if (verseEnd !== undefined) {
        refSpan.dataset.vbVerseEnd = String(verseEnd);
      }
      refSpan.dataset.vbRawText = rawText;
      refSpan.textContent = rawText;

      fragment.appendChild(refSpan);
      taggedElements.push(refSpan);

      lastIndex = end;
    }

    if (lastIndex < text.length) {
      fragment.appendChild(document.createTextNode(text.substring(lastIndex)));
    }
    textNode.parentNode?.replaceChild(fragment, textNode);
  }

  return taggedElements;
}
