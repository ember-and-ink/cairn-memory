/**
 * Adopting a chat (docs/decisions.md D-0090): walking it from the first message as if
 * Cairn had been on all along, so a chat played under Qvink — or before Cairn — gets
 * index records and canon built at the pace of its story rather than in one pick over
 * the finished thing.
 *
 * Three phases, in order. **Import**: a Qvink summary becomes Cairn's own where Cairn has
 * none, since index records hang off Cairn's summaries — free, no call. **Summarise**:
 * whatever still waits, through the queue's own summary job. **Replay**: every `every`
 * summaries, index the new ones and re-pick canon *carrying the canon so far forward*,
 * each pick stored on the newest record it read, so the history shows how it grew.
 *
 * A **redo** (D-0092) skips the import, summarises every message again whatever it
 * carries, and clears the old index and canon first, so no old pick is carried forward.
 *
 * The queue's jobs do every write, so what it stores and how it fails are theirs. This
 * file owns only the order. `adoptionPlan` is pure; `createAdoption` is the driver.
 */
import { canonFor, MIN_SLOTS } from "../memory/canon.js";
import { readScenes } from "../memory/scenes.js";
import { clearDerived, readCanon, readIndex, readScene, writeScene } from "../store/chat-store.js";
import { MAX_BATCH } from "../memory/index-strategy.js";
import { MIN_INDEX_RECORDS, carriedCanon } from "./canon-pick.js";
import { indexRecords, pendingIndex } from "./index-reads.js";
import { debug } from "../util/log.js";

/** What an imported summary stores as its prompt: it came from Qvink, not from a prompt of ours. */
export const IMPORTED_PROMPT = "qvink-import";

const readers = { readCanon, readIndex };

/**
 * What an adoption would do to this chat, before it does any of it: what it can import,
 * how many messages it must summarise, and how many index and canon calls the replay makes.
 *
 * @param {StMessage[]} chat
 * @param {{every: number, pending: number[], redo?: boolean}} options `pending` is
 *        `pendingScenes(chat)`, or `redoScenes(chat)` for a redo.
 * @returns {{imports: number[], summaries: number, steps: number, calls: number, redo: boolean}}
 */
export function adoptionPlan(chat, { every, pending, redo = false }) {
  if (redo) {
    const steps = Math.ceil(pending.length / every);
    return {
      imports: [],
      summaries: pending.length,
      steps,
      calls: pending.length + 2 * steps,
      redo,
    };
  }
  const imports = importable(chat);
  const importing = new Set(imports);
  const summaries = pending.filter((index) => !importing.has(index)).length;
  const scenes =
    readScenes(chat).filter((scene) => scene.source === "cairn" || importing.has(scene.index))
      .length + summaries;
  const steps = Math.ceil(scenes / every);
  return { imports, summaries, steps, calls: summaries + 2 * steps, redo };
}

/** Messages carrying a Qvink summary the block reads, and no Cairn summary of their own. */
function importable(chat) {
  return readScenes(chat)
    .filter(
      (scene) =>
        scene.source === "qvink" &&
        scene.eligible &&
        readScene(chat[scene.index]).status === "none",
    )
    .map((scene) => scene.index);
}

/**
 * @param {{getContext: () => StContext, summarise: Function,
 *          indexer: ReturnType<typeof import("./index-job.js").createIndexJob>,
 *          canon: ReturnType<typeof import("./canon-job.js").createCanonJob>,
 *          save: Function, clock: () => number}} machinery The summarizer's jobs and helpers.
 */
export function createAdoption({ getContext, summarise, indexer, canon, save, clock }) {
  /**
   * Run it. Never throws for a failed call: that job's own failure policy has already
   * reported it, and the adoption carries on with what it has.
   *
   * @param {object} config The settings.
   * @param {{every: number, slots: (records: IndexedRecord[]) => number, pending: () => number[],
   *          redo?: boolean, cancelled: () => boolean, progress: (update: object) => void}} options
   *        `slots` sizes each step's pick from the records it reads; 0 skips the pick.
   * @returns {Promise<{imported: number, cleared: number, summarised: number, steps: number,
   *            cancelled: boolean}>}
   */
  async function run(config, { every, slots, pending, redo = false, cancelled, progress }) {
    const result = { imported: 0, cleared: 0, summarised: 0, steps: 0, cancelled: false };
    const stop = () => {
      result.cancelled = cancelled();
      return result.cancelled;
    };

    const context = getContext();
    if (redo) {
      for (const message of context.chat) if (clearDerived(message)) result.cleared++;
      if (result.cleared) await save(context, "a cleared index and canon");
      progress({ phase: "clear", cleared: result.cleared });
    } else {
      const at = new Date(clock()).toISOString();
      for (const index of importable(context.chat)) {
        const text = readScenes([context.chat[index]])[0]?.text;
        if (text && writeScene(context.chat[index], { text, prompt: IMPORTED_PROMPT, at }))
          result.imported++;
      }
      if (result.imported) await save(context, "imported summaries");
      progress({ phase: "import", imported: result.imported });
    }

    const waiting = pending();
    for (const [done, index] of waiting.entries()) {
      if (stop()) return result;
      progress({ phase: "summarise", done, of: waiting.length });
      if (await summarise(getContext(), config, index)) result.summarised++;
    }

    const summarised = () =>
      getContext().chat.flatMap((message, index) =>
        readScene(message).status === "valid" ? [index] : [],
      );
    const all = summarised();
    const steps = Math.ceil(all.length / every);
    for (let step = 0; step < steps; step++) {
      if (stop()) return result;
      const through = all[Math.min((step + 1) * every, all.length) - 1];
      progress({ phase: "replay", step: step + 1, of: steps, through });
      await indexThrough(config, through);
      if (stop()) return result;
      await pickThrough(config, through, slots);
      result.steps++;
    }
    return result;
  }

  /** Index every summary up to `through` that has no record, a batch at a time. */
  async function indexThrough(config, through) {
    const waiting = pendingIndex(getContext().chat, { readScene, readIndex }, { through });
    for (let start = 0; start < waiting.length; start += MAX_BATCH) {
      await indexer.run(getContext(), config, waiting.slice(start, start + MAX_BATCH));
    }
  }

  /**
   * One pick over the records up to `through`, starting from the canon they last had.
   * `slotsOf` sizes it from those records, so Auto's count is the one the live queue would
   * have asked at that point in the story (D-0115).
   */
  async function pickThrough(config, through, slotsOf) {
    const { chat } = getContext();
    const records = indexRecords(chat, readers).filter((entry) => entry.index <= through);
    if (records.length < MIN_INDEX_RECORDS) return;
    const slots = slotsOf(records);
    if (slots < MIN_SLOTS) return;
    const previous = carriedCanon(canonFor(chat, readers, { through }).facts, records);
    const covers = [records[0].index, records[records.length - 1].index];
    debug(
      `Adopting: picking canon over ${records.length} records through #${covers[1]}, carrying ${previous.length} fact(s).`,
    );
    await canon.run(getContext(), config, {
      due: true,
      reason: "adopt",
      records: records.map((entry) => ({ ...entry, message: chat[entry.index] })),
      covers,
      slots,
      message: chat[covers[1]],
      previous,
    });
  }

  return { run };
}
