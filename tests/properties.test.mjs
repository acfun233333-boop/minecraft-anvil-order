import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import '../calc.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const API = globalThis.AnvilCalc;
const {
  ENCHANTS, ITEMS, PRESETS, SURVIVAL_CAP,
  penalty, toRoman, hasConflict, cleanItemLabel,
  sanitizeChosen, resolveSelection, solvePlanForValues, solveOptimal
} = API;

// ---------- Zero-dependency Deterministic PRNG (Mulberry32) + Counterexample Shrinker ----------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng, lo, hi) { return lo + Math.floor(rng() * (hi - lo + 1)); }
function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }

function shrinkArray(arr) {
  const cands = [];
  if (arr.length > 1) {
    cands.push(arr.slice(0, arr.length >> 1));
    for (let i = 0; i < arr.length; i++) cands.push(arr.slice(0, i).concat(arr.slice(i + 1)));
  }
  for (let i = 0; i < arr.length; i++) {
    if (typeof arr[i] === 'number' && arr[i] > 1) {
      const next = arr.slice();
      next[i] = Math.max(1, arr[i] >> 1);
      cands.push(next);
    }
  }
  return cands;
}

function forAll(name, gen, shrinkFn, prop, { seed = 20261221, runs = 200 } = {}) {
  const rng = mulberry32(seed);
  for (let i = 0; i < runs; i++) {
    let input = gen(rng);
    let err = null;
    try { prop(input); } catch (e) { err = e; }
    if (err) {
      let best = input, bestErr = err;
      if (shrinkFn) {
        for (let step = 0; step < 64; step++) {
          let shrunk = false;
          for (const cand of shrinkFn(best)) {
            try { prop(cand); } catch (ce) { best = cand; bestErr = ce; shrunk = true; break; }
          }
          if (!shrunk) break;
        }
      }
      assert.fail(`[PBT FAILED: ${name}] seed=${seed} trial=${i} minimal=${JSON.stringify(best)} -> ${bestErr.message}`);
    }
  }
}

// ---------- Independent Anvil Simulator & Reference Exact Oracle ----------
function simulateOps(vals, plan) {
  const k = vals.length;
  assert.equal(plan.ops.length, k, 'Step count must equal book count k');
  if (k === 0) {
    assert.equal(plan.total, 0);
    assert.equal(plan.peak, 0);
    assert.equal(plan.finalWork, 0);
    return { total: 0, peak: 0, finalWork: 0 };
  }
  const nodes = new Map();
  nodes.set(-1, { val: 0, work: 0, isItem: true, mask: 0 });
  for (let i = 0; i < k; i++) nodes.set(i, { val: vals[i], work: 0, isItem: false, mask: 1 << i });

  let simTotal = 0, simPeak = 0;
  for (let idx = 0; idx < plan.ops.length; idx++) {
    const [li, ri, cost] = plan.ops[idx];
    assert.ok(nodes.has(li), `Left node ${li} missing at step ${idx + 1}`);
    assert.ok(nodes.has(ri), `Right node ${ri} missing at step ${idx + 1}`);
    assert.notEqual(li, ri, `Cannot merge node ${li} with itself`);
    const L = nodes.get(li), R = nodes.get(ri);
    assert.ok(!R.isItem, `Base item cannot be sacrificed on right at step ${idx + 1}`);
    const expectedCost = penalty(L.work) + penalty(R.work) + R.val;
    assert.equal(cost, expectedCost, `Step ${idx + 1} cost mismatch: got ${cost}, expected ${expectedCost}`);
    assert.equal(L.mask & R.mask, 0, `Duplicate book leaf at step ${idx + 1}`);
    nodes.delete(li);
    nodes.delete(ri);
    const outId = L.isItem ? -1 : k + idx;
    nodes.set(outId, {
      val: L.val + R.val,
      work: Math.max(L.work, R.work) + 1,
      isItem: L.isItem,
      mask: L.mask | R.mask
    });
    simTotal += cost;
    if (cost > simPeak) simPeak = cost;
  }
  assert.equal(nodes.size, 1, 'Exactly 1 node must remain after k merges');
  assert.ok(nodes.has(-1), 'Final remaining node must be the base item');
  const fin = nodes.get(-1);
  if (k <= 30) assert.equal(fin.mask, (1 << k) - 1, 'All book leaves must be present on final item');
  assert.equal(simTotal, plan.total, 'Simulated total mismatch');
  assert.equal(simPeak, plan.peak, 'Simulated peak mismatch');
  assert.equal(fin.work, plan.finalWork, 'Simulated finalWork mismatch');
  return { total: simTotal, peak: simPeak, finalWork: fin.work };
}

function oracleExactDP(vals, cap) {
  const n = vals.length + 1, arr = [0, ...vals], N = 1 << n;
  const sum = new Int32Array(N);
  for (let m = 1; m < N; m++) { const lsb = m & -m; sum[m] = sum[m ^ lsb] + arr[31 - Math.clz32(lsb)]; }
  const dp = Array.from({ length: N }, () => new Map());
  for (let i = 0; i < n; i++) dp[1 << i].set(0, [0, 0]);
  for (let mask = 1; mask < N; mask++) {
    if ((mask & (mask - 1)) === 0) continue;
    const best = dp[mask];
    for (let sub = (mask - 1) & mask; sub > 0; sub = (sub - 1) & mask) {
      const other = mask ^ sub;
      if (other & 1) continue;
      const rval = sum[other];
      for (const [lw, [lt, lp]] of dp[sub]) {
        for (const [rw, [rt, rp]] of dp[other]) {
          const c = penalty(lw) + penalty(rw) + rval;
          if (c > cap) continue;
          const nw = Math.max(lw, rw) + 1, nt = lt + rt + c, np = Math.max(lp, rp, c);
          const cur = best.get(nw);
          if (!cur || nt < cur[0] || (nt === cur[0] && np < cur[1])) best.set(nw, [nt, np]);
        }
      }
    }
  }
  let ans = null;
  for (const v of dp[N - 1].values()) if (!ans || v[0] < ans[0] || (v[0] === ans[0] && v[1] < ans[1])) ans = v;
  return ans;
}

// ---------- 1. Penalty & Roman Numeral Properties ----------
test('PBT: penalty(work) non-negative, overflow-free, exact recurrence 2^w - 1', () => {
  assert.equal(penalty(0), 0);
  assert.equal(penalty(-5), 0);
  assert.equal(penalty(-Infinity), 0);
  assert.equal(penalty(NaN), 0);
  assert.equal(penalty('3'), 0);
  assert.equal(penalty(Infinity), Infinity);
  // Regression for 32-bit signed shift overflow bug: old (1 << 31) - 1 === -2147483649
  assert.equal(penalty(31), 2147483647);
  assert.equal(penalty(32), 4294967295);
  assert.equal(penalty(40), 1099511627775);

  forAll('penalty recurrence & monotonicity',
    (rng) => randInt(rng, 0, 50),
    (w) => (w > 0 ? [w - 1] : []),
    (w) => {
      const p = penalty(w);
      assert.ok(p >= 0 && Number.isSafeInteger(p));
      assert.equal(p, Math.pow(2, w) - 1);
      assert.equal(penalty(w + 1), 2 * p + 1);
      assert.ok(penalty(w + 1) > p);
      assert.equal(penalty(w + 0.7), p);
    },
    { seed: 101, runs: 100 }
  );

  assert.equal(toRoman(0), '');
  assert.equal(toRoman(-2), '');
  assert.equal(toRoman(NaN), '');
  assert.equal(toRoman(Infinity), '');
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(toRoman), ['I', 'II', 'III', 'IV', 'V', '6']);
});

// ---------- 2. Conflict Graph Soundness (Trident & Bow Regressions) ----------
test('Conflict graph: symmetry, irreflexivity, Trident Loyalty+Channeling, Bow Infinity+Mending', () => {
  const keys = Object.keys(ENCHANTS);
  for (const a of keys) {
    assert.equal(hasConflict(a, a), false, `${a} cannot conflict with itself`);
    for (const b of keys) {
      assert.equal(hasConflict(a, b), hasConflict(b, a), `Asymmetric conflict (${a}, ${b})`);
    }
  }
  // Bug #1 regression: Loyalty and Channeling MUST be compatible; Riptide conflicts with each
  assert.equal(hasConflict('loyalty', 'channeling'), false);
  assert.equal(hasConflict('riptide', 'loyalty'), true);
  assert.equal(hasConflict('riptide', 'channeling'), true);
  let trid = resolveSelection({}, 'loyalty', 3, true);
  trid = resolveSelection(trid, 'channeling', 1, true);
  assert.deepEqual(Object.assign({}, trid), { loyalty: 3, channeling: 1 });
  trid = resolveSelection(trid, 'riptide', 3, true);
  assert.deepEqual(Object.assign({}, trid), { riptide: 3 });

  // Bug #2 regression: Infinity and Mending MUST conflict on Bow
  assert.equal(hasConflict('infinity', 'mending'), true);
  let bow = resolveSelection({}, 'mending', 1, true);
  bow = resolveSelection(bow, 'infinity', 1, true);
  assert.deepEqual(Object.assign({}, bow), { infinity: 1 });
  bow = resolveSelection(bow, 'mending', 1, true);
  assert.deepEqual(Object.assign({}, bow), { mending: 1 });

  // All 13 built-in presets must be 100% valid, allowed on their item, and conflict-free
  for (const [pname, p] of Object.entries(PRESETS)) {
    const clean = sanitizeChosen(p.pick, p.item);
    assert.deepEqual(Object.assign({}, clean), p.pick, `Preset ${pname} altered by sanitizeChosen`);
  }
});

// ---------- 3. Exact Global Optimality & Simulator Conservation (PBT) ----------
test('PBT: exact global optimality matches oracle DP & passes step simulator (k=1..6)', () => {
  forAll('exact optimality vs oracle',
    (rng) => {
      const k = randInt(rng, 1, 6);
      return Array.from({ length: k }, () => randInt(rng, 1, 16)).sort((a, b) => b - a);
    },
    shrinkArray,
    (vals) => {
      const plan = solvePlanForValues(vals, true);
      simulateOps(vals, plan);
      const refSafe = oracleExactDP(vals, SURVIVAL_CAP);
      const ref = refSafe || oracleExactDP(vals, 4095);
      assert.ok(ref, 'Oracle must find a solution');
      assert.equal(plan.total, ref[0], `Suboptimal total for ${JSON.stringify(vals)}`);
      assert.equal(plan.peak, ref[1], `Suboptimal peak for ${JSON.stringify(vals)}`);
      if (refSafe) assert.ok(plan.peak <= SURVIVAL_CAP, 'Failed survival cap when safe tree exists');
    },
    { seed: 202601, runs: 250 }
  );
});

// ---------- 4. False "Too Expensive!" Regression + k=7..12 & Fallback Stress ----------
test('Survival cap feasibility: never hits Too Expensive (>39) when <=39 tree exists', () => {
  // Old greedy hit peak=42 (6x12) and peak=54 (7x12); exact solver keeps peak=28 and peak=32!
  const c6 = solvePlanForValues([12, 12, 12, 12, 12, 12], true);
  simulateOps([12, 12, 12, 12, 12, 12], c6);
  assert.equal(c6.total, 109);
  assert.equal(c6.peak, 28);
  assert.ok(c6.peak <= SURVIVAL_CAP);

  const c7 = solvePlanForValues([12, 12, 12, 12, 12, 12, 12], true);
  simulateOps([12, 12, 12, 12, 12, 12, 12], c7);
  assert.equal(c7.total, 134);
  assert.equal(c7.peak, 32);
  assert.ok(c7.peak <= SURVIVAL_CAP);

  // Oversized synthetic inputs (k=14, extreme val=500) must still produce valid simulated plans
  const big = [12, 12, 10, 10, 8, 8, 6, 6, 5, 4, 4, 3, 2, 1];
  const bigPlan = solvePlanForValues(big, true);
  simulateOps(big, bigPlan);
  assert.equal(bigPlan.ops.length, big.length);

  const hugeVal = [500, 300, 100];
  const hugePlan = solvePlanForValues(hugeVal, true);
  simulateOps(hugeVal, hugePlan);
  assert.ok(hugePlan.total >= 900);
});

// ---------- 5. Algebraic Bounds, Monotonicity, Permutation Invariance, Idempotence, Cache ----------
test('PBT: conservation bounds, monotonicity, permutation invariance, cache & i18n parity', () => {
  const itemKeys = Object.keys(ITEMS);

  forAll('item subset properties',
    (rng) => {
      const itemKey = pick(rng, itemKeys);
      const list = ITEMS[itemKey].list;
      const chosen = {};
      for (const k of list) {
        if (rng() < 0.65) chosen[k] = randInt(rng, 1, ENCHANTS[k].max);
      }
      return { itemKey, chosen };
    },
    null,
    ({ itemKey, chosen }) => {
      // Idempotence of sanitizeChosen
      const s1 = sanitizeChosen(chosen, itemKey);
      const s2 = sanitizeChosen(s1, itemKey);
      assert.deepEqual(Object.assign({}, s1), Object.assign({}, s2));

      // Conflict freedom
      const skeys = Object.keys(s1);
      for (let i = 0; i < skeys.length; i++) {
        for (let j = i + 1; j < skeys.length; j++) {
          assert.equal(hasConflict(skeys[i], skeys[j]), false);
        }
      }

      // Permutation invariance (reversed key insertion order)
      const rev = {};
      for (const k of skeys.slice().reverse()) rev[k] = s1[k];
      const rEn = solveOptimal(ITEMS[itemKey].label, s1, { itemKey, lang: 'en', noCache: true });
      const rRev = solveOptimal(ITEMS[itemKey].label, rev, { itemKey, lang: 'en', noCache: false });
      const rZh = solveOptimal(ITEMS[itemKey].zh, s1, { itemKey, lang: 'zh', noCache: false });

      assert.equal(rEn.total, rRev.total);
      assert.equal(rEn.peak, rRev.peak);
      assert.equal(rEn.finalWork, rRev.finalWork);
      assert.equal(rEn.total, rZh.total);
      assert.equal(rEn.peak, rZh.peak);
      assert.equal(rEn.steps.length, skeys.length);
      assert.equal(rZh.steps.length, skeys.length);
      assert.equal(rEn.safe, rEn.peak <= SURVIVAL_CAP);

      // Algebraic bounds: total >= sum(v), peak >= max(v), peak <= total
      const vals = skeys.map((k) => ENCHANTS[k].mult * s1[k]);
      const sumV = vals.reduce((a, b) => a + b, 0);
      const maxV = vals.reduce((a, b) => Math.max(a, b), 0);
      assert.ok(rEn.total >= sumV);
      assert.ok(rEn.peak >= maxV);
      assert.ok(rEn.peak <= rEn.total);
      if (skeys.length === 1) assert.equal(rEn.total, sumV);
      if (skeys.length >= 2) assert.ok(rEn.total >= sumV + 1);

      // Monotonicity: removing any 1 enchantment cannot increase optimal total XP
      if (skeys.length >= 1) {
        const sub = Object.assign({}, s1);
        delete sub[skeys[0]];
        const rSub = solveOptimal(ITEMS[itemKey].label, sub, { itemKey, noCache: true });
        assert.ok(rSub.total <= rEn.total, `Monotonicity violated: ${rSub.total} > ${rEn.total}`);
      }
    },
    { seed: 202602, runs: 300 }
  );
});

// ---------- 6. Sanitization, Label Cleaning, Prototype Pollution & Edge Cases ----------
test('Edge cases: cleanItemLabel, prototype pollution, NaN/negative/unknown enchants, cache eviction', () => {
  // Bug #6 regression: preserve emoji-less multi-word names & Unicode
  assert.equal(cleanItemLabel('Fishing Rod'), 'Fishing Rod');
  assert.equal(cleanItemLabel('Netherite Sword'), 'Netherite Sword');
  assert.equal(cleanItemLabel('⚔️ Netherite / Diamond Sword'), 'Netherite / Diamond Sword');
  assert.equal(cleanItemLabel('⚔️ 下界合金 / 钻石剑'), '下界合金 / 钻石剑');
  assert.equal(cleanItemLabel(''), 'Item');
  assert.equal(cleanItemLabel(null), 'Item');
  assert.equal(cleanItemLabel(12345), 'Item');

  // Bug #8 regression: hostile / malformed inputs never throw or return NaN/negative
  const dirty = Object.assign(Object.create(null), {
    fake_enchant: 5,
    sharpness: 99,
    looting: -4,
    mending: NaN,
    unbreaking: 0,
    fire_aspect: Infinity,
    knockback: 1.9,
    __proto__: 5,
    constructor: 3,
    toString: 2
  });
  const res = solveOptimal('Sword', dirty);
  assert.equal(res.steps.length, 2); // sharpness(clamped 5) + knockback(floored 1)
  assert.ok(Number.isFinite(res.total) && res.total > 0);
  assert.equal(res.safe, true);

  // Unsorted / invalid arrays passed to solvePlanForValues
  assert.equal(solvePlanForValues(null).total, 0);
  assert.equal(solvePlanForValues([]).total, 0);
  assert.equal(solvePlanForValues([-5, 0, NaN, Infinity, 'x']).total, 0);
  const unsorted = solvePlanForValues([2, 6, 4, 12, 3.9], true);
  const sorted = solvePlanForValues([12, 6, 4, 3, 2], true);
  assert.equal(unsorted.total, sorted.total);
  assert.equal(unsorted.peak, sorted.peak);

  // Cache eviction > 256 unique vectors still returns exact results
  for (let i = 1; i <= 270; i++) {
    const v = [10 + (i % 15), 5 + (i % 7), 1 + (i % 5)].sort((a, b) => b - a);
    const cached = solvePlanForValues(v, false);
    const fresh = solvePlanForValues(v, true);
    assert.equal(cached.total, fresh.total);
    assert.equal(cached.peak, fresh.peak);
  }
});

// ---------- 7. Browser DOM Controller: Unchecked-<select> Fix, XSS Immunity, URL Params & ga.js ----------
function makeMockBrowser(search = '', lang = 'en') {
  class MockNode {
    constructor(tag = '') {
      this.tagName = tag.toUpperCase();
      this.children = [];
      this.dataset = {};
      this.listeners = new Map();
      this._classList = new Set();
      this._text = '';
      this.checked = false;
      this.value = '';
      this.type = '';
      this.id = '';
      this.attrs = {};
      this.classList = {
        toggle: (c, f) => (f ? this._classList.add(c) : this._classList.delete(c)),
        contains: (c) => this._classList.has(c)
      };
    }
    set className(v) { this._classList = new Set(String(v).split(/\s+/).filter(Boolean)); }
    get className() { return [...this._classList].join(' '); }
    set textContent(v) { this._text = String(v); }
    get textContent() {
      return this._text + this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join('');
    }
    set innerHTML(_) { throw new Error('innerHTML must NOT be written (XSS protection)'); }
    appendChild(n) {
      if (n.tagName === '#FRAGMENT') this.children.push(...n.children);
      else this.children.push(n);
      return n;
    }
    append(...items) { for (const it of items) this.appendChild(it); }
    replaceChildren(...items) { this.children = []; this.append(...items); }
    addEventListener(ev, fn) {
      if (!this.listeners.has(ev)) this.listeners.set(ev, []);
      this.listeners.get(ev).push(fn);
    }
    dispatch(ev, eventObj = {}) {
      for (const fn of this.listeners.get(ev) || []) fn(eventObj);
    }
    getAttribute(k) { return this.attrs[k] ?? null; }
    hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k); }
  }

  const byId = {
    itemSelect: new MockNode('select'),
    enchGrid: new MockNode('div'),
    stepsList: new MockNode('ol'),
    statTotal: new MockNode('div'),
    statPeak: new MockNode('div'),
    statSafe: new MockNode('div')
  };
  const presetBtn = new MockNode('button');
  presetBtn.dataset.preset = 'god_trident';
  const docListeners = new Map();
  const document = {
    documentElement: { lang },
    getElementById: (id) => byId[id] || null,
    createElement: (tag) => new MockNode(tag),
    createDocumentFragment: () => new MockNode('#FRAGMENT'),
    querySelectorAll: (sel) => (sel === '[data-preset]' ? [presetBtn] : []),
    addEventListener: (ev, fn) => {
      if (!docListeners.has(ev)) docListeners.set(ev, []);
      docListeners.get(ev).push(fn);
    }
  };
  const gaEvents = [];
  const windowObj = {
    gtag: (cmd, name, params) => gaEvents.push({ cmd, name, params })
  };
  const ctx = vm.createContext({
    window: windowObj,
    document,
    location: { search, pathname: '/minecraft-anvil-order/' },
    URLSearchParams,
    Int32Array, Uint8Array, Map, Set, Math, Object, Array, Number, String, Date, parseInt, isFinite
  });
  return { ctx, byId, presetBtn, docListeners, gaEvents, MockNode };
}

test('Browser UI: XSS-safe DocumentFragment, unchecked-<select> conflict resolution, URL presets & ga.js', () => {
  const calcSrc = fs.readFileSync(path.join(ROOT, 'calc.js'), 'utf8');
  const gaSrc = fs.readFileSync(path.join(ROOT, 'ga.js'), 'utf8');

  // 1. Mount with ?preset=god_mace and verify no innerHTML is ever called
  const env = makeMockBrowser('?preset=god_mace', 'en');
  vm.runInContext(calcSrc, env.ctx);
  assert.equal(env.byId.itemSelect.value, 'mace');
  assert.equal(env.byId.statTotal.textContent, '31 Lvls');
  assert.equal(env.byId.statPeak.textContent, '10 Lvls');
  assert.equal(env.byId.statSafe.textContent, 'SAFE (≤39)');

  // 2. Bug #4 regression: change <select> on UNCHECKED 'breach' while 'density' is checked -> must check breach & uncheck density!
  const breachRow = env.byId.enchGrid.children.find((r) => r.children[0].children[0].dataset.k === 'breach');
  const densityRow = env.byId.enchGrid.children.find((r) => r.children[0].children[0].dataset.k === 'density');
  assert.equal(densityRow.children[0].children[0].checked, true);
  assert.equal(breachRow.children[0].children[0].checked, false);
  const breachSelect = breachRow.children[1];
  breachSelect.value = '4';
  env.byId.enchGrid.dispatch('change', { target: breachSelect });
  assert.equal(breachRow.children[0].children[0].checked, true, 'Changing unchecked select must enable enchant');
  assert.equal(densityRow.children[0].children[0].checked, false, 'Conflicting density must be unchecked');
  assert.equal(env.byId.statTotal.textContent, '34 Lvls');

  // 3. Preset click loads god_trident with BOTH Loyalty + Channeling active
  env.presetBtn.dispatch('click');
  assert.equal(env.byId.itemSelect.value, 'trident');
  assert.equal(env.byId.statTotal.textContent, '33 Lvls');
  const loyRow = env.byId.enchGrid.children.find((r) => r.children[0].children[0].dataset.k === 'loyalty');
  const chnRow = env.byId.enchGrid.children.find((r) => r.children[0].children[0].dataset.k === 'channeling');
  assert.equal(loyRow.children[0].children[0].checked, true);
  assert.equal(chnRow.children[0].children[0].checked, true);

  // 4. Shared ga.js fires matrix_cross_click and tool_use cleanly
  vm.runInContext(gaSrc, env.ctx);
  const fakeLink = new env.MockNode('a');
  fakeLink.attrs = { href: 'https://acfun233333-boop.github.io/minecraft-xp-calculator/', 'data-matrix-link': '1' };
  fakeLink.textContent = 'XP Calc';
  const clickEvent = { target: { closest: (sel) => (sel === 'a[href]' ? fakeLink : null) } };
  for (const fn of env.docListeners.get('click') || []) fn(clickEvent);
  assert.equal(env.gaEvents.length, 1);
  assert.equal(env.gaEvents[0].name, 'matrix_cross_click');
  assert.equal(env.gaEvents[0].params.target_site, 'minecraft-xp-calculator');
});

// ---------- 8. SEO, i18n, Adsterra, Relative Subpath & Deduplication Integrity ----------
test('SEO & i18n integrity: all 21 HTML pages, relative paths, static H1, ads & zero duplicate inline matrix blocks', () => {
  const requiredFiles = [
    'index.html', 'es/index.html', 'pt/index.html', 'ja/index.html', 'zh/index.html',
    'about.html', 'privacy.html', 'terms.html', 'robots.txt', 'sitemap.xml', 'llms.txt',
    '.nojekyll', 'google3d7322812dec8cd5.html', 'f4c8a9e2b7d14036958e2a1c6f3b0d94.txt',
    'calc.js', 'style.css', 'ga.js', 'scripts/indexnow-submit.mjs',
    'best-axe-enchantment-order.html', 'best-boots-enchantment-order.html',
    'best-bow-enchantment-order.html', 'best-chestplate-enchantment-order.html',
    'best-elytra-enchantment-order.html', 'best-fishing-rod-enchantment-order.html',
    'best-helmet-enchantment-order.html', 'best-leggings-enchantment-order.html',
    'best-mace-enchantment-order.html', 'best-pickaxe-enchantment-order.html',
    'best-sword-enchantment-order.html', 'best-trident-enchantment-order.html'
  ];
  for (const rel of requiredFiles) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing required file: ${rel}`);
  }

  const calcPages = ['index.html', 'es/index.html', 'pt/index.html', 'ja/index.html', 'zh/index.html'];
  const matrixPages = [
    ...calcPages, 'terms.html',
    'best-axe-enchantment-order.html', 'best-boots-enchantment-order.html',
    'best-bow-enchantment-order.html', 'best-chestplate-enchantment-order.html',
    'best-elytra-enchantment-order.html', 'best-fishing-rod-enchantment-order.html',
    'best-helmet-enchantment-order.html', 'best-leggings-enchantment-order.html',
    'best-mace-enchantment-order.html', 'best-pickaxe-enchantment-order.html',
    'best-sword-enchantment-order.html', 'best-trident-enchantment-order.html'
  ];

  for (const rel of matrixPages) {
    const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const isSub = rel.includes('/');
    const prefix = isSub ? '../' : '';
    assert.ok(html.includes(`href="${prefix}style.css"`), `Bad style.css path in ${rel}`);
    assert.ok(html.includes(`<script src="${prefix}ga.js" defer></script>`), `Missing ${prefix}ga.js in ${rel}`);
    assert.ok(!html.includes('data-matrix-css'), `Residual duplicated matrix CSS in ${rel}`);
    assert.ok(!html.includes('data-matrix-ga'), `Residual duplicated matrix GA in ${rel}`);
    assert.ok(html.includes('G-F8TZXJ3XPX'), `Missing GA4 tag in ${rel}`);
    const h1 = html.match(/<h1[^>]*>(.*?)<\/h1>/is);
    assert.ok(h1 && h1[1].trim().length > 3 && !/loading/i.test(h1[1]), `Invalid static H1 in ${rel}`);
    if (rel !== 'terms.html') {
      assert.ok(html.includes('58e7ec0127e7b1b1457c7a83a70e2176'), `Missing top Adsterra banner in ${rel}`);
      assert.ok(html.includes('1bdbbdad6a2acc6546c24332c0c0223d'), `Missing native Adsterra banner in ${rel}`);
    }
    if (calcPages.includes(rel)) {
      assert.ok(html.includes(`<script src="${prefix}calc.js"></script>`), `Bad calc.js path in ${rel}`);
      assert.ok(html.includes('itemSelect') && html.includes('enchGrid') && html.includes('stepsList'), `Missing UI hooks in ${rel}`);
    }
  }
});
