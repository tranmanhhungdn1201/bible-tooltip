const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseReference,
  parseReferences,
  findReferences,
  findBookByAlias,
  BIBLE_BOOKS,
} = require('../dist/index.cjs');

test('BIBLE_BOOKS list contains exactly 66 books', () => {
  assert.equal(BIBLE_BOOKS.length, 66);
  assert.equal(BIBLE_BOOKS[0].name, 'Sáng Thế Ký');
  assert.equal(BIBLE_BOOKS[39].name, 'Ma-thi-ơ');
  assert.equal(BIBLE_BOOKS[65].name, 'Khải Huyền');
});

test('findBookByAlias finds books by various aliases and cases', () => {
  // Standard Vietnamese
  const matt = findBookByAlias('Ma-thi-ơ');
  assert.ok(matt);
  assert.equal(matt.number, 40);
  assert.equal(matt.osis, 'Matt');

  // Abbreviations
  assert.equal(findBookByAlias('Mt')?.number, 40);
  assert.equal(findBookByAlias('mat')?.number, 40);
  assert.equal(findBookByAlias('mathiơ')?.number, 40);
  assert.equal(findBookByAlias('Stk')?.number, 1);
  assert.equal(findBookByAlias('Tv')?.number, 19);
  assert.equal(findBookByAlias('1Cr')?.number, 46);
  assert.equal(findBookByAlias('Kh')?.number, 66);

  // Catholic variants
  assert.equal(findBookByAlias('Thánh Vịnh')?.number, 19);
  assert.equal(findBookByAlias('Khởi Nguyên')?.number, 1);
  assert.equal(findBookByAlias('Gioan')?.number, 43);
  assert.equal(findBookByAlias('1 Phi-ơ-rơ')?.number, 60);
  assert.equal(findBookByAlias('2 Phi-ơ-rơ')?.number, 61);
});

test('parseReference accurately parses single verse references', () => {
  const ref = parseReference('Ma-thi-ơ 1:1');
  assert.ok(ref);
  assert.equal(ref.book.name, 'Ma-thi-ơ');
  assert.equal(ref.chapter, 1);
  assert.equal(ref.verseStart, 1);
  assert.equal(ref.verseEnd, undefined);
});

test('parseReference accurately parses verse ranges', () => {
  const ref = parseReference('Giăng 3:16-17');
  assert.ok(ref);
  assert.equal(ref.book.name, 'Giăng');
  assert.equal(ref.chapter, 3);
  assert.equal(ref.verseStart, 16);
  assert.equal(ref.verseEnd, 17);
});

test('parseReference parses compound numbered books', () => {
  const ref1 = parseReference('1 Cô-rinh-tô 13:4-8');
  assert.ok(ref1);
  assert.equal(ref1.book.name, '1 Cô-rinh-tô');
  assert.equal(ref1.chapter, 13);
  assert.equal(ref1.verseStart, 4);
  assert.equal(ref1.verseEnd, 8);

  const ref2 = parseReference('1 Giăng 1:9');
  assert.ok(ref2);
  assert.equal(ref2.book.name, '1 Giăng');
  assert.equal(ref2.chapter, 1);
  assert.equal(ref2.verseStart, 9);
});

test('parseReference correctly distinguishes 1 Giăng from Giăng', () => {
  const refJn = parseReference('Giăng 3:16');
  assert.equal(refJn?.book.number, 43);

  const ref1Jn = parseReference('1 Giăng 2:1');
  assert.equal(ref1Jn?.book.number, 62);
});

test('parseReference parses chapter-only references', () => {
  const ref = parseReference('Thi Thiên 23');
  assert.ok(ref);
  assert.equal(ref.book.name, 'Thi Thiên');
  assert.equal(ref.chapter, 23);
  assert.equal(ref.verseStart, 1);
  assert.equal(ref.verseEnd, undefined);
});

test('parseReference handles comma separator (Catholic convention)', () => {
  const ref = parseReference('Ga 3, 16');
  assert.ok(ref);
  assert.equal(ref.book.number, 43);
  assert.equal(ref.chapter, 3);
  assert.equal(ref.verseStart, 16);
});

test('parseReference rejects invalid chapter counts or non-biblical texts', () => {
  // Matthew only has 28 chapters
  assert.equal(parseReference('Ma-thi-ơ 99:1'), null);
  // Non-existent book
  assert.equal(parseReference('Sách Nào Đó 1:1'), null);
  // Verse end before verse start
  assert.equal(parseReference('Ma-thi-ơ 1:10-5'), null);
});

test('parseReference parses verse sub-part suffixes (a, b, c, d)', () => {
  const refA = parseReference('Giăng 1:38a');
  assert.ok(refA);
  assert.equal(refA.rawText, 'Giăng 1:38a');
  assert.equal(refA.book.number, 43);
  assert.equal(refA.chapter, 1);
  assert.equal(refA.verseStart, 38);
  assert.equal(refA.verseEnd, undefined);

  const refRange = parseReference('Giăng 1:38a-39b');
  assert.ok(refRange);
  assert.equal(refRange.rawText, 'Giăng 1:38a-39b');
  assert.equal(refRange.verseStart, 38);
  assert.equal(refRange.verseEnd, 39);

  const refSubRange = parseReference('Giăng 1:38a-b');
  assert.ok(refSubRange);
  assert.equal(refSubRange.rawText, 'Giăng 1:38a-b');
  assert.equal(refSubRange.verseStart, 38);
  assert.equal(refSubRange.verseEnd, undefined);

  const inParens = findReferences('?" (Giăng 1:38a) ở Giăng 1:38a —');
  assert.equal(inParens.length, 2);
  assert.equal(inParens[0].reference.rawText, 'Giăng 1:38a');
  assert.equal(inParens[1].reference.rawText, 'Giăng 1:38a');
});

test('findReferences parses compound references: Giăng 1:38a,Giăng 7:1, 19; 18:4', () => {
  const matches = findReferences('Giăng 1:38a,Giăng 7:1, 19; 18:4');
  assert.equal(matches.length, 4);

  assert.deepEqual(
    matches.map((m) => ({
      rawText: m.reference.rawText,
      book: m.reference.book.name,
      chapter: m.reference.chapter,
      verseStart: m.reference.verseStart,
      verseEnd: m.reference.verseEnd,
    })),
    [
      { rawText: 'Giăng 1:38a', book: 'Giăng', chapter: 1, verseStart: 38, verseEnd: undefined },
      { rawText: 'Giăng 7:1', book: 'Giăng', chapter: 7, verseStart: 1, verseEnd: undefined },
      { rawText: '19', book: 'Giăng', chapter: 7, verseStart: 19, verseEnd: undefined },
      { rawText: '18:4', book: 'Giăng', chapter: 18, verseStart: 4, verseEnd: undefined },
    ]
  );
});

test('parseReferences handles multi-verse ranges, numbered books, Catholic style, and chapters', () => {
  const compound = parseReferences('Giăng 7:1, 19a, 25-27; 18:4-6, 10');
  assert.equal(compound.length, 5);
  assert.equal(compound[1].verseStart, 19);
  assert.equal(compound[2].verseStart, 25);
  assert.equal(compound[2].verseEnd, 27);
  assert.equal(compound[3].chapter, 18);
  assert.equal(compound[3].verseStart, 4);
  assert.equal(compound[3].verseEnd, 6);
  assert.equal(compound[4].chapter, 18);
  assert.equal(compound[4].verseStart, 10);

  // Must not confuse "1 Giăng" with verse 1 of preceding book
  const numbered = parseReferences('Giăng 1:38a, 1 Giăng 2:1');
  assert.equal(numbered.length, 2);
  assert.equal(numbered[0].book.number, 43);
  assert.equal(numbered[0].verseStart, 38);
  assert.equal(numbered[1].book.number, 62);
  assert.equal(numbered[1].chapter, 2);
  assert.equal(numbered[1].verseStart, 1);

  // Catholic comma style with continuations
  const catholic = parseReferences('Ga 3, 16, 18; 4, 5');
  assert.equal(catholic.length, 3);
  assert.deepEqual(
    catholic.map((r) => [r.chapter, r.verseStart]),
    [
      [3, 16],
      [3, 18],
      [4, 5],
    ]
  );

  // Chapter-only continuations
  const chapters = parseReferences('Thi Thiên 23; 27');
  assert.equal(chapters.length, 2);
  assert.equal(chapters[0].chapter, 23);
  assert.equal(chapters[1].chapter, 27);
});

test('findReferences avoids false positives in prose continuations', () => {
  // Semicolon followed by numbered list item (no colon) after a verse reference should not match
  const prose = parseReferences('Giăng 7:1; 3 điều cần nhớ');
  assert.equal(prose.length, 1);
  assert.equal(prose[0].rawText, 'Giăng 7:1');

  // Invalid chapter number in continuation (Giăng has 21 chapters)
  const invalidCh = parseReferences('Giăng 7:1; 99:4');
  assert.equal(invalidCh.length, 1);

  // 4-digit year after comma should not match as a verse
  const year = parseReferences('Giăng 7:1, 2024');
  assert.equal(year.length, 1);
});
