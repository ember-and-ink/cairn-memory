/**
 * Where each injection landed in the finished prompt, and which block owns the
 * byte where the prefix broke.
 *
 * The stability meter reports that two prompts diverged at character N. On its
 * own that is a number. What tuning needs is the *name* of the block N fell
 * inside — "the break was 0 chars into qvink_memory_short" is the finding;
 * "the break was at 7,687" is a lead (DESIGN.md §10).
 *
 * Pure string search, no tokenizer, no ST. Matching is best-effort by
 * construction: ST trims each value and runs substituteParams over the joined
 * result (public/script.js:3457), so a value carrying macros — `{{outlet::x}}`
 * above all — is not in the prompt verbatim. Every result records how it was
 * matched. A probe match is a lead, not a fact, and callers must not round it
 * up to one.
 */
import { round1 } from "../util/values.js";

/** Below this, a macro-free head is too generic to identify a block. */
const MIN_PROBE = 24;

/** Who `locateLore`'s entries belong to. */
export const LORE_OWNER = "lorebook";

const UNLOCATED = Object.freeze({
  offset: null,
  endOffset: null,
  offsetPercent: null,
  match: "none",
  ambiguous: false,
});

/**
 * Locate every inventory entry in the flattened prompt.
 *
 * Takes the texts separately rather than carrying them on the inventory, so the
 * prompt body never ends up retained in a snapshot or written to the log.
 *
 * @param {string} flat The flattened prompt, as the stability meter sees it.
 * @param {InventoryEntry[]} inventory From buildInventory().
 * @param {Record<string, string>} [texts] Raw injection values, keyed as in ST's bag.
 * @param {{minProbe?: number}} [options]
 * @returns {LocatedInjection[]} Copies of the entries, each with placement fields added.
 */
export function locateInjections(flat, inventory, texts = {}, { minProbe = MIN_PROBE } = {}) {
  const prompt = String(flat ?? "");

  return (inventory ?? []).map((entry) => ({
    ...entry,
    ...locateOne(prompt, texts?.[entry.key], minProbe),
  }));
}

/**
 * Locate lorebook entries, which ST joins into the prompt without naming them. In the
 * shape `attributeOffset` reads, so a break inside the lorebook gets the entry's name
 * instead of "above every injection" (docs/decisions.md D-0114).
 *
 * An entry too short to identify is left out: a two-word entry would match the chat.
 *
 * @param {string} flat
 * @param {Array<{world?: string, uid?: number|string, comment?: string, content: string}>} entries
 */
export function locateLore(flat, entries, { minProbe = MIN_PROBE } = {}) {
  return (entries ?? [])
    .filter((entry) => entry.content.trim().length >= minProbe)
    .map((entry) => ({
      key: `lore:${entry.world}.${entry.uid}`,
      owner: LORE_OWNER,
      label: `the lorebook entry "${entry.comment || `uid ${entry.uid}`}"`,
      ...locateOne(String(flat ?? ""), entry.content, minProbe),
    }));
}

/**
 * Name the block containing a character offset — the divergence index, usually.
 *
 * `precision` is the honest part of the answer:
 *   `inside` — the offset falls within a block matched exactly. Trust it.
 *   `after`  — it falls past the end of one block and before the next starts,
 *              so it is in whatever ST placed between them.
 *   `probe`  — the block was only matched on its macro-free head, so its extent
 *              is unknown and this is the nearest block that starts before the
 *              offset.
 *   `none`   — nothing we can see starts at or before it: the offset is above
 *              every injection, in the card, persona or story string body.
 *
 * @param {number|undefined} offset
 * @param {Array<Pick<LocatedInjection, "key"|"owner"|"label"|"offset"|"endOffset"|"match">>} located
 *        From locateInjections() and locateLore().
 * @returns {{key: string|null, owner: string|null, label: string, offsetInEntry: number|null,
 *            precision: string}|null} null when there is no offset to attribute.
 */
export function attributeOffset(offset, located) {
  if (!Number.isFinite(offset)) return null;

  const candidates = (located ?? [])
    .filter(
      /** @returns {entry is typeof entry & {offset: number}} */
      (entry) => Number.isFinite(entry.offset) && entry.offset <= offset,
    )
    .sort((a, b) => a.offset - b.offset);

  const entry = candidates[candidates.length - 1];
  if (!entry) {
    return {
      key: null,
      owner: null,
      label: "above every injection",
      offsetInEntry: null,
      precision: "none",
    };
  }

  const precision =
    entry.match === "probe"
      ? "probe"
      : Number.isFinite(entry.endOffset) && offset < entry.endOffset
        ? "inside"
        : "after";

  return {
    key: entry.key,
    owner: entry.owner ?? null,
    label: entry.label ?? entry.key,
    offsetInEntry: offset - entry.offset,
    precision,
  };
}

/** How far past an entry still means "where the next one goes": the separators between them. */
const LORE_GAP = 8;

/**
 * `attributeOffset`, with the lorebook's entries as well. An entry is only the answer when
 * the break is in it or right behind it, where lore was added or removed. Further on is the
 * card or the chat, and naming the last entry above would point tuning at the wrong place.
 *
 * @param {number|undefined} offset
 * @param {LocatedInjection[]} inventory From locateInjections().
 * @param {ReturnType<typeof locateLore>} lore From locateLore().
 */
export function attributeBreak(offset, inventory, lore) {
  const found = attributeOffset(offset, [...inventory, ...lore]);
  if (found?.owner !== LORE_OWNER || found.precision !== "after") return found;

  const end = lore.find((entry) => entry.key === found.key)?.endOffset ?? 0;
  return Number(offset) - end <= LORE_GAP ? found : attributeOffset(offset, inventory);
}

function locateOne(prompt, raw, minProbe) {
  // ST trims each value before joining (public/script.js:3451), so the trimmed
  // form is what actually reaches the prompt.
  const text = String(raw ?? "").trim();
  if (!text || !prompt) return { ...UNLOCATED };

  const exact = prompt.indexOf(text);
  if (exact !== -1) {
    return placement(
      prompt,
      exact,
      exact + text.length,
      "exact",
      prompt.indexOf(text, exact + 1) !== -1,
    );
  }

  // Macros are substituted after the value is parked, so everything from the
  // first `{{` on may not survive. Search on the literal head instead, and
  // leave the extent unknown rather than guessing it from the pre-macro length.
  const macroAt = text.indexOf("{{");
  const probe = (macroAt === -1 ? text : text.slice(0, macroAt)).trim();
  if (probe.length < minProbe) return { ...UNLOCATED };

  const at = prompt.indexOf(probe);
  if (at === -1) return { ...UNLOCATED };

  return placement(prompt, at, null, "probe", prompt.indexOf(probe, at + 1) !== -1);
}

function placement(prompt, offset, endOffset, match, ambiguous) {
  return {
    offset,
    endOffset,
    offsetPercent: prompt.length ? round1((offset / prompt.length) * 100) : null,
    match,
    ambiguous,
  };
}
