/**
 * Read-only prompt observer — phase P0 (DESIGN.md §13).
 *
 * Watches the finished prompt on its way out and records what it was made of
 * and how much of it the model had already cached. It writes nothing back and
 * clones nothing: this runs alongside whatever else is installed, and the one
 * thing it must never do is perturb the prompt it is measuring.
 *
 * Handlers never throw. A diagnostic that breaks a generation is worse than no
 * diagnostic (CLAUDE.md §4.17).
 */
import { blockMissing, blockMissingMessage } from "./block-guard.js";
import { buildInventory, summarizeInventory } from "./inventory.js";
import { assessOrdering, bookOrder, printOrder } from "./lorebook.js";
import { attributeBreak, locateInjections, locateLore } from "./locate.js";
import { comparePrompts, flattenPrompt } from "../util/prefix.js";
import { countTokens } from "../util/tokens.js";
import { alarm, debug, warn } from "../util/log.js";
import { round1 } from "../util/values.js";

const DEFAULT_HISTORY = 20;

/**
 * Takes a *getter*, not a context. `SillyTavern.getContext()` returns a snapshot:
 * `extensionPrompts` and `chatMetadata` are reassigned by ST (`extension_prompts = {}`
 * in clearChat, public/script.js:1653; `chat_metadata` in ten places including
 * updateChatMetadata, :9383) and `maxContext` is a copied number. A context held
 * across turns silently goes stale — which is exactly how the inspector came to
 * report zero injections while qvink was visibly injecting.
 *
 * @param {() => StContext} getContext Returns a fresh SillyTavern.getContext()
 * @param {{limit?: number, onSnapshot?: (snapshot: object) => void,
 *           holding?: () => (number|null), trimmed?: () => (object|null),
 *           memory?: (turn: {promptTokens: number}) =>
 *             Record<string, any>|null|Promise<Record<string, any>|null>,
 *           summaries?: () => (object|null), state?: () => (object|null),
 *           expected?: () => ({blanked: number}|null), turn?: () => (TurnTiming|null),
 *           loreOverflowed?: () => boolean}} [options]
 *        `holding` reports how many World Info entries the holder is keeping in,
 *        so a logged run says whether the fix was on (docs/decisions.md D-0024).
 *        `trimmed` is the last rebuild's re-evaluation of that set, null between
 *        rebuilds — the check that it fires on rebuild turns and no others (D-0069).
 *        `memory` returns the report from the plan the interceptor already
 *        acted on (docs/decisions.md D-0027). It is handed what this prompt cost
 *        for reporting only; the plan never reads it back (D-0033).
 *        `summaries` is the summarizer's status as the prompt goes out, which is how
 *        a log says whether a summary request overlapped a generation.
 *        `state` is the world state the interceptor placed this turn.
 *        `expected` takes the block this generation parked, once; the guard checks
 *        the finished prompt still carries it (prompt/block-guard.js).
 *        `turn` takes the turn this prompt belongs to, null when no turn asked for it
 *        (prompt/turn-clock.js). `loreOverflowed` says whether matching lore was left
 *        out because the lorebook was full.
 */
export function createObserver(
  getContext,
  {
    limit = DEFAULT_HISTORY,
    onSnapshot,
    holding,
    trimmed,
    memory,
    summaries,
    state,
    expected,
    turn,
    loreOverflowed,
  } = {},
) {
  /**
   * Previous flattened prompt per API path — the baseline the meter compares
   * against. Keyed by API because a text-completion string and a flattened
   * chat-completion array share almost no prefix: comparing across them
   * reports a collapse that is an artifact of switching backend, not a
   * finding about the prompt.
   */
  const previousPrompts = new Map();

  /** WI fires before the prompt hooks, so entries wait here for the snapshot. */
  let pendingWorldInfo = [];
  /** Their text, kept apart: it is measured and located, and never goes in a snapshot. */
  let pendingLore = [];

  const snapshots = [];
  let running = false;
  /** The missing-block alarm has gone off in this chat; it stays until dismissed, so once is enough. */
  let alarmed = false;

  async function record(api, prompt) {
    // Taken first, so a failure below cannot leave it for the next prompt, which may be
    // someone else's raw call that was never meant to carry the block.
    const parked = read(expected, "the parked memory block");
    const timing = read(turn, "the turn's timing");
    const worldInfo = pendingWorldInfo;
    const lore = pendingLore;
    pendingWorldInfo = [];
    pendingLore = [];
    // Re-read every turn. See the note on getContext above.
    const context = getContext();

    const extensionPrompts = context.extensionPrompts;
    const flat = flattenPrompt(prompt);
    const stability = comparePrompts(previousPrompts.get(api) ?? null, flat);
    const counted = await buildInventory(extensionPrompts, {
      countTokens: (text) => countTokens(context, text),
    });
    // Where each block sits, so the divergence index has a name rather than
    // being an offset someone has to go and look up by hand.
    const inventory = locateInjections(flat, counted, textsOf(extensionPrompts));
    const missing = blockMissing(parked, inventory);
    if (missing && !alarmed) {
      alarmed = true;
      alarm(blockMissingMessage(parked?.blanked ?? 0));
    }
    const promptTokens = await countTokens(context, flat);
    // ST caches a count by its text (public/scripts/tokenizers.js:474), so held lore is counted once.
    const loreTokens = await Promise.all(lore.map((entry) => countTokens(context, entry.content)));
    const maxContext = Number(context.maxContext) || 0;
    const held = holding?.() ?? null;

    const snapshot = {
      at: new Date().toISOString(),
      api,
      promptChars: flat.length,
      promptTokens,
      maxContext,
      contextPercent: maxContext ? round1((promptTokens / maxContext) * 100) : null,
      stability,
      divergenceIn: attributeBreak(stability.divergence?.index, inventory, locateLore(flat, lore)),
      turn: timing,
      inventory,
      // Null unless this generation's block was parked and is not in the prompt (D-0111).
      blockMissing: missing ? { blanked: parked?.blanked ?? 0 } : null,
      summary: summarizeInventory(inventory),
      worldInfo: worldInfo.map((entry, i) => ({ ...entry, tokens: loreTokens[i] ?? 0 })),
      worldInfoOverflowed: read(loreOverflowed, "whether the lorebook overflowed") ?? false,
      // Held lore prints in arrival order, so a tie in the book cannot move it (D-0112).
      worldInfoOrdering: assessOrdering(held === null ? worldInfo : []),
      worldInfoHeld: held,
      worldInfoTrim: read(trimmed, "the World Info trim"),
      memory: await planMemory(promptTokens),
      summaries: read(summaries, "the summarizer status"),
      state: read(state, "the world state placement"),
    };

    previousPrompts.set(api, flat);

    snapshots.push(snapshot);
    if (snapshots.length > limit) snapshots.shift();

    debug(`${api}: ${promptTokens} tokens, stability ${stability.stabilityPercent ?? "—"}%`);
    onSnapshot?.(snapshot);
    return snapshot;
  }

  /**
   * Reporting is a diagnostic, not a write: a report that throws costs us the
   * report, not the turn (CLAUDE.md §4.17). The plan itself was made and acted
   * on in the interceptor, long before this runs.
   */
  async function planMemory(promptTokens) {
    if (!memory) return null;
    try {
      return await memory({ promptTokens });
    } catch (err) {
      warn("Observer failed to plan the memory block.", err);
      return null;
    }
  }

  /**
   * Text completion — `{prompt, dryRun}`, public/script.js:5447.
   * We read `eventData.prompt` and never assign to it.
   */
  async function onTextCompletion(eventData) {
    if (eventData?.dryRun) return;
    try {
      await record("text-completion", eventData?.prompt);
    } catch (err) {
      warn("Observer failed on text-completion prompt.", err);
    }
  }

  /**
   * Chat completion — `{chat, dryRun}`, public/scripts/openai.js:1623.
   * `eventData.chat` is ST's live array. We read it in place: no clone, no
   * write-back (docs/decisions.md, Lessons).
   */
  async function onChatCompletion(eventData) {
    if (eventData?.dryRun) return;
    try {
      await record("chat-completion", eventData?.chat);
    } catch (err) {
      warn("Observer failed on chat-completion prompt.", err);
    }
  }

  /**
   * World Info activations — public/scripts/world-info.js:912. Emitted after
   * placement is already decided, so this is accounting, not interception.
   */
  function onWorldInfoActivated(entries) {
    try {
      const printed = printOrder(entries);
      pendingLore = printed.map((entry) => ({
        world: entry?.world,
        uid: entry?.uid,
        comment: entry?.comment,
        content: String(entry?.content ?? ""),
      }));
      pendingWorldInfo = printed.map((entry) => ({
        world: entry?.world ?? "",
        uid: entry?.uid,
        comment: entry?.comment ?? "",
        position: entry?.position,
        depth: entry?.depth,
        // The sort key as the author wrote it. Unheld, ties here reshuffle the block every turn.
        order: bookOrder(entry),
        // False for lore that is new this turn, which is what moves the prompt.
        queued: entry?.cairnBookOrder !== undefined,
        outletName: entry?.outletName ?? "",
      }));
    } catch (err) {
      warn("Observer failed to record World Info activations.", err);
      pendingWorldInfo = [];
      pendingLore = [];
    }
  }

  function read(source, what) {
    if (!source) return null;
    try {
      return source() ?? null;
    } catch (err) {
      warn(`Observer failed to read ${what}.`, err);
      return null;
    }
  }

  return {
    start() {
      if (running) return;
      const { eventSource, eventTypes } = getContext();
      eventSource.on(eventTypes.GENERATE_AFTER_COMBINE_PROMPTS, onTextCompletion);
      eventSource.on(eventTypes.CHAT_COMPLETION_PROMPT_READY, onChatCompletion);
      eventSource.on(eventTypes.WORLD_INFO_ACTIVATED, onWorldInfoActivated);
      running = true;
      debug("Observer started.");
    },

    stop() {
      if (!running) return;
      const { eventSource, eventTypes } = getContext();
      eventSource.removeListener(eventTypes.GENERATE_AFTER_COMBINE_PROMPTS, onTextCompletion);
      eventSource.removeListener(eventTypes.CHAT_COMPLETION_PROMPT_READY, onChatCompletion);
      eventSource.removeListener(eventTypes.WORLD_INFO_ACTIVATED, onWorldInfoActivated);
      running = false;
      debug("Observer stopped.");
    },

    /** A new chat is a new baseline; comparing across chats is meaningless. */
    resetBaseline() {
      previousPrompts.clear();
      snapshots.length = 0;
      pendingWorldInfo = [];
      pendingLore = [];
      alarmed = false;
    },

    get running() {
      return running;
    },

    get snapshots() {
      return snapshots;
    },

    get latest() {
      return snapshots[snapshots.length - 1] ?? null;
    },
  };
}

/** Key -> raw value, the form locateInjections() searches with. */
function textsOf(extensionPrompts) {
  const texts = {};
  for (const [key, prompt] of Object.entries(extensionPrompts ?? {})) {
    texts[key] = prompt?.value ?? "";
  }
  return texts;
}
