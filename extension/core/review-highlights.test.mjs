import assert from 'node:assert/strict';
import test from 'node:test';
import { chapterIssues, reviewQuoteRange } from './review.js';

test('finds the complete quoted passage across line breaks and treats Markdown as literal text', () => {
  const text = 'เกริ่นนำ\n**กระถาง**\n  มีรูระบายน้ำ\nจบ';
  const range = reviewQuoteRange(text, '**กระถาง** มีรูระบายน้ำ');
  assert.equal(text.slice(range.start, range.end), '**กระถาง**\n  มีรูระบายน้ำ');
});

test('leaves ambiguous, missing, and empty quotes without a highlight', () => {
  assert.equal(reviewQuoteRange('ใบ ใบ', 'ใบ'), null);
  assert.equal(reviewQuoteRange('aaaa', 'aaa'), null);
  assert.equal(reviewQuoteRange('ใส่ดิน', 'รดน้ำ'), null);
  assert.equal(reviewQuoteRange('ใส่ดิน', '  '), null);
});

test('keeps term corrections anchored to the section and quoted wording', () => {
  const [issue] = chapterIssues({
    term_conflicts: [{ section: '1.2', quote: 'วางกระถางไว้', term: 'ภาชนะ', what: 'ศัพท์ไม่ตรงกัน' }],
  }, 1);
  assert.equal(issue.section, '1.2');
  assert.equal(issue.quote, 'วางกระถางไว้');
});
