// Exact Minecraft Anvil Optimal Enchantment Order Solver (Java & Bedrock 1.21+)
// Finds the exact global lowest-XP merge tree keeping every step <= 39 levels whenever feasible.
(function () {
  const ENCH_RAW = [
    ['mending', 'Mending', '经验修补', 1, 2], ['unbreaking', 'Unbreaking', '耐久', 3, 1],
    ['sharpness', 'Sharpness', '锋利', 5, 1], ['smite', 'Smite', '亡灵杀手', 5, 1],
    ['looting', 'Looting', '抢夺', 3, 2], ['fire_aspect', 'Fire Aspect', '火焰附加', 2, 2],
    ['knockback', 'Knockback', '击退', 2, 1], ['sweeping', 'Sweeping Edge', '横扫之刃', 3, 2],
    ['efficiency', 'Efficiency', '效率', 5, 1], ['fortune', 'Fortune', '时运', 3, 2],
    ['silk_touch', 'Silk Touch', '精准采集', 1, 4], ['protection', 'Protection', '保护', 4, 1],
    ['respiration', 'Respiration', '水下呼吸', 3, 2], ['aqua_affinity', 'Aqua Affinity', '水下速掘', 1, 2],
    ['thorns', 'Thorns', '荆棘', 3, 4], ['feather_falling', 'Feather Falling', '摔落保护', 4, 1],
    ['depth_strider', 'Depth Strider', '深海探索者', 3, 2], ['frost_walker', 'Frost Walker', '冰霜行者', 2, 2],
    ['soul_speed', 'Soul Speed', '灵魂疾行', 3, 4], ['swift_sneak', 'Swift Sneak', '迅捷潜行', 3, 4],
    ['power', 'Power', '力量', 5, 1], ['punch', 'Punch', '冲击', 2, 2],
    ['flame', 'Flame', '火矢', 1, 2], ['infinity', 'Infinity', '无限', 1, 4],
    ['loyalty', 'Loyalty', '忠诚', 3, 1], ['channeling', 'Channeling', '引雷', 1, 4],
    ['impaling', 'Impaling', '穿刺', 5, 2], ['riptide', 'Riptide', '激流', 3, 2],
    ['density', 'Density', '致密', 5, 1], ['breach', 'Breach', '破甲', 4, 2],
    ['wind_burst', 'Wind Burst', '风爆', 3, 2], ['luck_of_the_sea', 'Luck of the Sea', '海之眷顾', 3, 2],
    ['lure', 'Lure', '饵钓', 3, 2]
  ];

  const ITEM_RAW = [
    ['sword', '⚔️ Netherite / Diamond Sword', '⚔️ 下界合金 / 钻石剑', ['sharpness', 'smite', 'looting', 'unbreaking', 'mending', 'fire_aspect', 'sweeping', 'knockback']],
    ['mace', '🔨 Mace (1.21 Trial Chambers)', '🔨 1.21 重锤（试炼密室）', ['density', 'breach', 'smite', 'wind_burst', 'fire_aspect', 'unbreaking', 'mending']],
    ['boots', '🥾 Netherite / Diamond Boots', '🥾 下界合金 / 钻石靴子', ['protection', 'feather_falling', 'depth_strider', 'frost_walker', 'soul_speed', 'thorns', 'unbreaking', 'mending']],
    ['helmet', '🪖 Netherite / Diamond Helmet', '🪖 下界合金 / 钻石头盔', ['protection', 'respiration', 'aqua_affinity', 'thorns', 'unbreaking', 'mending']],
    ['chestplate', '🛡️ Netherite / Diamond Chestplate', '🛡️ 下界合金 / 钻石胸甲', ['protection', 'thorns', 'unbreaking', 'mending']],
    ['leggings', '👖 Netherite / Diamond Leggings', '👖 下界合金 / 钻石护腿', ['protection', 'swift_sneak', 'thorns', 'unbreaking', 'mending']],
    ['pickaxe', '⛏️ Netherite / Diamond Pickaxe', '⛏️ 下界合金 / 钻石镐', ['efficiency', 'fortune', 'silk_touch', 'unbreaking', 'mending']],
    ['axe', '🪓 Netherite / Diamond Axe', '🪓 下界合金 / 钻石斧', ['efficiency', 'sharpness', 'smite', 'fortune', 'silk_touch', 'unbreaking', 'mending']],
    ['bow', '🏹 Max Enchanted Bow', '🏹 满附魔弓', ['power', 'punch', 'flame', 'unbreaking', 'infinity', 'mending']],
    ['trident', '🔱 Trident', '🔱 三叉戟', ['impaling', 'loyalty', 'channeling', 'riptide', 'unbreaking', 'mending']],
    ['elytra', '🪽 Elytra', '🪽 鞘翅', ['unbreaking', 'mending']],
    ['fishing_rod', '🎣 Fishing Rod', '🎣 钓鱼竿', ['luck_of_the_sea', 'lure', 'unbreaking', 'mending']]
  ];

  const PRESETS = {
    god_sword: { item: 'sword', pick: { sharpness: 5, looting: 3, unbreaking: 3, mending: 1, fire_aspect: 2, sweeping: 3, knockback: 2 } },
    god_mace: { item: 'mace', pick: { density: 5, wind_burst: 3, fire_aspect: 2, unbreaking: 3, mending: 1 } },
    breach_mace: { item: 'mace', pick: { breach: 4, wind_burst: 3, fire_aspect: 2, unbreaking: 3, mending: 1 } },
    god_boots: { item: 'boots', pick: { protection: 4, feather_falling: 4, depth_strider: 3, soul_speed: 3, thorns: 3, unbreaking: 3, mending: 1 } },
    god_helmet: { item: 'helmet', pick: { protection: 4, respiration: 3, aqua_affinity: 1, thorns: 3, unbreaking: 3, mending: 1 } },
    god_chestplate: { item: 'chestplate', pick: { protection: 4, thorns: 3, unbreaking: 3, mending: 1 } },
    god_leggings: { item: 'leggings', pick: { protection: 4, swift_sneak: 3, thorns: 3, unbreaking: 3, mending: 1 } },
    fortune_pick: { item: 'pickaxe', pick: { efficiency: 5, fortune: 3, unbreaking: 3, mending: 1 } },
    god_axe: { item: 'axe', pick: { efficiency: 5, sharpness: 5, silk_touch: 1, unbreaking: 3, mending: 1 } },
    god_bow: { item: 'bow', pick: { power: 5, punch: 2, flame: 1, unbreaking: 3, infinity: 1 } },
    god_trident: { item: 'trident', pick: { impaling: 5, loyalty: 3, channeling: 1, unbreaking: 3, mending: 1 } },
    god_elytra: { item: 'elytra', pick: { unbreaking: 3, mending: 1 } },
    god_rod: { item: 'fishing_rod', pick: { luck_of_the_sea: 3, lure: 3, unbreaking: 3, mending: 1 } }
  };

  // Official Minecraft 1.21+ mutual exclusions (Loyalty & Channeling are compatible; Riptide conflicts with each)
  const CONFLICT_CLIQUES = [
    ['sharpness', 'smite', 'density', 'breach'], ['fortune', 'silk_touch'],
    ['depth_strider', 'frost_walker'], ['infinity', 'mending'],
    ['riptide', 'loyalty'], ['riptide', 'channeling']
  ];

  const ENCHANTS = Object.create(null), ITEMS = Object.create(null), CONFLICTS = Object.create(null);
  const hasOwn = Object.prototype.hasOwnProperty;
  for (const [k, name, zh, max, mult] of ENCH_RAW) { ENCHANTS[k] = { name, zh, max, mult }; CONFLICTS[k] = new Set(); }
  for (const [k, label, zh, list] of ITEM_RAW) ITEMS[k] = { label, zh, list, allowed: new Set(list) };
  for (const g of CONFLICT_CLIQUES) for (const a of g) for (const b of g) if (a !== b) CONFLICTS[a].add(b);

  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
  const SURVIVAL_CAP = 39, INF = 0x7fffffff, W_SHIFT = 3, MAX_W = 8, PK_BITS = 12, PK_MASK = (1 << PK_BITS) - 1;
  const PEN = Int32Array.from({ length: 31 }, (_, i) => (1 << i) - 1);
  const PLAN_CACHE = new Map(), CACHE_LIMIT = 256;

  // Reusable zero-GC TypedArray scratch buffers (grow on demand up to k=12)
  let capM = 0, sumBuf, popBuf, bKey, bMinW, bMaxW, bPar, iKey, iMinW, iMaxW, iPar, canonBuf;
  function ensureBuf(M) {
    if (M <= capM) return;
    capM = M;
    sumBuf = new Int32Array(M); popBuf = new Uint8Array(M); canonBuf = new Int32Array(M);
    bKey = new Int32Array(M << W_SHIFT); bPar = new Int32Array(M << W_SHIFT);
    bMinW = new Uint8Array(M); bMaxW = new Uint8Array(M);
    iKey = new Int32Array(M << W_SHIFT); iPar = new Int32Array(M << W_SHIFT);
    iMinW = new Uint8Array(M); iMaxW = new Uint8Array(M);
  }
  ensureBuf(256);

  function penalty(work) {
    if (typeof work !== 'number' || Number.isNaN(work) || work <= 0) return 0;
    if (!Number.isFinite(work)) return Infinity;
    const w = Math.floor(work);
    return w < 31 ? PEN[w] : Math.pow(2, w) - 1;
  }

  function toRoman(n) {
    if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return '';
    const v = Math.floor(n);
    return ROMAN[v] || String(v);
  }

  function hasConflict(a, b) { return a !== b && !!CONFLICTS[a] && CONFLICTS[a].has(b); }

  function cleanItemLabel(raw) {
    const s = typeof raw === 'string' ? raw.trim() : '';
    return s ? (s.replace(/^[^\p{L}\p{N}]+\s+/u, '') || s) : 'Item';
  }

  function sanitizeChosen(chosen, itemKey) {
    const out = Object.create(null);
    if (!chosen || typeof chosen !== 'object') return out;
    const allowed = itemKey && hasOwn.call(ITEMS, itemKey) ? ITEMS[itemKey].allowed : null;
    const keys = Object.keys(chosen), kept = [];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (!hasOwn.call(ENCHANTS, k) || (allowed && !allowed.has(k))) continue;
      const lvl = Number(chosen[k]);
      if (!Number.isFinite(lvl) || lvl <= 0) continue;
      const cset = CONFLICTS[k];
      let bad = false;
      for (let j = 0; j < kept.length; j++) if (cset.has(kept[j])) { bad = true; break; }
      if (bad) continue;
      kept.push(k);
      const max = ENCHANTS[k].max, v = Math.floor(lvl);
      out[k] = v > max ? max : v < 1 ? 1 : v;
    }
    return out;
  }

  function resolveSelection(current, key, level, enabled) {
    const next = sanitizeChosen(current);
    if (!hasOwn.call(ENCHANTS, key)) return next;
    if (!enabled) { delete next[key]; return next; }
    for (const ok of Object.keys(next)) if (hasConflict(key, ok)) delete next[ok];
    const raw = Number(level);
    next[key] = Math.min(ENCHANTS[key].max, Math.max(1, Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : ENCHANTS[key].max));
    return next;
  }

  function remapMask(sub, cm, m) {
    let out = 0, a = cm, b = m;
    while (a) {
      const la = a & -a, lb = b & -b;
      if (sub & la) out |= lb;
      a ^= la; b ^= lb;
    }
    return out;
  }

  function copyCanon(keys, minArr, maxArr, m, cm) {
    const base = m << W_SHIFT, cBase = cm << W_SHIFT, mn = minArr[cm], mx = maxArr[cm];
    minArr[m] = mn; maxArr[m] = mx;
    for (let w = mn; w <= mx; w++) keys[base + w] = keys[cBase + w];
  }

  function setW23(keys, minA, maxA, m, t2, pk2, t3, pk3, cap) {
    const base = m << W_SHIFT;
    keys[base + 2] = INF; keys[base + 3] = INF;
    let mn = MAX_W, mx = 0, k2 = INF;
    if (pk2 <= cap) { k2 = (t2 << PK_BITS) | pk2; keys[base + 2] = k2; mn = 2; mx = 2; }
    if (pk3 <= cap) {
      const k3 = (t3 << PK_BITS) | pk3;
      if (k3 < k2) { keys[base + 3] = k3; if (mn > 3) mn = 3; mx = 3; }
    }
    minA[m] = mn; maxA[m] = mx;
  }

  function pruneDom(keys, minArr, maxArr, m, maxW) {
    const base = m << W_SHIFT;
    let bestK = INF, mn = MAX_W, mx = 0;
    for (let w = 0; w <= maxW; w++) {
      const v = keys[base + w];
      if (v < bestK) { bestK = v; if (mn === MAX_W) mn = w; mx = w; }
      else keys[base + w] = INF;
    }
    minArr[m] = mn; maxArr[m] = mx;
  }

  // Exact DP pass under fixed step cap (returns template { total, peak, finalWork, ops } or null if infeasible)
  function solveExactUnderCap(vals, cap) {
    const k = vals.length, M = 1 << k;
    ensureBuf(M);
    const sum = sumBuf, pop = popBuf, bk = bKey, ik = iKey, bp = bPar, ip = iPar, canon = canonBuf;
    const maxW = cap <= SURVIVAL_CAP ? 6 : 7;

    let hasDup = false;
    for (let i = 1; i < k; i++) if (vals[i] === vals[i - 1]) { hasDup = true; break; }
    if (hasDup) {
      canon[0] = 0;
      for (let m = 1; m < M; m++) {
        const lsb = m & -m, bit = 31 - Math.clz32(lsb), cm = canon[m ^ lsb];
        let pos = bit;
        while (pos > 0 && vals[pos - 1] === vals[pos] && !(cm & (1 << (pos - 1)))) pos--;
        while (cm & (1 << pos)) pos++;
        canon[m] = cm | (1 << pos);
      }
    }

    // 1. Book-only subsets: O(1) closed-form for |S| <= 4; symmetric dominance-pruned DP for |S| >= 5
    for (let m = 1; m < M; m++) {
      const lsb = m & -m, prev = m ^ lsb, base = m << W_SHIFT;
      sum[m] = sum[prev] + vals[31 - Math.clz32(lsb)];
      const p = pop[prev] + 1;
      pop[m] = p;
      if (p === 1) {
        bk[base] = 0; bMinW[m] = 0; bMaxW[m] = 0;
      } else if (p === 2) {
        const c = vals[31 - Math.clz32(prev)];
        if (c <= cap) { bk[base + 1] = (c << PK_BITS) | c; bMinW[m] = 1; bMaxW[m] = 1; }
        else { bMinW[m] = MAX_W; bMaxW[m] = 0; }
      } else if (p === 3) {
        const lsb2 = prev & -prev, b = vals[31 - Math.clz32(lsb2)], c = vals[31 - Math.clz32(prev ^ lsb2)];
        const pk = b > c + 1 ? b : c + 1;
        if (pk <= cap) { bk[base + 2] = ((b + c + 1) << PK_BITS) | pk; bMinW[m] = 2; bMaxW[m] = 2; }
        else { bMinW[m] = MAX_W; bMaxW[m] = 0; }
      } else if (p === 4) {
        const lsb2 = prev & -prev, r2 = prev ^ lsb2, lsb3 = r2 & -r2;
        const b = vals[31 - Math.clz32(lsb2)], c = vals[31 - Math.clz32(lsb3)], d = vals[31 - Math.clz32(r2 ^ lsb3)];
        const pk2 = b > 2 + c + d ? b : 2 + c + d;
        let pk3 = b > c + 1 ? b : c + 1;
        if (d + 3 > pk3) pk3 = d + 3;
        setW23(bk, bMinW, bMaxW, m, b + c + (d << 1) + 2, pk2, b + c + d + 4, pk3, cap);
      } else if (p < k) {
        if (hasDup && canon[m] !== m) { copyCanon(bk, bMinW, bMaxW, m, canon[m]); continue; }
        for (let w = 0; w <= maxW; w++) bk[base + w] = INF;
        for (let sub = (m - 1) & m; sub > (m >> 1); sub = (sub - 1) & m) {
          let l = sub, r = m ^ sub;
          if (sum[r] > sum[l]) { const t = l; l = r; r = t; }
          const rval = sum[r], lBase = l << W_SHIFT, rBase = r << W_SHIFT, tag = l << 6;
          for (let lw = bMinW[l], lMax = bMaxW[l]; lw <= lMax; lw++) {
            const lk = bk[lBase + lw];
            if (lk === INF) continue;
            const lt = lk >> PK_BITS, lp = lk & PK_MASK, pl = PEN[lw];
            for (let rw = bMinW[r], rMax = bMaxW[r]; rw <= rMax; rw++) {
              const rk = bk[rBase + rw];
              if (rk === INF) continue;
              const c = pl + PEN[rw] + rval;
              if (c > cap) break;
              const nw = (lw > rw ? lw : rw) + 1;
              if (nw > maxW) continue;
              const rp = rk & PK_MASK, np = c > lp ? (c > rp ? c : rp) : (lp > rp ? lp : rp);
              const nk = ((lt + (rk >> PK_BITS) + c) << PK_BITS) | np;
              if (nk < bk[base + nw]) { bk[base + nw] = nk; bp[base + nw] = tag | (lw << 3) | rw; }
            }
          }
        }
        pruneDom(bk, bMinW, bMaxW, m, maxW);
      } else { bMinW[m] = MAX_W; bMaxW[m] = 0; }
    }

    // 2. Item-spine subsets: O(1) closed-form for |S| <= 3; canonicalized dominance-pruned DP for |S| >= 4
    ik[0] = 0; iMinW[0] = 0; iMaxW[0] = 0;
    for (let m = 1; m < M; m++) {
      const p = pop[m], base = m << W_SHIFT;
      if (p === 1) {
        const a = vals[31 - Math.clz32(m)];
        if (a <= cap) { ik[base + 1] = (a << PK_BITS) | a; iMinW[m] = 1; iMaxW[m] = 1; }
        else { iMinW[m] = MAX_W; iMaxW[m] = 0; }
      } else if (p === 2) {
        const lsb = m & -m, a = vals[31 - Math.clz32(lsb)], b = vals[31 - Math.clz32(m ^ lsb)];
        const pk2 = a > b + 1 ? a : b + 1;
        if (pk2 <= cap) { ik[base + 2] = ((a + b + 1) << PK_BITS) | pk2; iMinW[m] = 2; iMaxW[m] = 2; }
        else { iMinW[m] = MAX_W; iMaxW[m] = 0; }
      } else if (p === 3) {
        const lsb1 = m & -m, r1 = m ^ lsb1, lsb2 = r1 & -r1;
        const a = vals[31 - Math.clz32(lsb1)], b = vals[31 - Math.clz32(lsb2)], c = vals[31 - Math.clz32(r1 ^ lsb2)];
        const pk2 = a > 2 + b + c ? a : 2 + b + c;
        let pk3 = a > b + 1 ? a : b + 1;
        if (c + 3 > pk3) pk3 = c + 3;
        setW23(ik, iMinW, iMaxW, m, a + b + (c << 1) + 2, pk2, a + b + c + 4, pk3, cap);
      } else {
        if (hasDup && canon[m] !== m) { copyCanon(ik, iMinW, iMaxW, m, canon[m]); continue; }
        for (let w = 0; w <= maxW; w++) ik[base + w] = INF;
        for (let add = m; add > 0; add = (add - 1) & m) {
          const rMin = bMinW[add], rMax = bMaxW[add];
          if (rMin > rMax) continue;
          const prev = m ^ add, lMin = iMinW[prev], lMax = iMaxW[prev];
          if (lMin > lMax) continue;
          const rval = sum[add], lBase = prev << W_SHIFT, rBase = add << W_SHIFT, tag = add << 6;
          for (let lw = lMin; lw <= lMax; lw++) {
            const lk = ik[lBase + lw];
            if (lk === INF) continue;
            const lt = lk >> PK_BITS, lp = lk & PK_MASK, pl = PEN[lw];
            for (let rw = rMin; rw <= rMax; rw++) {
              const rk = bk[rBase + rw];
              if (rk === INF) continue;
              const c = pl + PEN[rw] + rval;
              if (c > cap) break;
              const nw = (lw > rw ? lw : rw) + 1;
              if (nw > maxW) continue;
              const rp = rk & PK_MASK, np = c > lp ? (c > rp ? c : rp) : (lp > rp ? lp : rp);
              const nk = ((lt + (rk >> PK_BITS) + c) << PK_BITS) | np;
              if (nk < ik[base + nw]) { ik[base + nw] = nk; ip[base + nw] = tag | (lw << 3) | rw; }
            }
          }
        }
        pruneDom(ik, iMinW, iMaxW, m, maxW);
      }
    }

    const full = M - 1, fullBase = full << W_SHIFT;
    let bestK = INF, bestW = -1;
    for (let w = iMinW[full]; w <= iMaxW[full]; w++) {
      const v = ik[fullBase + w];
      if (v < bestK) { bestK = v; bestW = w; }
    }
    if (bestW < 0) return null;

    // 3. Reconstruct exact language-independent step ops: [leftId, rightId, cost]
    const ops = [];
    const emit = (l, r, c) => { const idx = ops.length; ops.push([l, r, c]); return l === -1 ? -1 : k + idx; };

    function emitBook(m, w) {
      const p = pop[m];
      if (p === 1) return 31 - Math.clz32(m);
      const lsb1 = m & -m, r1 = m ^ lsb1, i0 = 31 - Math.clz32(lsb1);
      if (p === 2) { const i1 = 31 - Math.clz32(r1); return emit(i0, i1, vals[i1]); }
      const lsb2 = r1 & -r1, r2 = r1 ^ lsb2, i1 = 31 - Math.clz32(lsb2);
      if (p === 3) { const i2 = 31 - Math.clz32(r2); return emit(emit(i0, i1, vals[i1]), i2, 1 + vals[i2]); }
      if (p === 4) {
        const lsb3 = r2 & -r2, i2 = 31 - Math.clz32(lsb3), i3 = 31 - Math.clz32(r2 ^ lsb3);
        const ab = emit(i0, i1, vals[i1]);
        return w === 2 ? emit(ab, emit(i2, i3, vals[i3]), 2 + vals[i2] + vals[i3]) : emit(emit(ab, i2, 1 + vals[i2]), i3, 3 + vals[i3]);
      }
      const cm = hasDup ? canon[m] : m, par = bPar[(cm << W_SHIFT) + w];
      const cl = par >> 6, lw = (par >> 3) & 7, rw = par & 7;
      const l = cm === m ? cl : remapMask(cl, cm, m), r = m ^ l;
      return emit(emitBook(l, lw), emitBook(r, rw), PEN[lw] + PEN[rw] + sum[r]);
    }

    function emitItem(m, w) {
      if (m === 0) return -1;
      const p = pop[m], lsb1 = m & -m, r1 = m ^ lsb1, i0 = 31 - Math.clz32(lsb1);
      if (p === 1) return emit(-1, i0, vals[i0]);
      if (p === 2) { const i1 = 31 - Math.clz32(r1); emit(-1, i0, vals[i0]); return emit(-1, i1, 1 + vals[i1]); }
      if (p === 3) {
        const lsb2 = r1 & -r1, i1 = 31 - Math.clz32(lsb2), i2 = 31 - Math.clz32(r1 ^ lsb2);
        emit(-1, i0, vals[i0]);
        if (w === 2) return emit(-1, emit(i1, i2, vals[i2]), 2 + vals[i1] + vals[i2]);
        emit(-1, i1, 1 + vals[i1]);
        return emit(-1, i2, 3 + vals[i2]);
      }
      const cm = hasDup ? canon[m] : m, par = iPar[(cm << W_SHIFT) + w];
      const cAdd = par >> 6, lw = (par >> 3) & 7, rw = par & 7;
      const add = cm === m ? cAdd : remapMask(cAdd, cm, m), prev = m ^ add;
      emitItem(prev, lw);
      return emit(-1, emitBook(add, rw), PEN[lw] + PEN[rw] + sum[add]);
    }

    emitItem(full, bestW);
    return { total: bestK >> PK_BITS, peak: bestK & PK_MASK, finalWork: bestW, ops };
  }

  function solveBalancedFallback(vals) {
    const k = vals.length;
    let round = [{ id: -1, val: 0, work: 0 }].concat(vals.map((val, idx) => ({ id: idx, val, work: 0 })));
    const ops = [];
    let total = 0, peak = 0;
    while (round.length > 1) {
      const next = [];
      for (let i = 0; i < round.length; i += 2) {
        if (i + 1 >= round.length) { next.push(round[i]); continue; }
        let l = round[i], r = round[i + 1];
        if (r.id === -1 || (l.id !== -1 && r.val > l.val)) { const t = l; l = r; r = t; }
        const cost = penalty(l.work) + penalty(r.work) + r.val;
        total += cost;
        if (cost > peak) peak = cost;
        const outId = l.id === -1 ? -1 : k + ops.length;
        ops.push([l.id, r.id, cost]);
        next.push({ id: outId, val: l.val + r.val, work: (l.work > r.work ? l.work : r.work) + 1 });
      }
      round = next;
    }
    return { total, peak, finalWork: round[0].work, ops };
  }

  function solvePlanForValues(vals, noCache) {
    if (!Array.isArray(vals) || !vals.length) return { total: 0, peak: 0, finalWork: 0, ops: [] };
    let ok = true;
    for (let i = 0; i < vals.length; i++) {
      const v = vals[i];
      if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0 || Math.floor(v) !== v || (i > 0 && v > vals[i - 1])) { ok = false; break; }
    }
    const clean = ok ? vals : vals.filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 1).map(Math.floor).sort((a, b) => b - a);
    const k = clean.length;
    if (k === 0) return { total: 0, peak: 0, finalWork: 0, ops: [] };
    const cacheKey = noCache ? '' : clean.join(',');
    if (cacheKey && PLAN_CACHE.has(cacheKey)) return PLAN_CACHE.get(cacheKey);
    let plan = (k <= 12 && clean[0] <= 200)
      ? (solveExactUnderCap(clean, SURVIVAL_CAP) || solveExactUnderCap(clean, PK_MASK))
      : null;
    if (!plan) plan = solveBalancedFallback(clean);
    if (cacheKey) {
      if (PLAN_CACHE.size >= CACHE_LIMIT) PLAN_CACHE.delete(PLAN_CACHE.keys().next().value);
      PLAN_CACHE.set(cacheKey, plan);
    }
    return plan;
  }

  function solveOptimal(rawItemLabel, chosen, opts) {
    const isZh = opts && opts.lang ? /^zh/i.test(opts.lang)
      : (typeof document !== 'undefined' && /^zh/i.test(document.documentElement.lang || ''));
    const clean = sanitizeChosen(chosen, opts && opts.itemKey);
    const books = Object.keys(clean).map((k) => {
      const e = ENCHANTS[k], lvl = clean[k];
      return { key: k, lvl, val: e.mult * lvl, label: `${isZh ? e.zh : e.name} ${toRoman(lvl)}` };
    }).sort((a, b) => (b.val - a.val) || (a.key < b.key ? -1 : 1));
    const k = books.length;
    if (k === 0) return { steps: [], total: 0, peak: 0, finalWork: 0, safe: true };
    const plan = solvePlanForValues(books.map((b) => b.val), !!(opts && opts.noCache));
    const itemName = cleanItemLabel(rawItemLabel);
    const labelOf = (id) => (id === -1 ? itemName : id < k ? books[id].label : (isZh ? `合成书(${id - k + 1})` : `Book(${id - k + 1})`));
    const steps = plan.ops.map(([li, ri, cost]) => {
      const left = labelOf(li), right = labelOf(ri);
      return { left, right, cost, result: li === -1 ? `${left} (+${right})` : `[${left} + ${right}]` };
    });
    return { steps, total: plan.total, peak: plan.peak, finalWork: plan.finalWork, safe: plan.peak <= SURVIVAL_CAP };
  }

  const API = {
    ENCHANTS, ITEMS, PRESETS, SURVIVAL_CAP,
    penalty, toRoman, hasConflict, cleanItemLabel,
    sanitizeChosen, resolveSelection, solvePlanForValues, solveOptimal
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof globalThis !== 'undefined') globalThis.AnvilCalc = API;

  // Browser UI Controller (DocumentFragment + Event Delegation + XSS-safe textContent)
  if (typeof document === 'undefined') return;
  const $ = (id) => document.getElementById(id);
  const elItem = $('itemSelect'), elEnchGrid = $('enchGrid'), elSteps = $('stepsList');
  const elTotal = $('statTotal'), elPeak = $('statPeak'), elSafe = $('statSafe');
  if (!elItem || !elEnchGrid || !elSteps || !elTotal || !elPeak || !elSafe) return;

  const IS_ZH = /^zh/i.test(document.documentElement.lang || '');
  const mk = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  let currentItem = 'sword', renderedItem = '', selected = sanitizeChosen(PRESETS.god_sword.pick, 'sword');
  const rowRefs = Object.create(null);

  function syncGridState() {
    for (const k of ITEMS[currentItem].list) {
      const ref = rowRefs[k];
      if (!ref) continue;
      const on = hasOwn.call(selected, k);
      ref.row.classList.toggle('on', on);
      ref.cb.checked = on;
      if (ref.sel && on) ref.sel.value = String(selected[k]);
    }
  }

  function renderEnchants() {
    if (renderedItem === currentItem) { syncGridState(); return; }
    renderedItem = currentItem;
    for (const k of Object.keys(rowRefs)) delete rowRefs[k];
    const frag = document.createDocumentFragment();
    for (const k of ITEMS[currentItem].list) {
      const e = ENCHANTS[k], on = hasOwn.call(selected, k);
      const div = mk('div', on ? 'ench-item on' : 'ench-item');
      const lbl = mk('label'), cb = mk('input');
      cb.type = 'checkbox'; cb.checked = on; cb.dataset.k = k;
      lbl.append(cb, ' ' + (IS_ZH ? e.zh : e.name));
      div.appendChild(lbl);
      let sel = null;
      if (e.max > 1) {
        sel = mk('select'); sel.dataset.k = k;
        for (let lvl = 1; lvl <= e.max; lvl++) {
          const opt = mk('option', '', toRoman(lvl)); opt.value = String(lvl);
          sel.appendChild(opt);
        }
        sel.value = String(selected[k] || e.max);
        div.appendChild(sel);
      } else {
        div.appendChild(mk('span', 'ench-lv', 'I'));
      }
      rowRefs[k] = { row: div, cb, sel };
      frag.appendChild(div);
    }
    elEnchGrid.replaceChildren(frag);
  }

  function renderPlan() {
    const itemLbl = IS_ZH ? ITEMS[currentItem].zh : ITEMS[currentItem].label;
    const res = solveOptimal(itemLbl, selected, { lang: IS_ZH ? 'zh' : 'en', itemKey: currentItem });
    elTotal.textContent = IS_ZH ? `${res.total} 级` : `${res.total} Lvls`;
    elPeak.textContent = IS_ZH ? `${res.peak} 级` : `${res.peak} Lvls`;
    elPeak.className = elSafe.className = res.safe ? 'm-val' : 'm-val warn';
    elSafe.textContent = res.safe ? (IS_ZH ? '安全 (≤39级)' : 'SAFE (≤39)') : (IS_ZH ? '过于昂贵！' : 'TOO EXPENSIVE!');

    const frag = document.createDocumentFragment();
    if (!res.steps.length) {
      const li = mk('li', 'step-row');
      li.appendChild(mk('span', '', IS_ZH ? '请在左侧至少勾选 1 个附魔，立即计算最低经验合成顺序。' : 'Select at least 1 enchantment on the left to compute the cheapest anvil order.'));
      frag.appendChild(li);
    } else {
      res.steps.forEach((st, idx) => {
        const li = mk('li', 'step-row'), sp = mk('span');
        sp.append(mk('strong', '', IS_ZH ? `第 ${idx + 1} 步：` : `Step ${idx + 1}:`), IS_ZH ? ' 合成 ' : ' Combine ', mk('strong', '', st.left), ' + ', mk('strong', '', st.right));
        li.append(sp, mk('span', 'step-cost', `${st.cost} ${IS_ZH ? '级' : 'Levels'}`));
        frag.appendChild(li);
      });
    }
    elSteps.replaceChildren(frag);
  }

  elEnchGrid.addEventListener('change', (ev) => {
    const t = ev.target, k = t && t.dataset && t.dataset.k;
    if (!k || !hasOwn.call(ENCHANTS, k)) return;
    const ref = rowRefs[k];
    if (t.type === 'checkbox') {
      selected = resolveSelection(selected, k, ref && ref.sel ? parseInt(ref.sel.value, 10) : ENCHANTS[k].max, t.checked);
    } else if (t.tagName === 'SELECT') {
      selected = resolveSelection(selected, k, parseInt(t.value, 10), true);
    }
    syncGridState();
    renderPlan();
  });

  const itemFrag = document.createDocumentFragment();
  for (const [k] of ITEM_RAW) {
    const o = mk('option', '', IS_ZH ? ITEMS[k].zh : ITEMS[k].label); o.value = k;
    itemFrag.appendChild(o);
  }
  elItem.replaceChildren(itemFrag);
  elItem.addEventListener('change', () => {
    currentItem = hasOwn.call(ITEMS, elItem.value) ? elItem.value : 'sword';
    selected = Object.create(null);
    renderEnchants(); renderPlan();
  });

  document.querySelectorAll('[data-preset]').forEach((btn) => btn.addEventListener('click', () => {
    const p = PRESETS[btn.dataset.preset];
    if (!p) return;
    currentItem = p.item; elItem.value = currentItem;
    selected = sanitizeChosen(p.pick, currentItem);
    renderEnchants(); renderPlan();
  }));

  const q = new URLSearchParams(location.search), presetParam = q.get('preset'), itemParam = q.get('item');
  if (presetParam && hasOwn.call(PRESETS, presetParam)) {
    currentItem = PRESETS[presetParam].item; selected = sanitizeChosen(PRESETS[presetParam].pick, currentItem);
  } else if (itemParam && hasOwn.call(ITEMS, itemParam)) {
    currentItem = itemParam;
    const m = Object.values(PRESETS).find((p) => p.item === itemParam);
    selected = m ? sanitizeChosen(m.pick, currentItem) : Object.create(null);
  }
  elItem.value = currentItem;
  renderEnchants(); renderPlan();
})();
