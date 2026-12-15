import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('./flow.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
function method(name) {
  const m = new RegExp('^  (?:async )?function ' + name + '\\(', 'm').exec(src);
  assert.ok(m, name);
  return src.slice(m.index, src.indexOf('\n  }', m.index) + 4);
}
const methods = ['waitSettled', 'settingTimeout', 'applyFlowSetting', 'currentFlowRatio', 'setFlowRatio', 'setFlowModel'].map(method).join('\n');
const modelCode = src.slice(src.indexOf('  const modelKey = '), src.indexOf('  const isNanoBanana'));
function runtime({ countMode = 'normal', disabled = false, duplicate = false, orphanAt = Infinity, closedAt = Infinity, dropdown = false, unstable = false, missingModel = false, disabledOption = false } = {}) {
  let now = 0, reverted = false, menu = '';
  const s = { model: 'Nano Banana 2 Lite', ratio: '16:9', count: 'x2', confirm: 'Always' };
  const clicks = [], pending = [];
  const later = (ms, fn) => pending.push({ at: now + ms, fn });
  const sleep = async (ms) => { now += ms; if (now >= orphanAt) throw Object.assign(new Error('orphaned'), { code: 'orphaned' }); for (let i = pending.length - 1; i >= 0; i--) if (pending[i].at <= now) { const p = pending.splice(i, 1)[0]; p.fn(); } };
  const node = (name, activate, attrs = {}) => ({ innerText: name, isConnected: true, disabled: disabled || (disabledOption && /Nano Banana|Stories$/.test(name)),
    getAttribute: (k) => attrs[k] ?? null,
    activate: (mode) => { clicks.push([name, mode, now]); activate(mode); },
    click() { this.activate('native'); }
  });
  const count = () => node('x1', (mode) => {
    if (countMode === 'blocked' || (countMode === 'ignore-native' && mode === 'native')) return;
    s.count = 'x1';
    if (countMode === 'changes-model') s.model = 'Nano Banana 3';
    if (countMode === 'revert-once' && !reverted) { reverted = true; later(600, () => { s.count = 'x2'; }); }
  }, { 'aria-checked': String(s.count === 'x1') });
  const ratios = () => dropdown ? [] : ['16:9', '9:16', '3:4', '4:3'].map((r) => node(r, () => { s.ratio = r; later(600, () => { s.count = 'x2'; }); }, { 'aria-checked': String(s.ratio === r) }));
  const panel = { get innerHTML() { return JSON.stringify(s) + (unstable ? String(now) : ''); } };
  const root = () => now >= closedAt ? null : panel;
  const modelTrigger = () => node('model menu', () => { menu = 'model'; });
  const scope = {
    Date: { now: () => now }, sleep,
    text: (el) => el?.innerText ?? '', visible: (el) => !!el && el.isConnected && !el.hidden,
    $$: (sel) => {
      if (sel === 'input:checked') return [];
      if (sel === 'button[role="radio"]') return [...ratios(), count()];
      if (sel === 'button.aspect-ratio-menu-trigger') return dropdown ? [node('ratio menu', () => { menu = 'ratio'; }, { 'aria-label': 'Aspect ratio: ' + s.ratio })] : [];
      if (sel === '[role="menuitemradio"]') return menu === 'ratio' ? ['16:9', '9:16', '3:4', '4:3'].map((r) => node(r + ' Stories', () => { s.ratio = r; menu = ''; later(600, () => { s.count = 'x2'; }); })) : [];
      if (sel === '[role="menuitem"], [role="option"]') return menu === 'model' ? (missingModel ? ['Nano Banana 3'] : ['Nano Banana 2 Lite', 'Nano Banana 2.1', 'Nano Banana 3']).map((m) => node(m, () => { s.model = m; menu = ''; later(600, () => { s.count = 'x2'; }); })) : [];
      return [];
    },
    realClick: (el) => el.activate('events'), escape: () => { menu = ''; },
    waitFor: async (fn, { timeout = 4000 } = {}) => { const end = now + timeout; while (now <= end) { const value = fn(); if (value) return value; await sleep(200); } throw Object.assign(new Error('timeout'), { code: 'FLOW_WAIT_TIMEOUT' }); }
  };
  vm.createContext(scope);
  vm.runInContext(modelCode + methods + '\nglobalThis.apply = applyFlowSetting; globalThis.ratio = setFlowRatio; globalThis.model = setFlowModel;', scope);
  return { s, clicks, scope, panel, root, count, modelTrigger,
    outputs: () => scope.apply('x1', () => s.count === 'x1', () => duplicate ? null : count(), root),
    ratio: (value) => scope.ratio(root, value),
    model: (value) => scope.model(root, () => s.model, modelTrigger, value)
  };
}
test('x1 uses native activation and leaves an already correct Lite alone', async () => {
  const h = runtime(); await h.outputs(); assert.equal(h.s.count, 'x1'); assert.deepEqual(h.clicks.map(c => c[0]), ['x1']);
});
test('ignored native activation falls back to pointer events', async () => {
  const h = runtime({ countMode: 'ignore-native' }); await h.outputs(); assert.deepEqual(h.clicks.map(c => c[1]), ['native', 'events']);
});
test('a delayed x2 reset is detected and retried without changing models', async () => {
  const h = runtime({ countMode: 'revert-once' }); await h.outputs(); assert.equal(h.s.count, 'x1'); assert.deepEqual(h.clicks.map(c => c[0]), ['x1', 'x1']);
});
test('a blocked x1 stops after three attempts', async () => {
  const h = runtime({ countMode: 'blocked' }); await assert.rejects(h.outputs()); assert.equal(h.clicks.length, 3);
});
for (const options of [{ disabled: true }, { duplicate: true }]) test('disabled or ambiguous targets are not clicked: ' + JSON.stringify(options), async () => {
  const h = runtime(options); await assert.rejects(h.outputs()); assert.deepEqual(h.clicks, []);
});
test('an unstable panel stops before clicking', async () => {
  const h = runtime({ unstable: true }); await assert.rejects(h.outputs(), /ยังเปลี่ยนค่า/); assert.deepEqual(h.clicks, []);
});
test('a disappearing panel stops further changes', async () => {
  const h = runtime({ closedAt: 1800 }); await assert.rejects(h.outputs(), /ปิดไปเอง/); assert.equal(h.clicks.length, 1);
});
test('a disconnected extension error is preserved', async () => {
  const h = runtime({ orphanAt: 1800, countMode: 'blocked' }); await assert.rejects(h.outputs(), e => e.code === 'orphaned');
});
for (const dropdown of [false, true]) test('aspect ratio supports ' + (dropdown ? 'a dropdown' : 'radio controls'), async () => {
  const h = runtime({ dropdown }); await h.ratio('9:16'); await h.outputs(); assert.equal(h.s.ratio, '9:16'); assert.equal(h.s.count, 'x1');
});
test('a missing ratio is not replaced with a different ratio', async () => {
  const h = runtime({ dropdown: true }); await assert.rejects(h.ratio('5:4')); assert.equal(h.s.ratio, '16:9');
});
test('exact model selection uses Lite and never selects Banana 3', async () => {
  const h = runtime(); h.s.model = 'Nano Banana 3'; await h.model('Nano Banana 2 Lite'); await h.outputs(); assert.equal(h.s.model, 'Nano Banana 2 Lite'); assert.ok(!h.clicks.some(c => c[0] === 'Nano Banana 3'));
});
test('a missing Lite option never falls back to Banana 3', async () => {
  const h = runtime({ missingModel: true }); h.s.model = 'Nano Banana 3'; await assert.rejects(h.model('Nano Banana 2 Lite'), e => e.code === 'FLOW_MODEL_MISSING'); assert.ok(!h.clicks.some(c => c[0] === 'Nano Banana 3'));
});
test('settling sees equal-length selection changes', async () => {
  let now = 0;
  const root = { get innerHTML() { return now < 800 ? '<x1 true/><x2 false/>' : '<x1 false/><x2 true/>'; } };
  const ctx = vm.createContext({ Date: { now: () => now }, sleep: async ms => { now += ms; }, $$: () => [] });
  vm.runInContext(method('waitSettled') + '\nglobalThis.go = waitSettled;', ctx); await ctx.go(() => root); assert.ok(now >= 2000);
});
function composer({ model = 'Nano Banana 2 Lite', count = 'x2', ratio = '16:9', credits = 0, blockedCount = false, blockedRatio = false } = {}) {
  const s = { image: true, model, ratio, count, credits };
  const actions = [];
  const scope = { agentOff: async () => {}, openPane: async () => {}, closePane: async () => {}, settingsPane: () => ({}), readPane: () => ({ ...s }), waitSettled: async () => {}, sleep: async () => {}, escape: () => {},
    chooseRadio: async test => { if (test('image')) { actions.push('image'); s.image = true; } else { actions.push('x1'); if (!blockedCount) s.count = 'x1'; } return true; },
    chooseModel: async wanted => { actions.push('model'); s.model = wanted; s.count = 'x2'; s.ratio = '16:9'; return true; },
    setFlowRatio: async (_root, wanted) => { actions.push('ratio'); if (!blockedRatio) s.ratio = wanted; }
  };
  vm.createContext(scope); vm.runInContext(modelCode + method('configure') + '\nglobalThis.go = configure;', scope);
  return { s, actions, go: options => scope.go({ models: ['Nano Banana 2 Lite'], ratio: '9:16', ...options }) };
}
test('composer saves the model before ratio and x1', async () => {
  const h = composer(); const out = await h.go(); assert.equal(out.credits, 0); assert.deepEqual(h.actions, ['image', 'model', 'ratio', 'x1']);
});
test('zero credits alone cannot pass with x2 still selected', async () => {
  const h = composer({ blockedCount: true }); await assert.rejects(h.go()); assert.equal(h.s.count, 'x2');
});
test('zero credits alone cannot pass with the wrong ratio', async () => {
  const h = composer({ blockedRatio: true }); await assert.rejects(h.go());
});
test('paid settings remain blocked', async () => {
  const h = composer({ credits: 20 }); await assert.rejects(h.go(), e => e.code === 'not_free');
});
test('agentOnly does not accept an unlisted Banana 3 even with zero credits', async () => {
  const h = composer({ model: 'Nano Banana 3' }); const out = await h.go({ agentOnly: true }); assert.equal(out.model, 'Nano Banana 2 Lite'); assert.ok(h.actions.includes('model'));
});
test('agentOnly reuses an explicitly allowed free model', async () => {
  const h = composer(); const out = await h.go({ agentOnly: true }); assert.equal(out.model, 'Nano Banana 2 Lite'); assert.deepEqual(h.actions, []);
});

function legacy(options) {
  const h = runtime(options);
  h.s.model = 'Nano Banana 3';
  const start = src.indexOf("    await applyFlowSetting('Never', () => read()?.state.confirm");
  const end = src.indexOf('    // Flow ไม่ตอบสนองต่อ click', start);
  assert.ok(start >= 0 && end > start);
  Object.assign(h.scope, { openPanel: h.root, read: () => ({
    state: { model: h.s.model, ratio: h.s.ratio, count: h.s.count, confirm: h.s.confirm },
    neverInput: { isConnected: true, click() { h.s.confirm = 'Never'; }, activate() { h.s.confirm = 'Never'; } },
    modelBtn: h.modelTrigger(), buttons: [h.count()], inImage: () => true
  }) });
  vm.runInContext('globalThis.goLegacy = async (model, ratio) => {\n' + src.slice(start, end) + '\n};', h.scope);
  return { ...h, go: () => h.scope.goLegacy('Nano Banana 2 Lite', '9:16') };
}
test('legacy Agent settings save Never, exact Lite, ratio, and x1 in order', async () => {
  const h = legacy(); await h.go(); assert.deepEqual(h.s, { model: 'Nano Banana 2 Lite', ratio: '9:16', count: 'x1', confirm: 'Never' });
  assert.ok(!h.clicks.some(c => c[0] === 'Nano Banana 3'));
});
test('legacy Agent settings also support the new ratio dropdown', async () => {
  const h = legacy({ dropdown: true }); await h.go(); assert.equal(h.s.ratio, '9:16'); assert.equal(h.s.count, 'x1');
});
test('legacy final guard rejects a model changing while x1 is saved', async () => {
  const h = legacy({ countMode: 'changes-model' }); await assert.rejects(h.go(), /เปลี่ยนระหว่างตั้งค่า/);
});

test('disabled model options cannot be forced by a retry', async () => {
  const h = runtime({ disabledOption: true }); h.s.model = 'Nano Banana 3'; await assert.rejects(h.model('Nano Banana 2 Lite')); assert.ok(!h.clicks.some(c => c[0] === 'Nano Banana 2 Lite'));
});
test('disabled ratio menu options are not clicked', async () => {
  const h = runtime({ dropdown: true, disabledOption: true }); await assert.rejects(h.ratio('9:16')); assert.equal(h.s.ratio, '16:9');
});
