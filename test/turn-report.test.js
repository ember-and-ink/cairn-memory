import { describe, expect, it } from "vitest";
import {
  latestTurn,
  loreSummary,
  seconds,
  tokenParts,
  turnTime,
  turnTitle,
  verdict,
} from "../src/ui/turn-report.js";
import { turnPopupHtml } from "../src/ui/turn-popup.js";

/** A finished turn, `total` ms long, most of it waiting. */
const turn = (total = 100_000, overrides = {}) => ({
  type: "normal",
  chatId: "synthetic-chat",
  startedAt: 1_000,
  promptAt: 3_000,
  textAt: total - 39_000,
  endedAt: total + 1_000,
  stopped: false,
  message: 18,
  ...overrides,
});

/**
 * One observed turn. Sizes and structure mirror a real 9-generation log (a 55-entry book,
 * text completion); the names are invented (CLAUDE.md §3.13).
 */
const snapshot = ({ memory, stability, ...overrides } = {}) => ({
  api: "text-completion",
  promptTokens: 15_123,
  maxContext: 32_768,
  turn: turn(),
  stability: {
    stabilityPercent: 96,
    commonPrefix: 57_600,
    currentLength: 60_000,
    divergence: { index: 57_600, previous: "old", current: "new" },
    ...stability,
  },
  divergenceIn: { key: "cairn_state", owner: "cairn", label: "Cairn", precision: "inside" },
  inventory: [
    { key: "cairn_memory", owner: "cairn", placed: true, tokens: 1_096, offset: 32_000 },
    { key: "cairn_state", owner: "cairn", placed: true, tokens: 115, offset: 57_000 },
  ],
  blockMissing: null,
  worldInfo: [
    { world: "Harbour", uid: 1, comment: "The lighthouse", queued: true, tokens: 900 },
    { world: "Harbour", uid: 2, comment: "Tide <tables>", queued: false, tokens: 700 },
  ],
  worldInfoHeld: 2,
  worldInfoOverflowed: false,
  state: { injected: true, tokens: 115, changed: true },
  memory: {
    writing: true,
    tokens: 1_096,
    maxPromptTokens: 30_720,
    included: 8,
    oldest: 0,
    newest: 7,
    canonAdmitted: 15,
    stepped: false,
    rebuilt: false,
    evicted: 0,
    budget: { card: 4_903, windowNow: 5_614, loreBudget: 3_379 },
    ...memory,
  },
  ...overrides,
});

const texts = (...args) => verdict(...args).map((line) => line.text);
const loreBreak = {
  stability: { stabilityPercent: 3, divergence: { index: 1_800, previous: "a", current: "b" } },
  divergenceIn: {
    key: "lore:Harbour.2",
    owner: "lorebook",
    label: 'the lorebook entry "The lighthouse"',
    precision: "inside",
  },
};

describe("which prompt was the last turn", () => {
  it("skips a prompt no turn asked for", () => {
    const real = snapshot();
    const raw = snapshot({ turn: null });
    expect(latestTurn([snapshot(), real, raw])).toMatchObject({ snapshot: real });
    expect(latestTurn([raw]).snapshot).toBeNull();
  });

  it("names the turn", () => {
    expect(turnTitle(turn())).toBe("Reply #18");
    expect(turnTitle(turn(1, { type: "swipe" }))).toBe("Swipe #18");
    expect(turnTitle(turn(1, { type: "impersonate", message: null }))).toBe("Impersonation");
  });
});

describe("the verdict", () => {
  it("says nothing about an ordinary turn", () => {
    expect(texts(snapshot(), [])).toEqual([]);
  });

  it("calls a turn slow only against enough of this chat's own turns", () => {
    const slow = snapshot({ turn: turn(150_000) });
    const usual = [snapshot(), snapshot(), snapshot()];
    expect(texts(slow, usual.slice(0, 2))).toEqual([]);
    expect(texts(slow, usual)).toEqual([
      "Slow: 150s, usually about 100s. Most of the difference was waiting for the first text: 108s, usually 58s.",
    ]);
  });

  it("does not measure a reply against impersonations, or against stopped turns", () => {
    const slow = snapshot({ turn: turn(150_000) });
    const impersonated = snapshot({ turn: turn(60_000, { type: "impersonate" }) });
    const stopped = snapshot({ turn: turn(50_000, { stopped: true }) });
    expect(turnTime(slow, [impersonated, impersonated, impersonated]).usual).toBeNull();
    expect(turnTime(slow, [stopped, stopped, stopped]).usual).toBeNull();
  });

  it("names the lorebook entry the prompt broke in", () => {
    expect(texts(snapshot(loreBreak), [])).toEqual([
      'The prompt changed in the lorebook, at "The lighthouse", so about 14,669 of its 15,123 tokens could not be reused from the prompt before.',
    ]);
  });

  it("calls the block's own step expected", () => {
    const [line] = verdict(
      snapshot({
        memory: { stepped: true },
        stability: { stabilityPercent: 53, divergence: { index: 32_100 } },
      }),
      [],
    );
    expect(line.tone).toBe("note");
    expect(line.text).toContain("Cairn's memory moved forward this turn");
  });

  it("does not let a step excuse a break above the block", () => {
    const [line] = verdict(snapshot({ ...loreBreak, memory: { stepped: true } }), []);
    expect(line.tone).toBe("warn");
    expect(line.text).toContain("in the lorebook");
  });

  it("puts a missing memory block first", () => {
    const lines = verdict(snapshot({ ...loreBreak, blockMissing: { blanked: 8 } }), []);
    expect(lines[0]).toMatchObject({ tone: "bad" });
    expect(lines[0].text).toContain("8 messages");
  });

  it("reports lore that did not fit, and a summary Cairn gave up on", () => {
    expect(texts(snapshot({ worldInfoOverflowed: true }), [], { givenUp: [12] })).toEqual([
      "The lorebook is full, so some entries that matched were left out.",
      "Cairn gave up summarising #12, and memory waits there until you reload or edit the message.",
    ]);
  });
});

describe("where the tokens went", () => {
  it("adds up to the prompt", () => {
    const { used, limit, parts } = tokenParts(snapshot());
    expect(parts.map(({ key, tokens }) => [key, tokens])).toEqual([
      ["card", 4_903],
      ["lore", 1_600],
      ["memory", 1_096],
      ["recent", 5_614],
      ["state", 115],
      ["rest", 1_795],
    ]);
    expect(parts.reduce((sum, part) => sum + part.tokens, 0)).toBe(used);
    expect(limit).toBe(30_720);
  });

  it("does not claim the history, or a block, while another extension writes it", () => {
    const { parts } = tokenParts(
      snapshot({
        memory: { writing: false },
        inventory: [{ key: "qvink_memory_short", owner: "qvink", placed: true, tokens: 900 }],
      }),
    );
    expect(parts.map((part) => part.key)).toEqual(["card", "lore", "state", "others", "rest"]);
    expect(parts.at(-1).label).toBe("Messages and other");
  });

  it("does not count the card's or the lorebook's injections twice", () => {
    const { parts } = tokenParts(
      snapshot({
        inventory: [
          { key: "DEPTH_PROMPT", owner: "depth-prompt", placed: true, tokens: 50 },
          { key: "customWIOutlet_x", owner: "wi-outlet", placed: true, tokens: 700 },
        ],
      }),
    );
    expect(parts.some((part) => part.key === "others")).toBe(false);
  });

  it("still draws when the budget could not be read", () => {
    expect(tokenParts(snapshot({ memory: { budget: null } })).parts.at(-1).key).toBe("rest");
    expect(tokenParts({ promptTokens: 10, maxContext: 100 }).parts).toHaveLength(1);
  });
});

describe("the lorebook", () => {
  it("calls an entry new against the prompt before, even after an edit emptied the hold", () => {
    const [lighthouse, tide] = snapshot().worldInfo;
    const now = snapshot({ worldInfo: [{ ...lighthouse, queued: false }, tide] });
    const before = snapshot({ worldInfo: [lighthouse] });
    expect(loreSummary(now, [before]).added).toBe(1);
    expect(loreSummary(now, [before]).entries.map((entry) => entry.isNew)).toEqual([false, true]);
    expect(loreSummary(now, [now]).added).toBe(0);
    // The first turn has nothing to compare with.
    expect(loreSummary(now).added).toBeNull();
  });

  it("is full near its cap, and never without one", () => {
    const heavy = [{ comment: "Big", tokens: 3_300 }];
    expect(loreSummary(snapshot({ worldInfo: heavy })).full).toBe(true);
    expect(loreSummary(snapshot()).full).toBe(false);
    expect(loreSummary(snapshot({ worldInfo: heavy, memory: { budget: null } })).full).toBe(false);
  });
});

describe("the popup", () => {
  const status = {
    gate: "ready",
    pending: 0,
    givenUp: [],
    index: { gate: "ready", pending: null },
    canon: { gate: "ready", pending: null, reason: "covered" },
    state: { gate: "ready", pending: 0 },
  };

  it("escapes what the lorebook's author wrote", () => {
    const html = turnPopupHtml({ snapshots: [snapshot()], status });
    expect(html).toContain("Tide &lt;tables&gt;");
    expect(html).not.toContain("<tables>");
    expect(html).toContain("Nothing unusual.");
  });

  it("still shows the memory queues before any turn is seen", () => {
    const html = turnPopupHtml({ snapshots: [], status });
    expect(html).toContain("No turn seen");
    // Four healthy queues are one line, so anything else stands out.
    expect(html).toContain("<span>Cairn's updates</span><span>up to date</span>");
  });

  it("gives a queue in trouble its own row", () => {
    const stuck = { ...status, index: { gate: "ready", pending: null, givenUp: true } };
    const html = turnPopupHtml({ snapshots: [snapshot()], status: stuck });
    expect(html).toContain("<span>Summaries, Canon, World state</span><span>up to date</span>");
    expect(html).toContain("gave up on a batch");
  });

  it("draws a turn that is still going, and one that was stopped", () => {
    const going = turn(1, { textAt: null, endedAt: null, message: null });
    expect(turnPopupHtml({ snapshots: [snapshot({ turn: going })], status })).toContain(
      "Still writing",
    );
    const stopped = turn(50_000, { stopped: true });
    expect(turnPopupHtml({ snapshots: [snapshot({ turn: stopped })], status })).toContain(
      "Stopped before it finished.",
    );
  });

  it("draws with Cairn's memory and status missing", () => {
    const bare = snapshot({ state: null });
    bare.memory = null;
    expect(turnPopupHtml({ snapshots: [bare], status: null })).toContain("Messages and other");
  });

  it("writes seconds the way they are read", () => {
    expect([seconds(1_640), seconds(84_200), seconds(1_200_000)]).toEqual([
      "1.6s",
      "84s",
      "1,200s",
    ]);
  });
});
