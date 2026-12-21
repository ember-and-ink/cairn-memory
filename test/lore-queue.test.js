import { describe, expect, it } from "vitest";
import { createInjector } from "../src/prompt/injector.js";
import { createObserver } from "../src/prompt/observer.js";
import { bookOrder, printOrder } from "../src/prompt/lorebook.js";
import { createContext } from "./mocks/sillytavern.js";
import { createWorldInfoEngine, makeBook } from "./mocks/world-info.js";

/**
 * Held lore as a queue (docs/decisions.md D-0112).
 *
 * The book mirrors the shape of the one that failed: entries sharing an inclusion
 * group, ties on `order`, and group members with the lowest `order`, so a swap lands
 * at the very top of the block. Content is invented (CLAUDE.md §3.13).
 */
const entry = (uid, key, order, extra = {}) => ({
  ...makeBook("Tidebook")[0],
  uid,
  key: [key],
  comment: key,
  content: `${key} lore, entry ${uid}.`,
  order,
  ...extra,
});

const lantern = entry(1, "lantern", 110, { group: "tools" });
const compass = entry(2, "compass", 110, { group: "tools" });
const harbour = entry(3, "harbour", 150);
const guild = entry(4, "guild", 200);

/** Rolls that alternate between the first and the last entry in a group. */
function alternating() {
  let turn = 0;
  return () => (turn++ % 2 ? 0.999 : 0.001);
}

function setup({
  book,
  hold = true,
  random = alternating(),
  budget = Infinity,
  recursive = false,
}) {
  const context = createContext();
  const report = { rebuilt: false, budget: { loreBudget: budget } };
  const memory = /** @type {any} */ ({ plan: async () => ({ writing: false, report }) });
  const injector = createInjector(() => context, { memory });
  injector.setHoldEnabled(hold);
  injector.start();
  const engine = createWorldInfoEngine({
    book,
    eventSource: context.eventSource,
    eventTypes: context.eventTypes,
    interceptors: [injector.intercept],
    recursive,
    random,
    budget,
  });
  const turn = async (window, options = {}) => {
    report.rebuilt = Boolean(options.rebuilt);
    const result = await engine.generate({ window, type: options.type, dryRun: options.dryRun });
    return { ...result, names: result.entries.map((e) => e.comment) };
  };
  return { context, injector, turn };
}

describe("new lore joins the end of the queue", () => {
  it("leaves everything already in the prompt where it was", async () => {
    const { turn } = setup({ book: [harbour, guild, lantern] });

    const first = await turn("the guild runs the harbour");
    const second = await turn("she lifts the lantern");

    // The lantern has the lowest `order`, so ST alone would print it first.
    expect(second.names).toEqual(["harbour", "guild", "lantern"]);
    expect(second.block.startsWith(first.block)).toBe(true);
  });

  it("prints it at the top without the hold, which is what broke the prompt", async () => {
    const { turn } = setup({ book: [harbour, guild, lantern], hold: false });

    const { names } = await turn("the guild, the harbour, the lantern");

    expect(names).toEqual(["lantern", "harbour", "guild"]);
  });

  it("does not move a newcomer on the turn after it arrives", async () => {
    // Tied with one already held: ST put it after the tie on arrival and in book
    // order from then on, which was a second break for one new entry.
    const early = entry(5, "anchor", 150);
    const { turn } = setup({ book: [early, harbour, guild] });

    await turn("the guild runs the harbour");
    const arrival = await turn("the anchor drags");
    const after = await turn("nothing at all");

    expect(after.block).toBe(arrival.block);
  });

  it("appends in an outlet too, which prints like any other position since ST 1.20", async () => {
    const outlet = { position: 7, outletName: "lore" };
    const { turn } = setup({ book: [harbour, guild, lantern].map((e) => ({ ...e, ...outlet })) });

    const first = await turn("the guild runs the harbour");
    const second = await turn("she lifts the lantern");

    expect(first.names).toEqual(["harbour", "guild"]);
    expect(second.names).toEqual(["harbour", "guild", "lantern"]);
  });

  it("never writes its order into what it holds", async () => {
    const { injector, turn } = setup({ book: [harbour, guild] });

    await turn("the guild runs the harbour");
    await turn("nothing at all");

    // The trim and ST's own priority contest both read the author's number.
    expect(injector.remembered.entries().map((e) => e.order)).toEqual([150, 200]);
  });
});

describe("a full lorebook (docs/decisions.md D-0113)", () => {
  const all = "the harbour, the guild, the anchor, the beacon";
  const anchor = entry(5, "anchor", 900);
  const beacon = entry(6, "beacon", 901);
  /** Each entry is about 24 characters, so this holds two and not three. */
  const budget = 16;

  it("keeps held lore when new lore with a higher order does not fit", async () => {
    const { turn, injector } = setup({ book: [harbour, guild, anchor, beacon], budget });
    const first = await turn("the guild runs the harbour");

    expect(injector.loreOverflowed).toBe(false);
    for (let i = 0; i < 3; i++) expect((await turn(all)).block).toBe(first.block);

    expect(injector.remembered.size).toBe(2);
    // Said on the panel, because nothing else shows that lore was kept out (D-0114).
    expect(injector.loreOverflowed).toBe(true);
  });

  it("says so when ST made the cut itself, before anything is held", async () => {
    const { turn, injector } = setup({ book: [harbour, guild, anchor, beacon], budget });

    await turn(all);
    expect(injector.loreOverflowed).toBe(true);
    // And not on the next turn, unless it happens again.
    await turn("nothing here");
    expect(injector.loreOverflowed).toBe(false);
  });

  it("evicts it without the hold, which is what ST 1.20 does to a forced entry", async () => {
    const { turn } = setup({ book: [harbour, guild, anchor, beacon], budget, hold: false });

    expect((await turn(all)).names).toEqual(["anchor", "beacon"]);
  });

  it("takes as much new lore as fits, in the book's order", async () => {
    const { turn } = setup({ book: [harbour, anchor, beacon], budget });
    await turn("the harbour");

    expect((await turn(all)).names).toEqual(["harbour", "beacon"]);
  });

  it("lets in lore the author marked to ignore the budget", async () => {
    const free = { ...anchor, ignoreBudget: true };
    const { turn } = setup({ book: [harbour, guild, free], budget });
    await turn("the guild runs the harbour");

    expect((await turn(all)).names).toEqual(["harbour", "guild", "anchor"]);
  });

  it("settles when the scan recurses, where a removed entry could match again", async () => {
    const calls = { ...harbour, content: "harbour, where the anchor is." };
    const { turn } = setup({ book: [calls, guild, anchor], budget, recursive: true });
    const first = await turn("the guild runs");
    await turn("the harbour");

    const last = await turn("nothing at all");

    expect(first.names).toEqual(["guild"]);
    expect(last.names).toEqual(["guild", "harbour"]);
  });

  it("never writes its own budget mark into what it holds", async () => {
    const { turn, injector } = setup({ book: [harbour, guild], budget });
    await turn("the guild runs the harbour");
    await turn("nothing at all");

    expect(injector.remembered.entries().map((e) => e.ignoreBudget)).toEqual([false, false]);
  });

  it("leaves a quiet prompt's scan alone", async () => {
    const { turn } = setup({ book: [harbour, guild, anchor, beacon], budget });
    await turn("the guild runs the harbour");

    expect((await turn(all, { type: "quiet" })).names).toEqual(["anchor", "beacon"]);
  });
});

describe("one slot per inclusion group", () => {
  const both = "a lantern, a compass, the harbour";

  it("keeps the group's entry every turn while its rival keeps matching", async () => {
    const { turn } = setup({ book: [lantern, compass, harbour] });

    const first = await turn(both);
    for (let i = 0; i < 6; i++) expect((await turn(both)).block).toBe(first.block);
  });

  it("re-rolls every turn without the hold", async () => {
    const { turn } = setup({ book: [lantern, compass, harbour], hold: false });

    const blocks = new Set();
    for (let i = 0; i < 4; i++) blocks.add((await turn(both)).block);

    expect(blocks.size).toBe(2);
  });

  it("lets a rival in at a rebuild, at the end of the queue", async () => {
    const { turn, injector } = setup({ book: [lantern, compass, harbour] });
    await turn("the lantern by the harbour");

    expect((await turn("a compass")).names).toEqual(["lantern", "harbour"]);
    expect((await turn("a compass", { rebuilt: true })).names).toEqual(["harbour", "compass"]);

    expect(injector.remembered.has("Tidebook.1")).toBe(false);
    expect((await turn("a lantern")).names).toEqual(["harbour", "compass"]);
  });

  it("keeps its entry through a rebuild that matched no rival", async () => {
    const { turn } = setup({ book: [lantern, compass, harbour] });
    const first = await turn("the lantern by the harbour");

    expect((await turn("nothing at all", { rebuilt: true })).block).toBe(first.block);
  });

  it("settles once when two entries are both the author's priority", async () => {
    // Both match every turn. Queue order must not decide this contest, or whichever
    // is held would lose each time and the pair would swap forever.
    const a = { ...lantern, groupOverride: true, order: 120 };
    const b = { ...compass, groupOverride: true, order: 100 };
    const { turn } = setup({ book: [a, b, harbour] });

    await turn("a compass by the harbour");
    const settled = await turn(both);
    expect(settled.names).toEqual(["harbour", "lantern"]);
    for (let i = 0; i < 4; i++) expect((await turn(both)).block).toBe(settled.block);
  });

  it("does not let a quiet prompt's roll take the slot", async () => {
    // A quiet prompt is not ours to write to, so it scans without the held set.
    const { turn } = setup({ book: [lantern, compass, harbour] });
    const first = await turn("the lantern by the harbour");

    expect((await turn("a compass", { type: "quiet" })).names).toEqual(["compass"]);

    expect((await turn("nothing at all")).block).toBe(first.block);
  });

  it("shares a slot between entries that list several groups", async () => {
    const wide = { ...compass, group: "maps, tools" };
    const { turn, injector } = setup({ book: [lantern, wide] });
    await turn("a lantern");

    await turn("a compass", { rebuilt: true });

    expect(injector.remembered.entries().map((e) => e.comment)).toEqual(["compass"]);
  });
});

describe("what the log is told", () => {
  it("lists lore in print order, under the author's order, and marks the newcomers", async () => {
    const { context, turn } = setup({ book: [harbour, guild, lantern] });
    const observer = createObserver(() => context, { holding: () => 2 });
    observer.start();

    await turn("the guild runs the harbour");
    await turn("she lifts the lantern");
    await context.eventSource.emit(context.eventTypes.CHAT_COMPLETION_PROMPT_READY, {
      chat: [{ role: "user", content: "a prompt" }],
      dryRun: false,
    });

    expect(observer.latest.worldInfo.map((e) => [e.comment, e.order, e.queued])).toEqual([
      ["harbour", 150, true],
      ["guild", 200, true],
      ["lantern", 110, false],
    ]);
  });

  it("raises no tie warning while lore is held, and still does when it is not", async () => {
    const tied = [harbour, { ...guild, order: 150 }];
    const ready = { chat: [{ role: "user", content: "a prompt" }], dryRun: false };
    for (const [holding, stable] of [
      [2, true],
      [null, false],
    ]) {
      const context = createContext();
      const observer = createObserver(() => context, { holding: () => holding });
      observer.start();
      await context.eventSource.emit(context.eventTypes.WORLD_INFO_ACTIVATED, tied);
      await context.eventSource.emit(context.eventTypes.CHAT_COMPLETION_PROMPT_READY, ready);
      expect(observer.latest.worldInfoOrdering.stable).toBe(stable);
    }
  });
});

describe("the pure helpers", () => {
  it("prints lowest order first, ties reversed, as ST's unshift does", () => {
    const list = [
      { uid: 1, order: 5 },
      { uid: 2, order: 5 },
      { uid: 3, order: 1 },
    ];
    expect(printOrder(list).map((e) => e.uid)).toEqual([3, 2, 1]);
    expect(printOrder(undefined)).toEqual([]);
  });

  it("reads the author's order off an entry that was never placed", () => {
    expect(bookOrder({ order: 40 })).toBe(40);
    expect(bookOrder({ order: -1_000_000, cairnBookOrder: 40 })).toBe(40);
  });
});
