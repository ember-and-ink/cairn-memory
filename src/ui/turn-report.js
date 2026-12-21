/**
 * What the last turn did, in the order someone asks (docs/decisions.md D-0114): was
 * anything wrong, where did the time go, where did the tokens go. Fixed rules over what
 * was measured; no model is asked, and nothing is guessed at.
 *
 * Pure: snapshots in, plain values out. `turn-popup.js` draws them.
 */
import { MEMORY_INJECTION } from "../prompt/injector.js";
import { LORE_OWNER } from "../prompt/locate.js";
import { STATE_INJECTION } from "../prompt/state-placement.js";
import { phasesOf } from "../prompt/turn-clock.js";
import { nearPromptLimit } from "../util/context-size.js";
import { fmt } from "./html.js";

/** Below this much of the prompt reused, where it broke is worth a sentence. */
const BROKEN_BELOW_PERCENT = 75;

/** A turn is slow against this chat's own turns: this much longer, and by enough to feel. */
const SLOW_RATIO = 1.25;
const SLOW_BY_MS = 5_000;
/** Fewer finished turns than this is not a "usual". */
const USUAL_MIN = 3;

/** From here the next entry is likely not to fit: ST stops at the first that doesn't. */
const LORE_FULL = 0.9;

const PHASES = Object.freeze({
  build: "building the prompt",
  wait: "waiting for the first text",
  write: "writing the reply",
});

/** Seconds, with a decimal only where it matters. */
export function seconds(ms) {
  const value = ms / 1000;
  return `${value < 10 ? Math.round(value * 10) / 10 : fmt(Math.round(value))}s`;
}

/**
 * The newest prompt that was a turn, and the turns before it. A quiet or raw prompt
 * from another extension is observed too, and is not what anyone means by "last turn".
 *
 * @param {Array<Record<string, any>>} snapshots The observer's, oldest first.
 */
export function latestTurn(snapshots) {
  const turns = (snapshots ?? []).filter((snapshot) => snapshot.turn);
  return { snapshot: turns.at(-1) ?? null, earlier: turns.slice(0, -1) };
}

/** What kind of turn it was, and which message it wrote. */
export function turnTitle(turn) {
  if (turn.type === "impersonate") return "Impersonation";
  const kind = turn.type === "swipe" ? "Swipe" : turn.type === "continue" ? "Continue" : "Reply";
  return turn.message === null ? kind : `${kind} #${turn.message}`;
}

function median(values) {
  if (values.length < USUAL_MIN) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * Where the turn's time went, beside what is usual for this chat. An impersonation is
 * only compared with other impersonations.
 */
export function turnTime(snapshot, earlier) {
  const phases = phasesOf(snapshot.turn);
  if (!phases) return null;

  const impersonated = snapshot.turn.type === "impersonate";
  const comparable = earlier
    .map((entry) => entry.turn)
    .filter((turn) => turn.endedAt && !turn.stopped)
    .filter((turn) => (turn.type === "impersonate") === impersonated)
    .map(phasesOf);
  const usualOf = (name) => median(comparable.map((p) => p?.[name]).filter(Number.isFinite));

  const usual = usualOf("total");
  const { total } = phases;
  const slow =
    total !== null &&
    usual !== null &&
    !snapshot.turn.stopped &&
    total > usual * SLOW_RATIO &&
    total - usual > SLOW_BY_MS;

  // The part that grew the most, which is the one to go and look at.
  const grew = Object.keys(PHASES)
    .map((name) => ({ name, ms: phases[name], usual: usualOf(name) }))
    .filter((part) => part.ms !== null && part.usual !== null)
    .sort((a, b) => b.ms - b.usual - (a.ms - a.usual))[0];

  return { ...phases, usual, slow, grew: slow ? (grew ?? null) : null };
}

/** Injections whose tokens another part already has: Cairn's own, the lorebook's, the card's. */
const COUNTED_ELSEWHERE = Object.freeze([
  "cairn",
  "wi-outlet",
  "wi-depth",
  "depth-prompt",
  "story-string",
]);

/**
 * Where the prompt's tokens went, in prompt order, ending in whatever is left over: the
 * parts are counted one by one, so the remainder is what makes the sum true.
 */
export function tokenParts(snapshot) {
  const memory = snapshot.memory;
  const budget = memory?.budget;
  const others = (snapshot.inventory ?? []).filter(
    (entry) => entry.placed && !COUNTED_ELSEWHERE.includes(entry.owner),
  );
  const named = [
    ["card", "Card and persona", budget?.card],
    ["lore", "Lorebook", loreTokens(snapshot)],
    ["memory", "Memory", memory?.writing ? memory.tokens : 0],
    // With another extension writing the block, Cairn doesn't know what was held back.
    ["recent", "Recent messages", memory?.writing ? budget?.windowNow : null],
    ["state", "World state", snapshot.state?.injected ? snapshot.state.tokens : 0],
    ["others", "Other injections", others.reduce((sum, entry) => sum + entry.tokens, 0)],
  ].map(([key, label, tokens]) => ({
    key: String(key),
    label: String(label),
    tokens: Number(tokens) || 0,
  }));

  const used = Number(snapshot.promptTokens) || 0;
  const counted = named.reduce((sum, part) => sum + part.tokens, 0);
  const rest = {
    key: "rest",
    label: memory?.writing ? "Formatting and other" : "Messages and other",
    tokens: Math.max(0, used - counted),
  };
  const limit = memory?.maxPromptTokens || snapshot.maxContext || used;

  return { used, limit, parts: [...named, rest].filter((part) => part.tokens > 0) };
}

function loreTokens(snapshot) {
  return (snapshot.worldInfo ?? []).reduce((sum, entry) => sum + (entry.tokens ?? 0), 0);
}

/** The lorebook as this prompt carried it. `added` is null when nothing says what is new. */
export function loreSummary(snapshot, earlier = []) {
  // Against the prompt before, not the hold: a book edit empties the hold, and would call
  // every entry new.
  const before = earlier.at(-1)?.worldInfo;
  const known = new Set((before ?? []).map(entryKey));
  const entries = (snapshot.worldInfo ?? []).map((entry) => ({
    ...entry,
    isNew: Boolean(before) && !known.has(entryKey(entry)),
  }));
  const tokens = loreTokens(snapshot);
  const cap = snapshot.memory?.budget?.loreBudget ?? null;

  return {
    entries,
    tokens,
    cap,
    overflowed: snapshot.worldInfoOverflowed === true,
    added: before ? entries.filter((entry) => entry.isNew).length : null,
    full: cap > 0 && tokens >= cap * LORE_FULL,
  };
}

function entryKey({ world, uid }) {
  return `${world}.${uid}`;
}

/**
 * Anything worth saying about the turn, worst first; empty for an ordinary one.
 *
 * @param {Record<string, any>} snapshot
 * @param {Array<Record<string, any>>} earlier
 * @param {{givenUp?: number[]}|null} [status] The summarizer's `status`.
 * @returns {Array<{tone: "bad"|"warn"|"note", text: string}>}
 */
export function verdict(snapshot, earlier, status = null) {
  const time = turnTime(snapshot, earlier);
  const lore = loreSummary(snapshot);
  const memory = snapshot.memory;
  const lines = [];
  const say = (tone, text) => lines.push({ tone, text });

  if (snapshot.blockMissing) {
    say(
      "bad",
      `The memory block is not in this prompt, so the model can't see the ${fmt(snapshot.blockMissing.blanked)} messages Cairn summarised.`,
    );
  }
  if (nearPromptLimit(snapshot.promptTokens, memory?.maxPromptTokens)) {
    say(
      "warn",
      "The prompt is nearly full, so SillyTavern may be dropping the oldest messages from it.",
    );
  }
  if (time?.slow) {
    const grew = time.grew
      ? ` Most of the difference was ${PHASES[time.grew.name]}: ${seconds(time.grew.ms)}, usually ${seconds(time.grew.usual)}.`
      : "";
    say("warn", `Slow: ${seconds(time.total)}, usually about ${seconds(time.usual)}.${grew}`);
  }

  const broke = prefixBreak(snapshot);
  if (broke) say(broke.expected ? "note" : "warn", broke.text);

  // A note: a book bigger than its budget does this every turn, and it slows nothing.
  if (lore.overflowed) {
    say("note", "The lorebook is full, so some entries that matched were left out.");
  }
  if (status?.givenUp?.length) {
    say(
      "warn",
      `Cairn gave up summarising ${status.givenUp.map((index) => `#${index}`).join(", ")}, and memory waits there until you reload or edit the message.`,
    );
  }
  if (memory && !memory.writing) {
    say("note", `Cairn is not writing the memory block: ${memory.handoverDetail ?? "waiting"}.`);
  }
  return lines;
}

export function count(n, one, many) {
  return `${fmt(n)} ${n === 1 ? one : many}`;
}

/** How much of the prompt was new, and what it broke in. Null while the prefix holds. */
function prefixBreak(snapshot) {
  const { stabilityPercent, divergence } = snapshot.stability ?? {};
  if (stabilityPercent == null || stabilityPercent >= BROKEN_BELOW_PERCENT || !divergence) {
    return null;
  }
  const reread = Math.round(snapshot.promptTokens * (1 - stabilityPercent / 100));
  const amount = `about ${fmt(reread)} of its ${fmt(snapshot.promptTokens)} tokens could not be reused from the prompt before`;

  if (steppedHere(snapshot)) {
    return {
      expected: true,
      text: `Cairn's memory moved forward this turn, so ${amount}. That is expected now and then, and the next turns reuse more.`,
    };
  }
  return {
    expected: false,
    text: `The prompt changed ${placeOf(snapshot.divergenceIn)}, so ${amount}.`,
  };
}

/**
 * Whether the break is the memory block's own step. A break above the block on a step
 * turn is something else's, and calling it expected would hide it.
 */
function steppedHere(snapshot) {
  const { memory, stability, inventory } = snapshot;
  if (!memory?.writing || !(memory.stepped || memory.rebuilt)) return false;
  const block = (inventory ?? []).find((entry) => entry.key === MEMORY_INJECTION);
  // A character or two early is the separator before a block that was not there last turn.
  return Number.isFinite(block?.offset) && stability.divergence.index >= block.offset - 2;
}

const CAIRN_BLOCKS = Object.freeze({
  [MEMORY_INJECTION]: "Cairn's memory",
  [STATE_INJECTION]: "the world state",
});

/** Where the prompts parted, as sure as the match was (src/prompt/locate.js). */
function placeOf(where) {
  if (!where || where.precision === "none") {
    return "before anything Cairn can name, such as the system prompt, the card or an edited message";
  }
  const name = CAIRN_BLOCKS[where.key] ?? where.label;
  if (where.precision === "after") return `just after ${name}`;
  const lead = where.owner === LORE_OWNER ? "in the lorebook, at" : "in";
  const place = where.owner === LORE_OWNER ? name.replace("the lorebook entry ", "") : name;
  return `${lead} ${place}`;
}
