/**
 * World Info observation (DESIGN.md §7).
 *
 * WI keeps doing retrieval; Cairn takes over placement and budgeting. Before it
 * can do either it has to be able to see what WI did — and the first thing worth
 * seeing is whether the block WI produced is even deterministic.
 *
 * Pure. Feed it the entries from WORLD_INFO_ACTIVATED.
 */

/**
 * Activated entries that share an `order` value.
 *
 * ST sorts activated entries with one key and no tiebreak —
 * `sortFn = (a, b) => b.order - a.order` (world-info.js:98, applied at :4875 for
 * scan order and :5446 for prompt order). `Array.prototype.sort` is stable, so
 * tied entries keep the order of the Map they arrived in, which is *activation*
 * order: whichever keyword happened to match first. That is chat-dependent, so a
 * tied block reshuffles itself every turn even when the identical set of entries
 * activates — and everything below it in the prompt is invalidated with it.
 *
 * Measured on Esin: 29 of 31 entries tied at `order: 10`, same set every turn,
 * different order every turn, prefix stability 14-16% (docs/decisions.md D-0022).
 *
 * @param {StWorldInfoEntry[]} entries From WORLD_INFO_ACTIVATED.
 * @returns {Array<{order: number, count: number, uids: Array<*>}>} Ties, largest first.
 */
export function findOrderTies(entries) {
  const byOrder = new Map();

  for (const entry of entries ?? []) {
    const order = entry?.order;
    if (!Number.isFinite(order)) continue;
    if (!byOrder.has(order)) byOrder.set(order, []);
    byOrder.get(order).push(entry.uid);
  }

  return [...byOrder.entries()]
    .filter(([, uids]) => uids.length > 1)
    .map(([order, uids]) => ({ order, count: uids.length, uids }))
    .sort((a, b) => b.count - a.count);
}

/**
 * How much of the lorebook block is at risk of reshuffling, as a verdict the
 * inspector can show without the reader having to know any of the above.
 *
 * `tiedEntries` is the count that can move, not the number of ties: one tie of
 * 29 is a rewritten block, twenty-nine ties of one are nothing.
 *
 * @param {StWorldInfoEntry[]} entries From WORLD_INFO_ACTIVATED.
 */
export function assessOrdering(entries) {
  const activated = (entries ?? []).length;
  const ties = findOrderTies(entries);
  const tiedEntries = ties.reduce((total, tie) => total + tie.count, 0);

  return {
    activated,
    ties,
    tiedEntries,
    // A tie only matters if something sits below it — but from here we cannot
    // see what does, so this is "unstable ordering", not "broken prompt".
    stable: tiedEntries === 0,
  };
}

/**
 * ST keys an external activation by `${world}.${uid}` (world-info.js:422, set at
 * :1035) and ignores outright any entry missing either field (:1032). Using the
 * same key means a held entry round-trips through force-activate unchanged.
 *
 * @param {StWorldInfoEntry|null|undefined} entry
 * @returns {string|null} null when the entry could never be forced.
 */
export function entryKey(entry) {
  if (!entry || typeof entry !== "object") return null;
  if (!Object.hasOwn(entry, "world") || !Object.hasOwn(entry, "uid")) return null;
  if (entry.world == null || entry.uid == null) return null;
  return `${entry.world}.${entry.uid}`;
}

/**
 * Where held entries start printing. Far below any `order` a book uses (default 100,
 * world-info.js:4355), so whatever is new this turn prints after all of them.
 */
const QUEUE_START = -1_000_000;

/**
 * Activated entries in the order they reach the prompt.
 *
 * ST sorts by `order`, highest first (world-info.js:5446), then `unshift`s each entry
 * into its position's list (:5457), so the lowest `order` prints first and ties come out
 * reversed. Outlets do the same since ST 1.20 (:5497, docs/decisions.md D-0113).
 *
 * @param {StWorldInfoEntry[]} entries From WORLD_INFO_ACTIVATED.
 */
export function printOrder(entries) {
  return [...(entries ?? [])].sort((a, b) => (b?.order ?? 0) - (a?.order ?? 0)).reverse();
}

/** The author's `order`, for an entry that may be printing at its place in the queue instead. */
export function bookOrder(entry) {
  return entry?.cairnBookOrder ?? entry?.order;
}

/** An entry's inclusion groups, split as ST splits them (world-info.js:5635). */
function groupsOf(entry) {
  return String(entry?.group ?? "")
    .split(/,\s*/)
    .filter(Boolean);
}

/**
 * The copy of a held entry that gets forced, settled against its inclusion group.
 *
 * ST lets one entry per group into the prompt and picks by weighted random roll
 * (world-info.js:5694-5716), and forcing an entry does not exempt it. So a held entry
 * was re-rolled every turn against whichever rivals the scan matched (D-0112).
 *
 *   - Between rebuilds it is marked as the group's priority entry, which wins without a
 *     roll (:5687). An author's own priority entry with a higher `order` still beats it.
 *   - At a rebuild it weighs nothing, so any rival the scan matched beats it, and it
 *     stays when there is none (:5681).
 *
 * Group scoring would drop it before either applied (:5556), so it opts out.
 *
 * It also skips ST's budget check, which since ST 1.20 walks forced entries in the book's
 * order along with everything else (:5244), so new lore could push held lore out. `admit`
 * counts held lore first instead (docs/decisions.md D-0113).
 */
function settle(entry, yielding) {
  const copy = { ...entry, cairnBookOrder: entry.order, ignoreBudget: true };
  if (!groupsOf(entry).length) return copy;
  return yielding
    ? { ...copy, useGroupScoring: false, groupOverride: false, groupWeight: 0 }
    : { ...copy, useGroupScoring: false, groupOverride: true };
}

/**
 * Trim a held set to ST's World Info budget, lowest `order` first
 * (docs/decisions.md D-0069).
 *
 * The holder is add-only, so it only grows. ST caps the block at
 * `world_info_budget` percent of the max prompt, optionally capped absolutely by
 * `world_info_budget_cap` (world-info.js:5002-5007). Once the held set passes
 * that budget ST drops the tail itself — but it decides where the tail starts
 * from a running token count taken *during* the scan (:5304), so the boundary
 * entry moves turn to turn and the block below it is rewritten each time. That
 * is D-0023's failure one level up: a set that never really changed, rebuilding
 * the prompt anyway.
 *
 * Trimming here puts the held set under the budget before it is forced, so none
 * of ours sits on ST's boundary. It is only called at a rebuild, which is the
 * turn the prompt's head is moving regardless (D-0067).
 *
 * Mirrors ST's own arithmetic rather than inventing one:
 *
 *   - `ignoreBudget` entries are kept whatever happens and cost nothing against
 *     the budget — ST adds them on top (:5304, :5912).
 *   - The rest are walked highest `order` first (`sortFn`, :98), and the first
 *     one whose running total *reaches* the budget takes everything after it
 *     with it, because ST adds an entry's content to the running count before
 *     testing it (:5302-5304) so a pass cannot recover once it overflows.
 *
 * The tiebreak is first-activation order, which is ours and not ST's: ST falls back
 * to its walk over `sortedEntries` (:5244), which we cannot see from here. It does
 * not need to match: an order that never changes between turns is the property we want.
 *
 * Pure: `sizeOf` is injected.
 *
 * @param {{entries: StWorldInfoEntry[], budget: number,
 *          sizeOf: (text: string) => Promise<number>}} input
 * @returns {Promise<{kept: StWorldInfoEntry[], dropped: StWorldInfoEntry[], tokens: number}>}
 *          `kept` stays in the order it arrived in, which is the order it is forced in.
 */
export async function trimToBudget({ entries, budget, sizeOf }) {
  const held = [...(entries ?? [])];
  // No usable budget is no trim, not a trim to nothing (CLAUDE.md §4.17).
  if (!Number.isFinite(budget) || budget <= 0) return { kept: held, dropped: [], tokens: 0 };

  const ranked = held
    .map((entry, arrival) => ({ entry, arrival }))
    .filter(({ entry }) => !entry?.ignoreBudget)
    .sort((a, b) => (b.entry?.order ?? 0) - (a.entry?.order ?? 0) || a.arrival - b.arrival);

  const { dropped, tokens } = await fill({
    entries: ranked.map(({ entry }) => entry),
    budget,
    sizeOf,
  });

  return {
    kept: held.filter((entry) => !dropped.has(entry)),
    dropped: held.filter((entry) => dropped.has(entry)),
    tokens,
  };
}

/**
 * Walk entries into a budget in the order given. The first one to reach it is dropped with
 * everything after it. `tokens` is what the kept ones weigh, `used` included.
 *
 * @param {{entries: StWorldInfoEntry[], budget: number, used?: number,
 *          sizeOf: (text: string) => Promise<number>}} input
 * @returns {Promise<{dropped: Set<StWorldInfoEntry>, tokens: number}>}
 */
async function fill({ entries, budget, used = 0, sizeOf }) {
  let tokens = used;
  for (const [index, entry] of entries.entries()) {
    // ST counts the entry plus the newline it joins on (:5302).
    const running = tokens + (await sizeOf(`${entry?.content ?? ""}\n`));
    if (running >= budget) return { dropped: new Set(entries.slice(index)), tokens };
    tokens = running;
  }
  return { dropped: new Set(), tokens };
}

/**
 * The remembered set — a queue for the World Info block (docs/decisions.md D-0023, D-0112).
 *
 * Entries print in the order they arrived. New lore joins the end, and nothing already
 * in the prompt moves: not for the book's `order`, not for a tie, not for a group roll.
 *
 * Membership is add-only, with one slot per inclusion group. An entry that has
 * activated stays in; a turn that activates nothing changes nothing. That exists
 * because a *dropout* — a turn whose two-message scan window happens to seed no
 * recursion — costs two full prompt rebuilds. Over 84 measured turns every set change
 * was a dropout artifact, not a real change in what was relevant.
 *
 * It holds the entry **objects**, not just their keys, for two reasons that are
 * easy to get wrong:
 *
 *   - ST substitutes the forced object for the book's own
 *     (`activatedNow.add(buffer.getExternallyActivated(entry))`, world-info.js:5139),
 *     so a `{world, uid}` stub would evict the very content it was meant to keep.
 *   - Entries from WORLD_INFO_ACTIVATED (:911) have already been through the
 *     scan: decorators parsed back out of `content` and `world` attached
 *     (:4894, :4800). Raw entries read from the book file have neither.
 *
 * Pure: no ST, no DOM, no network.
 */
export function createRememberedSet() {
  const held = new Map();

  return {
    /**
     * Learn from one turn's activations. A key already held keeps its place and
     * the object it was first seen with, so the rendered block stays byte-identical.
     * New ones join in the order they just printed, so they do not move next turn.
     *
     * A held entry that lost its inclusion group's slot gives it up. `forced` says
     * whether ours were in that contest: a quiet prompt scans without them, and the
     * winner of a roll they were not in must not take their slot.
     *
     * @param {StWorldInfoEntry[]} entries From WORLD_INFO_ACTIVATED.
     * @param {{forced?: boolean}} [options]
     * @returns {{added: string[], replaced: string[], size: number}}
     */
    observe(entries, { forced = true } = {}) {
      const activated = new Set((entries ?? []).map(entryKey));
      const added = [];
      const replaced = [];

      for (const entry of printOrder(entries)) {
        const key = entryKey(entry);
        if (key === null || held.has(key)) continue;

        const groups = groupsOf(entry);
        const losers = [...held].filter(
          ([rival, other]) =>
            !activated.has(rival) && groupsOf(other).some((group) => groups.includes(group)),
        );
        if (losers.length && !forced) continue;
        for (const [rival] of losers) {
          held.delete(rival);
          replaced.push(rival);
        }

        held.set(key, entry);
        added.push(key);
      }
      return { added, replaced, size: held.size };
    },

    /**
     * What to force this turn: copies, because ST hands the same objects on to
     * every listener and `place` rewrites their `order`.
     *
     * @param {{yielding?: boolean}} [options] True on a rebuild turn, the only one
     *        where a group may change its entry (docs/decisions.md D-0067).
     */
    toForce({ yielding = false } = {}) {
      return [...held.values()].map((entry) => settle(entry, yielding));
    },

    /**
     * Give each held entry its place in the queue, just before ST sorts for printing.
     * Not done on the forced copies: ST also reads `order` to settle a contest between
     * two priority entries (world-info.js:5687), and that one is the author's.
     *
     * @param {Iterable<StWorldInfoEntry>} activated ST's live entries, changed in place.
     */
    place(activated) {
      const slots = new Map([...held.keys()].map((key, index) => [key, QUEUE_START + index]));
      for (const entry of activated ?? []) {
        const slot = slots.get(entryKey(entry) ?? "");
        if (slot === undefined) continue;
        entry.cairnBookOrder ??= entry.order;
        entry.order = slot;
      }
    },

    /**
     * Turn away new lore that does not fit beside what is held (docs/decisions.md D-0113).
     * Held lore is counted first, so a newcomer that does not fit stays out instead of evicting it.
     *
     * Only for the last scan pass: an entry removed earlier would match again on the next.
     *
     * @param {Map<string, StWorldInfoEntry>} activated ST's live Map, changed in place.
     * @param {{budget: number, sizeOf: (text: string) => Promise<number>}} input
     * @returns {Promise<number>} How many were turned away.
     */
    async admit(activated, { budget, sizeOf }) {
      if (!Number.isFinite(budget) || budget <= 0) return 0;
      const all = [...(activated?.values() ?? [])];
      const newcomers = all.filter((entry) => !held.has(entryKey(entry)) && !entry.ignoreBudget);
      if (!newcomers.length) return 0;

      let used = 0;
      for (const entry of all) {
        // The held original, because the forced copy always ignores the budget.
        const original = held.get(entryKey(entry));
        if (original && !original.ignoreBudget) used += await sizeOf(`${entry.content ?? ""}\n`);
      }
      const { dropped } = await fill({ entries: newcomers, budget, used, sizeOf });
      for (const [key, entry] of activated) if (dropped.has(entry)) activated.delete(key);
      return dropped.size;
    },

    /**
     * Drop one book's entries so the next turn re-scans them from source.
     *
     * A held object is a snapshot and nothing refreshes it while we keep
     * forcing it — the book's own entry never reaches the scan again. So an
     * edit to a book (WORLDINFO_UPDATED, world-info.js:4425) invalidates
     * that book. One rebuild on an edit is the right price for not serving
     * the author stale text.
     *
     * @param {string} world Book name, as ST emits it.
     * @returns {number} How many entries were dropped.
     */
    forget(world) {
      let dropped = 0;
      for (const [key, entry] of held) {
        if (entry?.world === world) {
          held.delete(key);
          dropped++;
        }
      }
      return dropped;
    },

    /**
     * Re-evaluate the held set against ST's budget (docs/decisions.md D-0069).
     *
     * The union of "currently held" and "currently activated" is the held set
     * itself — `observe` has already folded every activation in — so the union
     * is implicit and only the trim is work. That is the point: a *recompute*
     * from this turn's activations would let a keyword-scan miss landing on a
     * rebuild turn evict an entry, which is D-0023's failure again, rarer and
     * harder to catch.
     *
     * Only ever called on a rebuild turn (prompt/injector.js, D-0067).
     *
     * @param {{budget: number, sizeOf: (text: string) => Promise<number>}} input
     * @returns {Promise<{dropped: number, kept: number, tokens: number}>}
     */
    async trim({ budget, sizeOf }) {
      const result = await trimToBudget({ entries: [...held.values()], budget, sizeOf });
      for (const entry of result.dropped) held.delete(entryKey(entry));
      return { dropped: result.dropped.length, kept: result.kept.length, tokens: result.tokens };
    },

    /** A new chat is a new set. */
    clear() {
      held.clear();
    },

    /** What is held, in the order it prints. */
    entries() {
      return [...held.values()];
    },

    has(key) {
      return held.has(key);
    },

    get size() {
      return held.size;
    },
  };
}
