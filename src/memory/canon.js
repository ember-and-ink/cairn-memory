/**
 * Tier 3 — canon: the spine of the story, picked out of the index that every summary
 * carries (DESIGN.md §8, docs/decisions.md D-0071).
 *
 * **Canon is a pick, not a bag.** Until P5 it was an append-only set of facts promoted
 * out of the summaries an eviction was about to drop, and it could neither be corrected
 * nor re-ranked (D-0055). It is now a fixed number of *slots* filled by one pass over
 * the whole index, so the newest pick replaces the last one and a wrong fact stops being
 * permanent. What survives from P4 is the storage, the dedup and the caps.
 *
 * **A fact cites the records it came from, and lives only while one of them does.**
 * That is what makes canon derivable rather than remembered: delete the record, fix the
 * summary, branch away from the scene, and the fact goes with it, with no rollback code
 * — the same shape as the state tier and the old fold (D-0045). A fact whose every
 * source is gone is dropped on read and counted, and the count is what says a
 * re-derivation is due (pipeline/canon-pick.js `pendingPick`).
 *
 * The fold reads **one** batch: the newest at or before `through`. The whole point of a
 * pick is that it supersedes, so a union over batches would be the bag again, and an
 * older batch would go on asserting what the newer one deliberately left out.
 *
 * Pure: plain data in, plain data out, and **the store's readers come in as arguments**
 * as they do for `pendingIndex` (pipeline/index-reads.js). That was D-0079's fix for a
 * cycle through the settings defaults, which now live in settings.js; the lint rule
 * keeping `store/` out of the layers above it stops the cycle coming back.
 */

/**
 * The manual count's default, used when Auto is off (D-0115). Auto is the default way
 * to size canon; this is only where the number box starts.
 */
export const DEFAULT_SLOTS = 10;

/**
 * The most slots a pick may be asked for, by Auto or by hand (D-0115). A ceiling on the
 * *question*, not on the block: `canonCap` still decides what fits, and leftover tokens
 * fall to summaries. A fact costs about 18 tokens, so the token cap alone would allow
 * about a hundred; forty keeps one reply well inside `CANON_MAX_TOKENS` for a cheap model.
 */
export const MAX_SLOTS = 40;

/**
 * Auto's scale (D-0115): slots = K x the square root of the spine records. The memory
 * model labels about half of all records `major`, so the count grows with the chat; the
 * square root keeps canon small early and slow-growing late. 2.5 gives 46 messages 13.
 */
export const AUTO_SCALE = 2.5;

/** Auto never asks for fewer than this: the same floor as the pick's own record minimum. */
export const AUTO_FLOOR = 3;

/** The index kinds that count towards Auto: something large happened, or someone came or went. */
const SPINE_KINDS = new Set(["major", "cast"]);

/** The fewest. One slot is a legitimate setting; zero means canon is off, which is `keepCanon`. */
export const MIN_SLOTS = 1;

/** A fact's soft cap, the one the prompt states; past `HARD_FACT_CHARS` it is cut (D-0085). */
export const MAX_FACT_CHARS = 160;

/**
 * The most index records one fact may cite. A line like "he destroyed an army to buy
 * her contract, and she keeps it as proof" is genuinely two records; past three it is a
 * summary of the story rather than a fact in it.
 */
export const MAX_SOURCES = 3;

/**
 * The most runners-up a pick is asked for (D-0110): the facts that came closest to a slot,
 * offered to the user to pin. About 400 tokens of reply, and never read into the prompt.
 */
export const MAX_RUNNERS_UP = 10;

/** Tags on a fact, stored and unread (store/chat-store.js). */
export const MAX_ENTITIES = 4;
export const MAX_ENTITY_CHARS = 32;

/**
 * The canon in force, resolved against the records it was picked from.
 *
 * @param {StMessage[]} chat The live chat. Read only.
 * @param {{readCanon: typeof import("../store/chat-store.js").readCanon,
 *          readIndex: typeof import("../store/chat-store.js").readIndex}} readers
 *        The store's readers (store/chat-store.js).
 * @param {{through?: number, pins?: CanonPin[], slots?: number}} [options]
 *        `through` is the newest message whose batch may be read. The assembler passes the
 *        mark it last admitted at, so a pick written between rebuilds does not change the
 *        block until one (docs/decisions.md D-0059, D-0067).
 *        `pins` are the user's (store/chat-store.js `readPins`) and come first, in pin
 *        order, whatever the pick says (D-0110). `slots` is the setting: once the pins fill
 *        it the pick has no room left, and none of it is read.
 * @returns {{facts: Array<{text: string, entities: string[], from: number[], index: number|null,
 *            pinned?: true, edited?: true}>, runnersUp: Array<{text: string, from: number[]}>,
 *            picked: number, index: number|null, at: string|null, slots: number|null,
 *            covers: number[]|null, coveredThrough: number|null, batches: number, dropped: number}}
 *          `index` is the message the batch lives on and `at` when it was written, which
 *          together say which pick this is: a pick asked again over the same records lands
 *          on the same message (D-0104). `picked` counts the pick's own facts in `facts`.
 *          `dropped` counts facts whose every cited record is gone, which is what makes a
 *          re-derivation due.
 */
export function canonFor(
  chat,
  { readCanon, readIndex },
  { through = Infinity, pins = [], slots = Infinity } = {},
) {
  const list = chat ?? [];
  let batches = 0;
  /** @type {CairnCanon|null} */
  let newest = null;
  /** @type {number|null} */
  let at = null;

  for (let index = 0; index < list.length; index++) {
    const { status, canon } = readCanon(list[index]);
    if (status !== "valid") continue;
    batches++;
    if (index <= through) {
      newest = canon;
      at = index;
    }
  }

  const seen = new Set();
  const pinned = [];
  for (const pin of pins) {
    const key = normaliseFact(pin.text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    pinned.push({
      text: pin.text,
      entities: [],
      from: [...pin.from],
      index: null,
      pinned: /** @type {const} */ (true),
    });
  }

  if (!newest) {
    return {
      facts: pinned,
      runnersUp: [],
      picked: 0,
      index: null,
      at: null,
      slots: null,
      covers: null,
      coveredThrough: null,
      batches,
      dropped: 0,
    };
  }

  const facts = [];
  let dropped = 0;
  const live = (fact) => liveFact(fact, list, readIndex);

  for (const fact of newest.facts) {
    if (!live(fact)) {
      dropped++;
      continue;
    }
    const key = normaliseFact(fact.text);
    if (seen.has(key)) continue;
    seen.add(key);
    facts.push({
      text: fact.text,
      entities: [...fact.entities],
      from: citations(fact),
      index: at,
      ...(fact.edited === true ? { edited: /** @type {const} */ (true) } : {}),
    });
  }
  // Pins take slots (D-0110). Short of filling them the pick is read whole: one it has not
  // yet re-picked around a new pin runs over by that pin until it does, which is due at once.
  const room = pinned.length >= slots ? [] : facts;

  const runnersUp = [];
  for (const fact of newest.runnersUp ?? []) {
    const key = normaliseFact(fact.text);
    if (!key || seen.has(key) || !live(fact)) continue;
    seen.add(key);
    runnersUp.push({ text: fact.text, from: citations(fact) });
  }

  return {
    facts: [...pinned, ...room],
    runnersUp,
    picked: room.length,
    index: at,
    at: typeof newest.at === "string" ? newest.at : null,
    slots: Number.isInteger(newest.slots) ? newest.slots : null,
    covers: [...newest.covers],
    coveredThrough: newest.covers[1],
    batches,
    dropped,
  };
}

/** A fact's citations, integers only. */
function citations(fact) {
  return (fact.from ?? []).filter((source) => Number.isInteger(source));
}

/**
 * Whether a stored fact still stands: one of the records it cites is valid. No citation is
 * an older batch, from before a fact cited anything. There is nothing to check it against,
 * so it is kept: degrading to a guess would be worse than degrading to what is written
 * (D-0074).
 *
 * @param {{from?: number[]}} fact
 * @param {StMessage[]} chat
 * @param {typeof import("../store/chat-store.js").readIndex} readIndex
 */
export function liveFact(fact, chat, readIndex) {
  const from = citations(fact);
  return !from.length || from.some((source) => readIndex(chat[source]).status === "valid");
}

/** How many slots a pick may fill once the pins have taken theirs (D-0110). */
export function freeSlots(slots, pins = 0) {
  return Math.max(0, slots - pins);
}

/**
 * The facts that fit the cap: the longest run from the oldest, and nothing after it.
 *
 * Canon renders at the block's head, so the cheap end to drop from is the newest —
 * the bytes above a dropped fact keep their offsets. It is also the honest order:
 * the oldest facts are the ones whose summaries are longest gone, and so the ones
 * nothing else in the prompt still speaks for.
 *
 * With a pick this binds more often than it did with a bag: the slot count is the
 * question's size and the cap is the block's, and only the cap knows how heavy the
 * run of messages under it has become (docs/decisions.md D-0052). The caller admits
 * on a rebuild turn only, so a dropped tail costs the head-change that turn was
 * already paying (D-0067).
 *
 * @template F
 * @param {{facts?: F[], cap?: number, tokensOf: (facts: NoInfer<F>[]) => number}} input
 * @returns {{facts: F[], tokens: number, dropped: number}}
 */
export function admitCanon({ facts = [], cap = 0, tokensOf }) {
  const limit = Math.max(0, Math.floor(cap));
  let kept = facts;
  let tokens = kept.length ? Math.max(0, Math.ceil(tokensOf(kept))) : 0;

  while (kept.length && tokens > limit) {
    kept = kept.slice(0, -1);
    tokens = kept.length ? Math.max(0, Math.ceil(tokensOf(kept))) : 0;
  }

  return { facts: kept, tokens, dropped: facts.length - kept.length };
}

/**
 * The distinct facts in a pick, in order, with repeats folded out.
 *
 * A pick replaces rather than appends, so `existing` is normally empty and this is
 * guarding one reply against saying the same thing twice in two slots — which a forced
 * budget makes more likely, not less: a model given ten slots and eight facts will pad.
 *
 * @param {Array<{text: string, entities?: string[], from?: number[]}>} picked
 * @param {Array<{text: string}>} [existing]
 * @returns {{facts: Array<{text: string, entities: string[], from: number[]}>, duplicates: number}}
 */
export function newFacts(picked, existing = []) {
  const seen = new Set(existing.map((fact) => normaliseFact(fact.text)));
  const facts = [];
  let duplicates = 0;

  for (const fact of picked ?? []) {
    const key = normaliseFact(fact?.text);
    if (!key || seen.has(key)) {
      duplicates++;
      continue;
    }
    seen.add(key);
    facts.push({
      text: fact.text,
      entities: [...(fact.entities ?? [])],
      from: [...(fact.from ?? [])],
    });
  }

  return { facts, duplicates };
}

/**
 * What counts as the same fact: case, surrounding punctuation and runs of
 * whitespace are noise, because the model rephrases the same fact across
 * passes rather than repeating it verbatim.
 *
 * @param {unknown} text
 * @returns {string} Empty when there is nothing to compare.
 */
export function normaliseFact(text) {
  if (typeof text !== "string") return "";
  return text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[^\p{L}\p{N}'\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** The slot count a setting asks for, clamped to what a pick may be asked. */
export function slotsFor(setting) {
  const value = Number.isFinite(setting) ? Math.floor(setting) : DEFAULT_SLOTS;
  return Math.min(MAX_SLOTS, Math.max(MIN_SLOTS, value));
}

/**
 * How many index records could carry the spine: the `major` and `cast` ones (D-0115).
 *
 * @param {Array<{record?: {kind?: string}}>} records Index records, as `indexRecords` returns them.
 */
export function spineCount(records) {
  let count = 0;
  for (const entry of records ?? []) if (SPINE_KINDS.has(entry?.record?.kind ?? "")) count++;
  return count;
}

/**
 * Auto's slot count for a spine of `spine` records (D-0115): AUTO_SCALE x its square root,
 * never more than the spine itself, since a pick asked for more facts than the story has
 * pads with near-duplicates. Never under AUTO_FLOOR, never over MAX_SLOTS.
 *
 * @param {number} spine
 */
export function autoSlots(spine) {
  const count = Number.isFinite(spine) ? Math.max(0, Math.floor(spine)) : 0;
  const scaled = Math.min(count, Math.round(AUTO_SCALE * Math.sqrt(count)));
  return Math.min(MAX_SLOTS, Math.max(AUTO_FLOOR, scaled));
}

/**
 * The slots a pick is asked for in this chat: Auto's, from the chat's own index, unless
 * the user turned Auto off and typed a number (D-0115).
 *
 * @param {{canonAuto?: boolean, canonSlots?: number}} settings
 * @param {Array<{record?: {kind?: string}}>} records Every valid index record the pick reads.
 * @returns {{slots: number, auto: boolean, spine: number}}
 */
export function resolveSlots(settings, records) {
  const spine = spineCount(records);
  if (settings?.canonAuto === false)
    return { slots: slotsFor(settings.canonSlots), auto: false, spine };
  return { slots: autoSlots(spine), auto: true, spine };
}
