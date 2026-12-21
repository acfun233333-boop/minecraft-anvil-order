import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';
import '../calc.js';

const { ENCHANTS, ITEMS, PRESETS, SURVIVAL_CAP, penalty, solveOptimal, solvePlanForValues } = globalThis.AnvilCalc;

// Reference Baseline: Textbook Exact Bitmask DP (JS Map/Object state + parent pointers + step reconstruction)
function solveNaiveExactDP(vals, cap = SURVIVAL_CAP) {
  const k = vals.length;
  if (k === 0) return { total: 0, peak: 0, ops: [] };
  const n = k + 1;
  const arr = [0, ...vals];
  const N = 1 << n;
  const sum = new Int32Array(N);
  for (let m = 1; m < N; m++) {
    const lsb = m & -m;
    sum[m] = sum[m ^ lsb] + arr[31 - Math.clz32(lsb)];
  }
  const dp = Array.from({ length: N }, () => new Map());
  for (let i = 0; i < n; i++) dp[1 << i].set(0, { total: 0, peak: 0, leaf: i - 1 });
  for (let mask = 1; mask < N; mask++) {
    if ((mask & (mask - 1)) === 0) continue;
    const best = dp[mask];
    for (let sub = (mask - 1) & mask; sub > 0; sub = (sub - 1) & mask) {
      const other = mask ^ sub;
      if (other & 1) continue;
      const rval = sum[other];
      for (const [lw, lv] of dp[sub]) {
        for (const [rw, rv] of dp[other]) {
          const c = penalty(lw) + penalty(rw) + rval;
          if (c > cap) continue;
          const nw = (lw > rw ? lw : rw) + 1;
          const nt = lv.total + rv.total + c;
          const np = Math.max(lv.peak, rv.peak, c);
          const cur = best.get(nw);
          if (!cur || nt < cur.total || (nt === cur.total && np < cur.peak)) {
            best.set(nw, { total: nt, peak: np, sub, lw, other, rw, c });
          }
        }
      }
    }
  }
  let bestW = -1, ans = null;
  for (const [w, v] of dp[N - 1]) {
    if (!ans || v.total < ans.total || (v.total === ans.total && v.peak < ans.peak)) { ans = v; bestW = w; }
  }
  if (!ans) return null;
  const ops = [];
  function build(mask, w) {
    const node = dp[mask].get(w);
    if (node.leaf !== undefined) return node.leaf;
    const lid = build(node.sub, node.lw);
    const rid = build(node.other, node.rw);
    const idx = ops.length;
    ops.push([lid, rid, node.c]);
    return lid === -1 ? -1 : k + idx;
  }
  build(N - 1, bestW);
  return { total: ans.total, peak: ans.peak, finalWork: bestW, ops };
}

function solveNaiveFull(vals) {
  return solveNaiveExactDP(vals, SURVIVAL_CAP) || solveNaiveExactDP(vals, 4095);
}

const presetWorkloads = Object.entries(PRESETS).map(([name, p]) => {
  const vals = Object.entries(p.pick).map(([k, lvl]) => ENCHANTS[k].mult * lvl).sort((a, b) => b - a);
  return { name, item: p.item, pick: p.pick, vals };
});

const benchCases = [
  { name: 'God Sword (k=7)', vals: [6, 6, 5, 4, 3, 2, 2], iters: 400 },
  { name: 'God Boots (k=7)', vals: [12, 12, 6, 4, 4, 3, 2], iters: 400 },
  { name: 'God Helmet (k=6)', vals: [12, 6, 4, 3, 2, 2], iters: 800 },
  { name: 'Heavy 8-book (k=8)', vals: [12, 12, 10, 8, 6, 4, 3, 2], iters: 120 },
  { name: 'Stress 9-book (k=9)', vals: [12, 10, 8, 6, 5, 4, 3, 2, 2], iters: 30 }
];

// Verify exact numerical equivalence before timing
for (const w of presetWorkloads) {
  const ref = solveNaiveFull(w.vals);
  const opt = solvePlanForValues(w.vals, true);
  assert.equal(opt.total, ref.total, `Total mismatch on ${w.name}`);
  assert.equal(opt.peak, ref.peak, `Peak mismatch on ${w.name}`);
  assert.equal(opt.ops.length, w.vals.length, `Step count mismatch on ${w.name}`);
}
for (const bc of benchCases) {
  const ref = solveNaiveFull(bc.vals);
  const opt = solvePlanForValues(bc.vals, true);
  assert.equal(opt.total, ref.total, `Total mismatch on ${bc.name}`);
  assert.equal(opt.peak, ref.peak, `Peak mismatch on ${bc.name}`);
}

// JIT warmup
for (let i = 0; i < 40; i++) {
  solveNaiveFull(benchCases[0].vals);
  solvePlanForValues(benchCases[0].vals, true);
  solvePlanForValues(benchCases[1].vals, true);
}

console.log('=== Pillar 1 Benchmark: Exact Optimal Minecraft Anvil Solver ===\n');
console.log('1) COLD Exact DP (noCache=true — pure zero-alloc TypedArray + O(1) closed-form + canonical symmetry):');

let coldGeoProd = 1;
let warmGeoProd = 1;
for (const bc of benchCases) {
  const t0 = performance.now();
  for (let i = 0; i < bc.iters; i++) solveNaiveFull(bc.vals);
  const t1 = performance.now();
  for (let i = 0; i < bc.iters; i++) solvePlanForValues(bc.vals, true);
  const t2 = performance.now();
  solvePlanForValues(bc.vals, false); // prime canonical template cache
  const wIters = 20000;
  const t3 = performance.now();
  for (let i = 0; i < wIters; i++) solvePlanForValues(bc.vals, false);
  const t4 = performance.now();

  const baseMs = (t1 - t0) / bc.iters;
  const coldMs = (t2 - t1) / bc.iters;
  const warmMs = (t4 - t3) / wIters;
  const coldX = baseMs / coldMs;
  const warmX = baseMs / warmMs;
  coldGeoProd *= coldX;
  warmGeoProd *= warmX;
  console.log(`  ${bc.name.padEnd(20)} base=${baseMs.toFixed(4)}ms  cold=${coldMs.toFixed(4)}ms (${coldX.toFixed(1)}x)  warm=${warmMs.toFixed(5)}ms (${warmX.toFixed(0)}x)`);
}
const coldGeo = Math.pow(coldGeoProd, 1 / benchCases.length);
const warmGeo = Math.pow(warmGeoProd, 1 / benchCases.length);
console.log(`  Cold geometric mean: ${coldGeo.toFixed(1)}x  |  Warm canonical-cached geometric mean: ${warmGeo.toFixed(0)}x\n`);

// 2) End-to-end solveOptimal batch across all 13 built-in God Gear presets
const batchIters = 100;
const bt0 = performance.now();
for (let i = 0; i < batchIters; i++) {
  for (const w of presetWorkloads) solveNaiveFull(w.vals);
}
const bt1 = performance.now();
for (let i = 0; i < batchIters; i++) {
  for (const w of presetWorkloads) solveOptimal(ITEMS[w.item].label, w.pick, { itemKey: w.item, noCache: true });
}
const bt2 = performance.now();
for (const w of presetWorkloads) solveOptimal(ITEMS[w.item].label, w.pick, { itemKey: w.item });
const warmBatchIters = 5000;
const bt3 = performance.now();
for (let i = 0; i < warmBatchIters; i++) {
  for (const w of presetWorkloads) solveOptimal(ITEMS[w.item].label, w.pick, { itemKey: w.item });
}
const bt4 = performance.now();

const batchBaseMs = (bt1 - bt0) / batchIters;
const batchColdMs = (bt2 - bt1) / batchIters;
const batchWarmMs = (bt4 - bt3) / warmBatchIters;
console.log('2) All 13 Built-In Presets End-to-End Batch:');
console.log(`  Baseline Naive Exact DP:   ${batchBaseMs.toFixed(4)} ms / 13 presets`);
console.log(`  Optimized (Cold, noCache): ${batchColdMs.toFixed(4)} ms / 13 presets  (${(batchBaseMs / batchColdMs).toFixed(1)}x faster)`);
console.log(`  Optimized (Warm, cached):  ${batchWarmMs.toFixed(4)} ms / 13 presets  (${(batchBaseMs / batchWarmMs).toFixed(1)}x faster)`);
