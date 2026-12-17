// Modular UI Renderers for Realmwalker: City of Tides — Shattered Epochs
// Renders: Party/Equipment Menu, Chronicle & Alignment, Side-Quests, Chrono-Compass Epoch Map,
// Regional Shop (Weapons / Armor / Items / Sell), and Multi-Slot Save/Load + JSON Export/Import.

import {
  ARMORS,
  ASSETS,
  ELEMENTS,
  ENEMY_TEMPLATES,
  ITEMS,
  RELICS,
  SHOPS,
  SKILLS,
  WEAPONS,
} from './data.js';
import { CHAPTERS, SIDE_QUESTS, ZONES, ZONE_ORDER } from './story.js';
import {
  canUnlockTrueEnding,
  computeMemberStats,
  formatPlaytime,
  getCurrentChapter,
  getEquippedArmorCount,
  listSlotSummaries,
} from './rules.js';

function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function formatStatSummary(stats = {}) {
  const parts = [];
  if (stats.atk) parts.push(`ATK +${stats.atk}`);
  if (stats.mag) parts.push(`MAG +${stats.mag}`);
  if (stats.def) parts.push(`DEF +${stats.def}`);
  if (stats.mdef) parts.push(`MDEF +${stats.mdef}`);
  if (stats.spd) parts.push(`SPD +${stats.spd}`);
  if (stats.maxHp) parts.push(`HP +${stats.maxHp}`);
  if (stats.maxSp) parts.push(`SP +${stats.maxSp}`);
  return parts.join(' · ') || 'Balanced';
}

export function renderPartyMenuContent(gameState, tab) {
  if (tab === 'party') {
    return `
      <div class="menu-party-grid">
        ${gameState.party
          .map((m) => {
            const st = computeMemberStats(m);
            const w = m.weapon ? WEAPONS[m.weapon] : null;
            const ar = m.armor ? ARMORS[m.armor] : null;
            const rel = m.relic ? RELICS[m.relic] : null;
            return `
            <div class="menu-member-card">
              <div class="mm-top">
                <img src="${m.portrait}" alt="${esc(m.name)}" referrerpolicy="no-referrer" />
                <div>
                  <h3>${esc(m.name)}</h3>
                  <div class="mm-sub">${esc(m.title)} · ${esc(m.arcana)}</div>
                  <div class="mm-lvl mono">LV ${m.level} · EXP ${m.exp}/${m.nextExp}</div>
                </div>
              </div>
              <div class="mm-stats mono">
                <div><span>HP</span><strong>${m.hp}/${st.maxHp}</strong></div>
                <div><span>SP</span><strong>${m.sp}/${st.maxSp}</strong></div>
                <div><span>ATK</span><strong>${st.atk}</strong></div>
                <div><span>MAG</span><strong>${st.mag}</strong></div>
                <div><span>DEF</span><strong>${st.def}</strong></div>
                <div><span>MDEF</span><strong>${st.mdef}</strong></div>
                <div><span>SPD</span><strong>${st.spd}</strong></div>
              </div>
              <div class="mm-gear-summary">
                <div><span>Weapon:</span> <strong>${esc(w ? w.name : 'None')}</strong></div>
                <div><span>Armor:</span> <strong>${esc(ar ? ar.name : 'None')}</strong></div>
                <div><span>Relic:</span> <strong>${esc(rel ? rel.name : 'None')}</strong></div>
              </div>
              <div class="mm-skills">
                ${m.skills
                  .map((sid) => {
                    const sk = SKILLS[sid];
                    if (!sk) return '';
                    return `<div><strong>${esc(sk.name)}</strong> <span class="mono">(${sk.sp} SP · ${ELEMENTS[sk.element].short})</span></div>`;
                  })
                  .join('')}
              </div>
            </div>
          `;
          })
          .join('')}
      </div>
    `;
  }

  if (tab === 'equipment') {
    const ownedArmorIds = Object.keys(gameState.ownedArmors || {}).filter(
      (id) => (gameState.ownedArmors[id] || 0) > 0 && ARMORS[id],
    );
    return `
      <div class="equip-list">
        ${gameState.party
          .map((m) => {
            const st = computeMemberStats(m);
            const myWeapons = (gameState.unlockedWeapons || [])
              .map((wid) => WEAPONS[wid])
              .filter((w) => w && w.owner === m.id);
            const weaponOpts = myWeapons
              .map(
                (w) =>
                  `<option value="${w.id}" ${m.weapon === w.id ? 'selected' : ''}>${esc(w.name)} (${formatStatSummary(w.stats)})</option>`,
              )
              .join('');

            const armorOpts = [
              `<option value="">— No Armor —</option>`,
              ...ownedArmorIds.map((aid) => {
                const a = ARMORS[aid];
                const qty = gameState.ownedArmors[aid] || 0;
                return `<option value="${aid}" ${m.armor === aid ? 'selected' : ''}>${esc(a.name)} x${qty} (${formatStatSummary(a.stats)})</option>`;
              }),
            ].join('');

            const relicOpts = [
              `<option value="">— No Relic —</option>`,
              ...(gameState.unlockedRelics || []).map((rid) => {
                const r = RELICS[rid];
                if (!r) return '';
                return `<option value="${rid}" ${m.relic === rid ? 'selected' : ''}>${esc(r.name)} (${esc(r.role)})</option>`;
              }),
            ].join('');

            return `
            <div class="equip-hero-card">
              <div class="equip-hero-head">
                <div class="relic-hero">
                  <img src="${m.portrait}" alt="${esc(m.name)}" referrerpolicy="no-referrer" />
                  <div>
                    <strong>${esc(m.name)}</strong>
                    <div class="mm-sub mono">ATK ${st.atk} · MAG ${st.mag} · DEF ${st.def} · MDEF ${st.mdef} · SPD ${st.spd}</div>
                  </div>
                </div>
              </div>
              <div class="equip-controls">
                <label class="equip-field">
                  <span>Weapon</span>
                  <select class="relic-select" data-equip-weapon="${m.id}" aria-label="Weapon for ${esc(m.name)}">
                    ${weaponOpts}
                  </select>
                </label>
                <label class="equip-field">
                  <span>Armor</span>
                  <select class="relic-select" data-equip-armor="${m.id}" aria-label="Armor for ${esc(m.name)}">
                    ${armorOpts}
                  </select>
                </label>
                <label class="equip-field">
                  <span>Astral Relic</span>
                  <select class="relic-select" data-equip-relic="${m.id}" aria-label="Astral Relic for ${esc(m.name)}">
                    ${relicOpts}
                  </select>
                </label>
              </div>
            </div>
          `;
          })
          .join('')}
      </div>
    `;
  }

  if (tab === 'chronicle') {
    const ch = getCurrentChapter(gameState);
    const al = gameState.alignment || { dawn: 0, defiance: 0, synthesis: 0 };
    const choices = Object.entries(gameState.choices || {});
    const trueReady = canUnlockTrueEnding(gameState);
    const completedQuests = Object.values(gameState.quests || {}).filter((s) => s === 'completed').length;
    const superCount = (gameState.superbossesDefeated || []).length;

    return `
      <div class="chronicle-wrap">
        <div class="chronicle-banner">
          <div class="ow-kicker">${esc(ch.actTitle)} · ${esc(ch.era)} · ${esc(ch.estHours)}</div>
          <h3 class="chronicle-h3">${esc(ch.title)}</h3>
          <p class="modal-copy">${esc(ch.summary)}</p>
          <div class="chronicle-obj"><strong>Current Objective:</strong> ${esc(ch.objective)}</div>
        </div>

        <div class="chronicle-metrics mono">
          <div class="stat-tile"><span>Playtime</span><strong>${formatPlaytime(gameState.playtimeSec)}</strong></div>
          <div class="stat-tile"><span>World State</span><strong>${gameState.flags?.worldRuined ? 'World of Ruin' : 'World of Tides'}</strong></div>
          <div class="stat-tile"><span>Dawn / Defiance / Synth</span><strong>${al.dawn} / ${al.defiance} / ${al.synthesis}</strong></div>
          <div class="stat-tile"><span>True Ending Resonance</span><strong>${trueReady ? 'AWAKENED' : `${completedQuests} Quests · ${superCount}/3 Superbosses`}</strong></div>
        </div>

        <div class="chronicle-section">
          <h4 class="chronicle-subhead">Major Chronicle Choices Made</h4>
          ${
            choices.length
              ? `<div class="item-list">${choices
                  .map(
                    ([cid, c]) => `
                <div class="item-row">
                  <div>
                    <strong>${esc(c.label)}</strong>
                    <div class="mm-sub">Decision: ${esc(cid)} · Alignment: ${esc(String(c.alignment || '').toUpperCase())}</div>
                  </div>
                </div>
              `,
                  )
                  .join('')}</div>`
              : `<div class="mm-sub">No major branching oaths sworn yet. Speak with Archivist Maren in Tidebreak Harbor to begin your Chronicle.</div>`
          }
        </div>

        <div class="chronicle-section">
          <h4 class="chronicle-subhead">20-Hour Five-Act Campaign Arc</h4>
          <div class="item-list">
            ${CHAPTERS.map((c) => {
              const isCurrent = c.id === ch.id;
              return `
                <div class="item-row ${isCurrent ? 'row-highlight' : ''}">
                  <div>
                    <strong>${esc(c.title)}</strong>
                    <div class="mm-sub">${esc(c.actTitle)} · ${esc(c.era)}</div>
                  </div>
                  <span class="mono">${esc(c.estHours)}</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  if (tab === 'quests') {
    const superList = [
      { id: 'superboss_leviathan', name: 'Leviathan-Clockwork', loc: 'Bioluminescent Abyss (Act IV)' },
      { id: 'superboss_phantom', name: 'Zero-Hour Phantom', loc: 'Blossom Courtyard 400 A.T. (After Cataclysm)' },
      { id: 'superboss_omega', name: 'Omega-Pendulum', loc: 'Crimson Summit Hidden Altar (Act V)' },
    ];
    return `
      <div class="chronicle-wrap">
        <div class="chronicle-section">
          <h4 class="chronicle-subhead">Side-Quests &amp; Character Arcs</h4>
          <div class="item-list">
            ${Object.values(SIDE_QUESTS)
              .map((q) => {
                const status = gameState.quests?.[q.id] || 'available';
                const statusLabel =
                  status === 'completed'
                    ? 'COMPLETED'
                    : status === 'active'
                      ? 'ACTIVE'
                      : status === 'locked'
                        ? 'UNLOCKS ACT IV'
                        : 'AVAILABLE';
                return `
                <div class="item-row ${status === 'completed' ? 'row-done' : ''}">
                  <div>
                    <strong>${esc(q.title)}</strong>
                    <div class="mm-sub">${esc(q.giver)} · ${esc(q.objectiveText)}</div>
                    <div class="mm-sub">Reward: ${esc(q.rewardText)}</div>
                  </div>
                  <div class="quest-actions">
                    <span class="mono quest-status-${status}">${statusLabel}</span>
                    ${
                      status === 'available'
                        ? `<button type="button" class="btn-secondary btn-sm" data-accept-quest="${q.id}">Track</button>`
                        : ''
                    }
                  </div>
                </div>
              `;
              })
              .join('')}
          </div>
        </div>

        <div class="chronicle-section">
          <h4 class="chronicle-subhead">Secret Superboss Bounties (${(gameState.superbossesDefeated || []).length} / 3 Defeated)</h4>
          <div class="item-list">
            ${superList
              .map((sb) => {
                const beaten = (gameState.superbossesDefeated || []).includes(sb.id);
                return `
                <div class="item-row ${beaten ? 'row-done' : ''}">
                  <div>
                    <strong>${esc(sb.name)}</strong>
                    <div class="mm-sub">${esc(sb.loc)}</div>
                  </div>
                  <span class="mono">${beaten ? 'SLAIN' : 'UNDISCOVERED / ACTIVE'}</span>
                </div>
              `;
              })
              .join('')}
          </div>
        </div>
      </div>
    `;
  }

  if (tab === 'map') {
    const discovered = gameState.discoveredZones || ['harbor'];
    const isRuined = Boolean(gameState.flags?.worldRuined);
    return `
      <div class="chronicle-wrap">
        <div class="chronicle-banner">
          <div class="ow-kicker">${isRuined ? 'WORLD OF SHATTERED HOURS · ACT IV–V' : 'WORLD OF BALANCE · ACT I–III'}</div>
          <p class="modal-copy">
            Chrono-Compass Fast Travel: Open the full illustrated Atlas of Epochs to inspect all 9 regions, adjust the Chrono-Dial time of day, and compare World of Balance vs. World of Ruin.
          </p>
          <div>
            <button type="button" class="btn-primary btn-sm" data-open-worldmap="1">Open Interactive World Map [G]</button>
          </div>
        </div>
        <div class="item-list">
          ${ZONE_ORDER.map((zid) => {
            const z = ZONES[zid];
            const isHere = gameState.zoneId === zid;
            const canWarp = discovered.includes(zid) || isRuined;
            return `
              <div class="item-row ${isHere ? 'row-highlight' : ''}">
                <div>
                  <strong>Act ${z.act} · ${esc(z.name)}</strong>
                  <div class="mm-sub">${esc(z.era)} · ${esc(z.kicker)}</div>
                </div>
                ${
                  isHere
                    ? `<span class="mono">CURRENT</span>`
                    : canWarp
                      ? `<button type="button" class="btn-primary btn-sm" data-travel-zone="${zid}">Warp Here</button>`
                      : `<span class="mono muted-lbl">LOCKED</span>`
                }
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  if (tab === 'items') {
    const owned = Object.values(ITEMS).filter((it) => (gameState.inventory[it.id] || 0) > 0);
    return `
      <div class="item-list">
        ${
          owned.length
            ? owned
                .map(
                  (it) => `
              <div class="item-row">
                <div>
                  <strong>${esc(it.name)}</strong>
                  <div class="mm-sub">${esc(it.desc)}</div>
                </div>
                <span class="mono">x${gameState.inventory[it.id]}</span>
              </div>
            `,
                )
                .join('')
            : `<div class="mm-sub">Satchel is empty. Visit a regional Forge or Armory to stock up.</div>`
        }
      </div>
    `;
  }

  // Bestiary tab
  return `
    <div class="item-list">
      ${Object.values(ENEMY_TEMPLATES)
        .map((e) => {
          const known = gameState.knownWeaknesses?.[e.id] || [];
          const weaks = e.weak
            .map((w) => (known.includes(w) ? ELEMENTS[w].label : '?'))
            .join(' / ');
          const tag = e.isSuperboss ? 'SECRET SUPERBOSS' : e.isFinalBoss ? 'FINAL BOSS' : e.isBoss ? 'BOSS' : 'FOE';
          const thumb = ASSETS.monsterSprites?.[e.kind];
          return `
          <div class="item-row">
            <div class="bestiary-head">
              ${thumb ? `<img class="bestiary-thumb" src="${thumb}" alt="${esc(e.name)}" referrerpolicy="no-referrer" />` : ''}
              <div>
                <strong>${esc(e.name)}</strong>
                <div class="mm-sub">${tag} · HP ${e.maxHp} · Weaknesses: ${esc(weaks)}</div>
              </div>
            </div>
            <span class="mono">${e.exp} EXP · ${e.gil} G</span>
          </div>
        `;
        })
        .join('')}
    </div>
  `;
}

// =========================================================================
// SHOP MODAL RENDERER (Buy Weapons, Buy Armor, Buy Items, Sell Gear)
// =========================================================================
export function renderShopModalContent(gameState, shopId, shopTab) {
  const shop = SHOPS[shopId] || SHOPS.harbor_forge;
  let bodyHtml = '';

  if (shopTab === 'weapons') {
    bodyHtml = shop.weapons
      .map((wid) => {
        const w = WEAPONS[wid];
        if (!w) return '';
        const owned = (gameState.unlockedWeapons || []).includes(wid);
        const ownerMember = gameState.party.find((m) => m.id === w.owner);
        const affordable = gameState.gil >= w.price;
        return `
          <div class="item-row">
            <div>
              <strong>${esc(w.name)}</strong>
              <div class="mm-sub">${esc(ownerMember?.name || w.owner)} · Tier ${w.tier} · ${formatStatSummary(w.stats)}</div>
              <div class="mm-sub">${esc(w.desc)}</div>
            </div>
            <button
              type="button"
              class="btn-primary btn-sm"
              data-buy-kind="weapon"
              data-buy-id="${w.id}"
              ${owned || !affordable ? 'disabled' : ''}
            >
              ${owned ? 'Owned' : `Buy · ${w.price} G`}
            </button>
          </div>
        `;
      })
      .join('');
  } else if (shopTab === 'armors') {
    bodyHtml = shop.armors
      .map((aid) => {
        const a = ARMORS[aid];
        if (!a) return '';
        const qty = gameState.ownedArmors?.[aid] || 0;
        const affordable = gameState.gil >= a.price;
        return `
          <div class="item-row">
            <div>
              <strong>${esc(a.name)}</strong>
              <div class="mm-sub">Tier ${a.tier} · Owned: ${qty} · ${formatStatSummary(a.stats)}</div>
              <div class="mm-sub">${esc(a.desc)}</div>
            </div>
            <button
              type="button"
              class="btn-primary btn-sm"
              data-buy-kind="armor"
              data-buy-id="${a.id}"
              ${!affordable ? 'disabled' : ''}
            >
              Buy · ${a.price} G
            </button>
          </div>
        `;
      })
      .join('');
  } else if (shopTab === 'items') {
    bodyHtml = shop.items
      .map((iid) => {
        const it = ITEMS[iid];
        if (!it) return '';
        const qty = gameState.inventory?.[iid] || 0;
        const affordable = gameState.gil >= it.price;
        return `
          <div class="item-row">
            <div>
              <strong>${esc(it.name)}</strong>
              <div class="mm-sub">In Satchel: ${qty} · ${esc(it.desc)}</div>
            </div>
            <button
              type="button"
              class="btn-primary btn-sm"
              data-buy-kind="item"
              data-buy-id="${it.id}"
              ${!affordable ? 'disabled' : ''}
            >
              Buy · ${it.price} G
            </button>
          </div>
        `;
      })
      .join('');
  } else {
    // Sell spare weapons & armors
    const spareWeapons = (gameState.unlockedWeapons || [])
      .map((id) => WEAPONS[id])
      .filter((w) => w && !gameState.party.some((m) => m.weapon === w.id));
    const spareArmors = Object.entries(gameState.ownedArmors || {})
      .filter(([id, qty]) => ARMORS[id] && qty > getEquippedArmorCount(gameState, id))
      .map(([id, qty]) => ({ armor: ARMORS[id], spare: qty - getEquippedArmorCount(gameState, id) }));

    const rows = [
      ...spareWeapons.map((w) => {
        const refund = Math.max(10, Math.floor(w.price * 0.5));
        return `
          <div class="item-row">
            <div>
              <strong>${esc(w.name)}</strong>
              <div class="mm-sub">Unequipped Weapon · ${formatStatSummary(w.stats)}</div>
            </div>
            <button type="button" class="btn-secondary btn-sm" data-sell-kind="weapon" data-sell-id="${w.id}">
              Sell · +${refund} G
            </button>
          </div>
        `;
      }),
      ...spareArmors.map(({ armor, spare }) => {
        const refund = Math.max(10, Math.floor(armor.price * 0.5));
        return `
          <div class="item-row">
            <div>
              <strong>${esc(armor.name)}</strong>
              <div class="mm-sub">${spare} Unequipped Copy · ${formatStatSummary(armor.stats)}</div>
            </div>
            <button type="button" class="btn-secondary btn-sm" data-sell-kind="armor" data-sell-id="${armor.id}">
              Sell · +${refund} G
            </button>
          </div>
        `;
      }),
    ];
    bodyHtml = rows.length
      ? rows.join('')
      : `<div class="mm-sub">No unequipped weapons or armors to sell right now.</div>`;
  }

  return {
    title: shop.name,
    keeper: shop.keeper,
    portrait: ASSETS.portraits[shop.portrait] || ASSETS.portraits.garrick,
    greeting: shop.greeting,
    bodyHtml: `<div class="item-list">${bodyHtml}</div>`,
  };
}

// =========================================================================
// MULTI-SLOT SAVE / LOAD + JSON EXPORT / IMPORT RENDERER
// =========================================================================
export function renderSaveSlotsHtml(storage, allowSaving) {
  const slots = listSlotSummaries(storage);
  return `
    <div class="item-list">
      ${slots
        .map((s) => {
          const zName = s.meta?.zoneId && ZONES[s.meta.zoneId] ? ZONES[s.meta.zoneId].name : 'Empty Slot';
          const dateStr = s.savedAt ? new Date(s.savedAt).toLocaleString() : '';
          const metaLine = s.empty
            ? 'No adventure recorded in this slot.'
            : `Act ${s.meta.act} · ${esc(zName)} · LV ${s.meta.level} · ${s.meta.gil} G · ${formatPlaytime(s.meta.playtimeSec)} · ${esc(dateStr)}`;
          const canSaveHere = allowSaving && s.slotId !== 'autosave';
          return `
            <div class="item-row">
              <div>
                <strong>${esc(s.label)}</strong>
                <div class="mm-sub mono">${metaLine}</div>
              </div>
              <div class="slot-actions">
                ${
                  canSaveHere
                    ? `<button type="button" class="btn-primary btn-sm" data-save-slot="${s.slotId}">Save</button>`
                    : ''
                }
                ${
                  !s.empty
                    ? `<button type="button" class="btn-secondary btn-sm" data-load-slot="${s.slotId}">Load</button>
                       <button type="button" class="btn-secondary btn-sm" data-delete-slot="${s.slotId}" aria-label="Delete ${esc(s.label)}">Delete</button>`
                    : ''
                }
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}
