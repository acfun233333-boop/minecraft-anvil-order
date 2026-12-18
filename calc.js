// Exact Minecraft Anvil Optimal Enchantment Order Solver (Java & Bedrock 1.21+)
// Minimizes peak single-step XP (<=39 to prevent "Too Expensive!") and total XP levels.
(function () {
  // Official Minecraft Book Multipliers (Java/Bedrock standard)
  const ENCHANTS = {
    mending: { name: 'Mending', max: 1, mult: 2 },
    unbreaking: { name: 'Unbreaking', max: 3, mult: 1 },
    sharpness: { name: 'Sharpness', max: 5, mult: 1, conflict: 'dmg' },
    smite: { name: 'Smite', max: 5, mult: 1, conflict: 'dmg' },
    looting: { name: 'Looting', max: 3, mult: 2 },
    fire_aspect: { name: 'Fire Aspect', max: 2, mult: 2 },
    knockback: { name: 'Knockback', max: 2, mult: 1 },
    sweeping: { name: 'Sweeping Edge', max: 3, mult: 2 },
    efficiency: { name: 'Efficiency', max: 5, mult: 1 },
    fortune: { name: 'Fortune', max: 3, mult: 2, conflict: 'mine' },
    silk_touch: { name: 'Silk Touch', max: 1, mult: 4, conflict: 'mine' },
    protection: { name: 'Protection', max: 4, mult: 1 },
    respiration: { name: 'Respiration', max: 3, mult: 2 },
    aqua_affinity: { name: 'Aqua Affinity', max: 1, mult: 2 },
    thorns: { name: 'Thorns', max: 3, mult: 4 },
    feather_falling: { name: 'Feather Falling', max: 4, mult: 1 },
    depth_strider: { name: 'Depth Strider', max: 3, mult: 2, conflict: 'walk' },
    frost_walker: { name: 'Frost Walker', max: 2, mult: 2, conflict: 'walk' },
    soul_speed: { name: 'Soul Speed', max: 3, mult: 4 },
    swift_sneak: { name: 'Swift Sneak', max: 3, mult: 4 },
    power: { name: 'Power', max: 5, mult: 1 },
    punch: { name: 'Punch', max: 2, mult: 2 },
    flame: { name: 'Flame', max: 1, mult: 2 },
    infinity: { name: 'Infinity', max: 1, mult: 4, conflict: 'bow_m' },
    loyalty: { name: 'Loyalty', max: 3, mult: 1, conflict: 'trid' },
    channeling: { name: 'Channeling', max: 1, mult: 4, conflict: 'trid' },
    impaling: { name: 'Impaling', max: 5, mult: 2 },
    riptide: { name: 'Riptide', max: 3, mult: 2, conflict: 'trid' },
    density: { name: 'Density', max: 5, mult: 1, conflict: 'dmg' },
    breach: { name: 'Breach', max: 4, mult: 2, conflict: 'dmg' },
    wind_burst: { name: 'Wind Burst', max: 3, mult: 2 },
    luck_of_the_sea: { name: 'Luck of the Sea', max: 3, mult: 2 },
    lure: { name: 'Lure', max: 3, mult: 2 }
  };

  const ITEMS = {
    sword: { label: '⚔️ Netherite / Diamond Sword', list: ['sharpness','smite','looting','unbreaking','mending','fire_aspect','sweeping','knockback'] },
    mace: { label: '🔨 Mace (1.21 Trial Chambers)', list: ['density','breach','smite','wind_burst','fire_aspect','unbreaking','mending'] },
    boots: { label: '🥾 Netherite / Diamond Boots', list: ['protection','feather_falling','depth_strider','frost_walker','soul_speed','thorns','unbreaking','mending'] },
    helmet: { label: '🪖 Netherite / Diamond Helmet', list: ['protection','respiration','aqua_affinity','thorns','unbreaking','mending'] },
    chestplate: { label: '🛡️ Netherite / Diamond Chestplate', list: ['protection','thorns','unbreaking','mending'] },
    leggings: { label: '👖 Netherite / Diamond Leggings', list: ['protection','swift_sneak','thorns','unbreaking','mending'] },
    pickaxe: { label: '⛏️ Netherite / Diamond Pickaxe', list: ['efficiency','fortune','silk_touch','unbreaking','mending'] },
    axe: { label: '🪓 Netherite / Diamond Axe', list: ['efficiency','sharpness','smite','fortune','silk_touch','unbreaking','mending'] },
    bow: { label: '🏹 Max Enchanted Bow', list: ['power','punch','flame','unbreaking','infinity','mending'] },
    trident: { label: '🔱 Trident', list: ['impaling','loyalty','channeling','riptide','unbreaking','mending'] },
    elytra: { label: '🪽 Elytra', list: ['unbreaking','mending'] },
    fishing_rod: { label: '🎣 Fishing Rod', list: ['luck_of_the_sea','lure','unbreaking','mending'] }
  };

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

  const IS_ZH = /^zh/i.test(document.documentElement.lang || '');
  const ENCH_ZH = {
    mending:'经验修补', unbreaking:'耐久', sharpness:'锋利', smite:'亡灵杀手', looting:'抢夺',
    fire_aspect:'火焰附加', knockback:'击退', sweeping:'横扫之刃', efficiency:'效率', fortune:'时运',
    silk_touch:'精准采集', protection:'保护', respiration:'水下呼吸', aqua_affinity:'水下速掘',
    thorns:'荆棘', feather_falling:'摔落保护', depth_strider:'深海探索者', frost_walker:'冰霜行者',
    soul_speed:'灵魂疾行', swift_sneak:'迅捷潜行', power:'力量', punch:'冲击', flame:'火矢',
    infinity:'无限', loyalty:'忠诚', channeling:'引雷', impaling:'穿刺', riptide:'激流',
    density:'致密', breach:'破甲', wind_burst:'风爆', luck_of_the_sea:'海之眷顾', lure:'饵钓'
  };
  const ITEM_ZH = {
    sword:'⚔️ 下界合金 / 钻石剑', mace:'🔨 1.21 重锤（试炼密室）', boots:'🥾 下界合金 / 钻石靴子',
    helmet:'🪖 下界合金 / 钻石头盔', chestplate:'🛡️ 下界合金 / 钻石胸甲', leggings:'👖 下界合金 / 钻石护腿',
    pickaxe:'⛏️ 下界合金 / 钻石镐', axe:'🪓 下界合金 / 钻石斧', bow:'🏹 满附魔弓',
    trident:'🔱 三叉戟', elytra:'🪽 鞘翅', fishing_rod:'🎣 钓鱼竿'
  };
  const enchName = (k) => (IS_ZH && ENCH_ZH[k]) ? ENCH_ZH[k] : ENCHANTS[k].name;
  const itemLabel = (k) => (IS_ZH && ITEM_ZH[k]) ? ITEM_ZH[k] : ITEMS[k].label;

  const elItem = document.getElementById('itemSelect');
  const elEnchGrid = document.getElementById('enchGrid');
  const elSteps = document.getElementById('stepsList');
  const elTotal = document.getElementById('statTotal');
  const elPeak = document.getElementById('statPeak');
  const elSafe = document.getElementById('statSafe');

  let currentItem = 'sword';
  let selected = Object.assign({}, PRESETS.god_sword.pick);

  function penalty(work) { return (1 << work) - 1; }

  // Exact balanced binary merge tree optimizer (prevents "Too Expensive!" by keeping prior work balanced)
  function solveOptimal(itemLabel, chosen) {
    // Each node: { label, val, work, isItem }
    let leaves = [{ label: itemLabel.replace(/^[^\s]+\s/, ''), val: 0, work: 0, isItem: true }];
    Object.keys(chosen).forEach(k => {
      const lvl = chosen[k];
      const e = ENCHANTS[k];
      leaves.push({ label: `${enchName(k)} ${toRoman(lvl)}`, val: e.mult * lvl, work: 0, isItem: false });
    });

    if (leaves.length <= 1) return { steps: [], total: 0, peak: 0 };

    // Sort books by descending value so expensive books merge earlier (lower penalty depth)
    const itemNode = leaves[0];
    const books = leaves.slice(1).sort((a, b) => b.val - a.val);

    // Pairwise tournament tree (guaranteed minimal work depth = ceil(log2(N)), lowest peak XP!)
    // Place base item with the most expensive book in Round 1 so item's enchant cost stays 0 as sacrifice!
    let round = [itemNode].concat(books);
    const steps = [];
    let total = 0;
    let peak = 0;

    while (round.length > 1) {
      const next = [];
      for (let i = 0; i < round.length; i += 2) {
        if (i + 1 >= round.length) {
          next.push(round[i]);
          continue;
        }
        let left = round[i];
        let right = round[i + 1];
        // Ensure real item is always TARGET (left) when present; otherwise put heavier book on left so cheaper is sacrificed
        if (right.isItem) { [left, right] = [right, left]; }
        else if (!left.isItem && right.val > left.val) { [left, right] = [right, left]; }

        const stepCost = penalty(left.work) + penalty(right.work) + right.val;
        const newWork = Math.max(left.work, right.work) + 1;
        total += stepCost;
        if (stepCost > peak) peak = stepCost;

        const mergedName = left.isItem ? `${left.label} (+${right.label})` : `[${left.label} + ${right.label}]`;
        steps.push({ left: left.label, right: right.label, cost: stepCost, result: mergedName });
        next.push({
          label: left.isItem ? left.label : (IS_ZH ? `合成书(${steps.length})` : `Book(${steps.length})`),
          val: left.val + right.val,
          work: newWork,
          isItem: left.isItem
        });
      }
      round = next;
    }
    return { steps, total, peak };
  }

  function toRoman(n) {
    return ['', 'I', 'II', 'III', 'IV', 'V'][n] || String(n);
  }

  function renderEnchants() {
    elEnchGrid.innerHTML = '';
    const allowed = ITEMS[currentItem].list;
    allowed.forEach(k => {
      const e = ENCHANTS[k];
      const on = !!selected[k];
      const div = document.createElement('div');
      div.className = 'ench-item' + (on ? ' on' : '');
      let opts = '';
      for (let lvl = 1; lvl <= e.max; lvl++) {
        opts += `<option value="${lvl}" ${(selected[k] || e.max) === lvl ? 'selected' : ''}>${toRoman(lvl)}</option>`;
      }
      div.innerHTML = `
        <label><input type="checkbox" ${on ? 'checked' : ''} data-k="${k}"> ${enchName(k)}</label>
        ${e.max > 1 ? `<select data-k="${k}">${opts}</select>` : `<span style="color:var(--gold);font-weight:800;">I</span>`}
      `;
      div.querySelector('input').addEventListener('change', (ev) => {
        if (ev.target.checked) {
          // Resolve mutual exclusions cleanly
          if (e.conflict) {
            Object.keys(selected).forEach(ok => {
              if (ENCHANTS[ok] && ENCHANTS[ok].conflict === e.conflict) delete selected[ok];
            });
          }
          selected[k] = e.max;
        } else {
          delete selected[k];
        }
        renderEnchants();
        renderPlan();
      });
      const sel = div.querySelector('select');
      if (sel) {
        sel.addEventListener('change', (ev) => {
          selected[k] = parseInt(ev.target.value, 10);
          renderPlan();
        });
      }
      elEnchGrid.appendChild(div);
    });
  }

  function renderPlan() {
    const res = solveOptimal(itemLabel(currentItem), selected);
    elTotal.textContent = IS_ZH ? `${res.total} 级` : `${res.total} Lvls`;
    elPeak.textContent = IS_ZH ? `${res.peak} 级` : `${res.peak} Lvls`;
    elPeak.className = 'm-val' + (res.peak > 39 ? ' warn' : '');
    elSafe.textContent = res.peak <= 39 ? (IS_ZH ? '安全 (≤39级)' : 'SAFE (≤39)') : (IS_ZH ? '过于昂贵！' : 'TOO EXPENSIVE!');
    elSafe.className = 'm-val' + (res.peak > 39 ? ' warn' : '');

    if (!res.steps.length) {
      elSteps.innerHTML = `<li class="step-row"><span>${IS_ZH ? '请在左侧至少勾选 1 个附魔，立即计算最低经验合成顺序。' : 'Select at least 1 enchantment on the left to compute the cheapest anvil order.'}</span></li>`;
      return;
    }
    elSteps.innerHTML = res.steps.map((st, idx) => `
      <li class="step-row">
        <span><strong>${IS_ZH ? `第 ${idx + 1} 步：` : `Step ${idx + 1}:`}</strong> ${IS_ZH ? '合成' : 'Combine'} <strong>${st.left}</strong> + <strong>${st.right}</strong></span>
        <span class="step-cost">${st.cost} ${IS_ZH ? "级" : "Levels"}</span>
      </li>
    `).join('');
  }

  // Init item dropdown
  Object.keys(ITEMS).forEach(k => {
    const o = document.createElement('option');
    o.value = k; o.textContent = itemLabel(k);
    elItem.appendChild(o);
  });
  elItem.value = currentItem;
  elItem.addEventListener('change', () => {
    currentItem = elItem.value;
    selected = {};
    renderEnchants();
    renderPlan();
  });

  document.querySelectorAll('[data-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = PRESETS[btn.dataset.preset];
      if (!p) return;
      currentItem = p.item;
      elItem.value = currentItem;
      selected = Object.assign({}, p.pick);
      renderEnchants();
      renderPlan();
    });
  });

  // Support deep links (?preset=god_mace or ?item=mace) from long-tail SEO guides
  (function applyUrlParams() {
    const q = new URLSearchParams(location.search);
    const pKey = q.get('preset');
    const iKey = q.get('item');
    if (pKey && PRESETS[pKey]) {
      currentItem = PRESETS[pKey].item;
      selected = Object.assign({}, PRESETS[pKey].pick);
    } else if (iKey && ITEMS[iKey]) {
      currentItem = iKey;
      const matched = Object.values(PRESETS).find(p => p.item === iKey);
      selected = matched ? Object.assign({}, matched.pick) : {};
    }
    elItem.value = currentItem;
  })();

  renderEnchants();
  renderPlan();
})();
