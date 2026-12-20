/**
 * A working model of SillyTavern's World Info scan.
 *
 * The holder's claim is "a dropout can no longer evict the lore block". Asserting
 * that we emitted WORLDINFO_FORCE_ACTIVATE would only prove we called a function;
 * proving the claim needs something that actually drops entries when the scan
 * misses and puts them back when they are forced. So this mirrors the parts of
 * `checkWorldInfo` the holder depends on, each cited (CLAUDE.md §3.11):
 *
 *   :4905  `getSortedEntries` hands the scan a `structuredClone` of the book,
 *          so a held entry is always a *copy* and never the book's own object
 *   :4875  scan order is `sortFn` — `(a, b) => b.order - a.order`, one key
 *   :4998  `allActivatedEntries` is a Map keyed `${world}.${uid}`
 *   :5063  an entry already activated this generation is skipped
 *   :5137  external activations are consulted *before* the keyword match
 *   :5139  ...and the entry added is **ours**, substituted for the book's own
 *   :5244  a pass keeps scan order, so a forced entry walks the budget in the book's
 *          order like any other
 *   :5255  one entry per inclusion group, before any of them counts as activated
 *   :5304  an entry that takes the running count to the budget is left out, and so is
 *          everything after it, unless it ignores the budget
 *   :5318  survivors go into `allActivatedEntries`
 *   :5418  WORLDINFO_SCAN_DONE after every pass, with the live Map, dry runs included
 *   :5446  prompt order is `sortFn` again, ties keeping activation order...
 *   :5457  ...then `unshift`ed, so the lowest `order` prints first, in outlets
 *          too (:5497)
 *   :5518  `resetExternalEffects()` — forcing lasts exactly one generation
 *   :910   WORLD_INFO_ACTIVATED fires only when non-empty and not a dry run, in
 *          *activation* order (:911), not the order the entries print in
 *   :1032  a forced entry missing `world` or `uid` is ignored
 *   :1035  external activations are keyed `${world}.${uid}`
 *
 * Recursion is modelled the way D-0022 measured it: activated content re-enters
 * the scan buffer, so a small seed cascades to a fixed point. That is what makes
 * a dropout possible at all — miss the seed and the whole closure is lost.
 *
 * Deliberately *not* modelled: probability, group scoring (off by default,
 * :92), sticky and cooldown, timed effects. Every one is either inert on the books we have
 * (`sticky`/`cooldown` are null on all 31 of Esin's entries) or orthogonal to
 * membership, and a mock that guesses at them would be worse than one that says
 * it does not.
 */

/** public/scripts/world-info.js:98 */
const sortFn = (a, b) => b.order - a.order;

/**
 * `filterByInclusionGroups` (public/scripts/world-info.js:5631-5718), without timed
 * effects or scoring. Removes the losers from `newEntries` in place, as ST does.
 */
export function filterByInclusionGroups(newEntries, activated, random) {
  const groups = {};
  for (const entry of newEntries) {
    for (const name of (entry.group ?? "").split(/,\s*/).filter(Boolean)) {
      (groups[name] ??= []).push(entry); // :5634-5642
    }
  }

  const keepOnly = (group, chosen) => {
    for (const entry of group) {
      if (entry !== chosen) newEntries.splice(newEntries.indexOf(entry), 1); // :5649-5659
    }
  };

  for (const [name, group] of Object.entries(groups)) {
    if ([...activated.values()].some((entry) => entry.group === name)) {
      keepOnly(group, null); // :5674-5679
      continue;
    }
    if (group.length <= 1) continue; // :5681

    const priority = group.filter((entry) => entry.groupOverride).sort(sortFn); // :5687
    if (priority.length) {
      keepOnly(group, priority[0]);
      continue;
    }

    const total = group.reduce((sum, entry) => sum + (entry.groupWeight ?? 100), 0); // :5695
    const roll = random() * total;
    let running = 0;
    const winner = group.find((entry) => roll <= (running += entry.groupWeight ?? 100)); // :5700
    if (winner) keepOnly(group, winner);
  }
}

/**
 * @param {{book: Array<object>, eventSource: object, eventTypes: object,
 *          recursive?: boolean, interceptors?: Array<Function>,
 *          random?: () => number, budget?: number}} options `random` decides the group
 *          rolls; `budget` is in tokens, at the mock context's four characters each.
 */
export function createWorldInfoEngine({
  book,
  eventSource,
  eventTypes,
  recursive = true,
  interceptors = [],
  random = Math.random,
  budget = Infinity,
}) {
  /** WorldInfoBuffer.externalActivations — world-info.js:213 */
  const externalActivations = new Map();

  eventSource.on(eventTypes.WORLDINFO_FORCE_ACTIVATE, (entries) => {
    for (const entry of entries ?? []) {
      // :1032 — both fields or the entry is dropped with a console error.
      if (!Object.hasOwn(entry, "world") || !Object.hasOwn(entry, "uid")) continue;
      externalActivations.set(`${entry.world}.${entry.uid}`, entry); // :1035
    }
  });

  /**
   * One generation, in ST's order: interceptors (script.js:4768, skipped on a
   * dry run at :4766) and then the scan (:4839).
   *
   * @param {{window: string, dryRun?: boolean, type?: string}} options
   *        `window` is the scan buffer — the last `world_info_depth` messages.
   * @returns {Promise<{entries: Array<object>, block: string}>}
   */
  async function generate({ window = "", dryRun = false, type = undefined } = {}) {
    if (!dryRun) {
      for (const intercept of interceptors) {
        await intercept([], 4096, () => {}, type);
      }
    }

    // :4905 — the scan works on a deep clone, which is why a held entry
    // goes stale when the book is edited: nothing links the two objects.
    const sorted = structuredClone(book).sort(sortFn); // :4875
    const activated = new Map(); // :4998
    let buffer = window;
    let scanned = "";
    let overflowed = false;

    for (let next = true; next;) {
      const activatedNow = new Set();

      for (const entry of sorted) {
        const key = `${entry.world}.${entry.uid}`;
        if (activated.has(key)) continue; // :5063

        const external = externalActivations.get(key); // :5137
        if (external) {
          activatedNow.add(external); // :5139 — ours, not the book's
          continue;
        }

        if (entry.key.some((k) => buffer.toLowerCase().includes(k.toLowerCase()))) {
          activatedNow.add(entry);
        }
      }

      const newEntries = [...activatedNow]; // :5244 — scan order, forced entries included

      filterByInclusionGroups(newEntries, activated, random); // :5255

      let newContent = "";
      for (const entry of newEntries) {
        if (overflowed && !entry.ignoreBudget) continue;
        newContent += `${entry.content}\n`; // :5302
        if (!entry.ignoreBudget && Math.ceil((scanned + newContent).length / 4) >= budget) {
          overflowed = true; // :5304
          continue;
        }
        activated.set(`${entry.world}.${entry.uid}`, entry); // :5318
      }

      // :5340 — a pass whose matches all lost their group adds nothing to recurse on.
      next = recursive && !overflowed && newEntries.length > 0;
      if (next) {
        const text = newEntries.map((entry) => entry.content).join("\n");
        buffer += `\n${text}`;
        scanned = `${text}\n${scanned}`;
      }

      // :5418 — after every pass, the last included, with the live Map and budget.
      await eventSource.emit(eventTypes.WORLDINFO_SCAN_DONE, {
        state: { next: next ? 2 : 0 },
        activated: { entries: activated },
        budget: { current: budget, overflowed },
      });
    }

    externalActivations.clear(); // :5518

    const entries = [];
    for (const entry of [...activated.values()].sort(sortFn)) entries.unshift(entry); // :5457, :5497
    const block = entries.map((entry) => entry.content).join("\n");

    if (!dryRun && activated.size > 0) {
      await eventSource.emit(eventTypes.WORLD_INFO_ACTIVATED, [...activated.values()]); // :910
    }

    return { entries, block };
  }

  return { generate };
}

/**
 * A synthetic lorebook, real in shape (CLAUDE.md §3.13).
 *
 * Mirrors Esin Nasser's book as it stands after the D-0022 `order` fix: entries
 * all at `position: 1`, distinct descending `order`, `probability: 100`,
 * `sticky`/`cooldown` null, `outletName` empty. Content and keys are invented.
 *
 * The reference graph is the point. Only `hearth` is reachable from ordinary
 * chat text; everything else is reached by recursion from it, so a scan window
 * that fails to mention it activates *nothing at all* — which is the turn-4
 * dropout D-0023 measured, reproduced here rather than asserted.
 */
export function makeBook(world = "Wren's Lorebook") {
  const spec = [
    ["hearth", ["hearth"], "The hearth at Calder Row never goes out. Ferris keeps it.", 999],
    ["ferris", ["Ferris"], "Ferris tends the hearth and owes a debt to the Weft.", 998],
    ["weft", ["Weft"], "The Weft is the cartel that owns Calder Row and the salt road.", 997],
    ["saltroad", ["salt road"], "The salt road runs from Calder Row to the Ashen Gate.", 996],
    ["ashengate", ["Ashen Gate"], "The Ashen Gate is sealed each dusk by the Orrery.", 995],
    ["orrery", ["Orrery"], "The Orrery is a brass machine that counts the tides.", 994],
  ];

  return spec.map(([name, key, content, order], index) => ({
    uid: index + 1,
    world,
    key,
    keysecondary: [],
    comment: name,
    content,
    constant: false,
    selective: false,
    order,
    position: 1,
    displayIndex: index,
    disable: false,
    probability: 100,
    useProbability: true,
    depth: 4,
    role: 0,
    sticky: null,
    cooldown: null,
    delay: null,
    excludeRecursion: false,
    preventRecursion: false,
    delayUntilRecursion: false,
    outletName: "",
    group: "",
    groupOverride: false,
    groupWeight: 100,
    // public/scripts/world-info.js:5912 — `extensions.ignore_budget ?? false`.
    ignoreBudget: false,
    decorators: [],
  }));
}

/**
 * The part of `/scripts/world-info.js` the reserves import: the entry list and
 * the two budget settings.
 *
 * `world_info_budget` and `world_info_budget_cap` are `export let`
 * (public/scripts/world-info.js:83, :91), so they are live bindings — a getter
 * here, so a test that changes the budget mid-run is seen at the point of use
 * the way ST's own would be (docs/decisions.md D-0016).
 *
 * `getSortedEntries` (:4855) returns the global, character, chat and persona
 * books together, disabled entries included: the filtering happens in the scan,
 * not here.
 */
export function makeWorldInfoModule({ entries = [], budget = 25, budgetCap = 0 } = {}) {
  const settings = { budget, budgetCap, saves: 0 };
  return {
    get world_info_budget() {
      return settings.budget;
    },
    get world_info_budget_cap() {
      return settings.budgetCap;
    },
    getSortedEntries: async () => entries,
    /**
     * :829-863 — only the keys present in the object are set, each through its
     * own coercion (`Number` for the cap, :844), and the call ends in
     * `saveSettingsDebounced()` (:862). The save is counted rather than
     * performed: that it persists at all is the reason the cap is a setting the
     * user owns (src/prompt/lore-cap.js).
     */
    updateWorldInfoSettings(next) {
      if (Object.hasOwn(next ?? {}, "world_info_budget_cap")) {
        settings.budgetCap = Number(next.world_info_budget_cap);
      }
      if (Object.hasOwn(next ?? {}, "world_info_budget")) {
        settings.budget = Number(next.world_info_budget);
      }
      settings.saves++;
    },
    /** Test-only, not part of ST's surface. */
    set(next) {
      Object.assign(settings, next);
    },
    get saves() {
      return settings.saves;
    },
  };
}
