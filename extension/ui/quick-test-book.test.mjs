import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import { makeQuickTestBook } from '../core/quick-test-book.js';

const studio = await readFile(new URL('./studio.js', import.meta.url), 'utf8');
const settings = {
  topic: '', textSource: 'gemini', imageSource: 'api', imageApiModel: 'selected-model',
  contentMode: 'prose', coverTextMode: 'typeset', coverMode: 'none', figureMode: 'prompt',
  runConsistency: false, frontMatter: ['title'], targetPages: 120, trim: { preset: 'a5' },
  authorRefTargets: [], job: { step: 'health', status: 'idle' },
};

function studioFunction(name) {
  const start = studio.indexOf(`async function ${name}(`);
  assert.notEqual(start, -1);
  return studio.slice(start, studio.indexOf('\n}', start) + 2);
}

test('เล่มทดสอบมีโจทย์และข้อมูลตั้งต้นสำหรับเครื่องผลิตจริง', () => {
  const book = makeQuickTestBook(settings);
  assert.equal(book.job.step, 'health');
  assert.equal(book.job.status, 'idle');
  assert.equal(book.textSource, 'gemini');
  assert.equal(book.imageSource, 'api');
  assert.equal(book.imageApiModel, 'selected-model');
  assert.equal(book.coverTextMode, 'typeset');
  assert.equal(book.coverMode, 'none');
  assert.equal(book.figureMode, 'prompt');
  assert.equal(book.runConsistency, false);
  assert.equal(book.sourceOnly, true);
  assert.ok(book.sourceMaterial);
  assert.deepEqual(book.frontMatter, ['title']);
  assert.equal(book.targetPages, 2);
  assert.equal(settings.targetPages, 120);
  assert.equal(book.outline, undefined);
  assert.equal(book.figures, undefined);
  assert.equal(book.coverPrompts, undefined);
});

test('เล่มทดสอบรักษาค่าของนิยายและรายชิ้น รวมถึงข้อมูลที่ผู้ใช้ป้อน', () => {
  for (const mode of ['fiction', 'items']) {
    const draft = makeQuickTestBook({ ...settings, contentMode: mode, topic: 'หัวข้อทดสอบเอง',
      sourceMaterial: 'ข้อมูลตั้งต้น', itemKind: 'quote', fictionGenre: 'fantasy',
      outlineDirection: { name: 'โครงเดิม' }, userOutline: ['บทเดิม'] });
    assert.equal(draft.contentMode, mode);
    assert.equal(draft.topic, 'หัวข้อทดสอบเอง');
    assert.equal(draft.sourceMaterial, 'ข้อมูลตั้งต้น');
    assert.equal(draft.itemKind, 'quote');
    assert.equal(draft.fictionGenre, 'fantasy');
    assert.equal(draft.outlineDirection, null);
    assert.equal(draft.userOutline, null);
  }
});

test('ปุ่มทดสอบเริ่มเครื่องผลิตทางเดียวกับเล่มจริง และไม่บันทึกตอนสำเร็จรูป', async () => {
  const calls = [];
  const button = { disabled: false, classList: { add() {}, remove() {} } };
  const scope = {
    makeQuickTestBook,
    readForm: () => ({ ...settings, imageSource: 'flow' }),
    bookUsesApi: (draft) => draft.textSource === 'api',
    quickTestRunning: false,
    phase2Running: false,
    fullAutoRunning: false,
    updatingExtension: false,
    book: null,
    crewBusy: () => false,
    $: () => button,
    status() {},
    renderSteps() {},
    setMacroStage() {},
    setMode() {},
    addEvent() {},
    showRunningCost() {},
    deptNotes: new Map(),
    completedDepts: new Set(),
    TRIM_PRESETS: { a5: { label: 'A5' } },
    autoPilot: () => scope.fullAutoRunning,
    enableAutoPilot: () => { scope.fullAutoRunning = true; },
    db: { saveBook: async (book) => calls.push(['save', book.job.step, book.topic]) },
    saveSetupAuthorPhoto: async () => calls.push(['author photo']),
    saveSetupCastPhotos: async () => calls.push(['cast photos']),
    syncSharedProject: async () => {},
    focusChat: async (book) => calls.push(['focus', book.textSource]),
    makeMachine: () => calls.push(['machine', scope.book.job.step]),
    runMachine: async () => calls.push(['run']),
    fail: (error) => { throw error; },
  };
  vm.createContext(scope);
  vm.runInContext(`${studioFunction('beginBook')}\n${studioFunction('startQuickTestBook')}`, scope);
  await scope.startQuickTestBook();
  assert.deepEqual(calls.splice(0), [
    ['save', 'health', 'ปลูกกะเพราในกระถาง'], ['author photo'], ['cast photos'],
    ['focus', 'gemini'], ['machine', 'health'], ['run'],
  ]);
  assert.equal(scope.book.automation.mode, 'full');

  scope.fullAutoRunning = false;
  const regular = {
    id: 'normal', topic: 'หัวข้อจากฟอร์ม', textSource: 'gemini', trim: { preset: 'a5' },
    targetPages: 120, job: { step: 'health' },
  };
  await scope.beginBook(regular, { withSetupMedia: true });
  assert.deepEqual(calls, [
    ['save', 'health', 'หัวข้อจากฟอร์ม'], ['author photo'], ['cast photos'],
    ['focus', 'gemini'], ['machine', 'health'], ['run'],
  ]);
  assert.equal(scope.book.targetPages, 120);
  assert.equal(scope.book.automation.mode, 'guided');
});
