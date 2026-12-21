import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTurnClock, phasesOf, timingEntry } from "../src/prompt/turn-clock.js";
import { createContext, makeMessage } from "./mocks/sillytavern.js";

let context;
let time;
let onEnd;
let clock;

beforeEach(() => {
  vi.useFakeTimers();
  context = createContext();
  time = 1_000_000;
  onEnd = vi.fn();
  clock = createTurnClock(() => context, { now: () => time, onEnd });
  clock.start();
});

afterEach(() => vi.useRealTimers());

const emit = (name, ...args) => context.eventSource.emit(context.eventTypes[name], ...args);
const after = (ms) => {
  time += ms;
};

describe("turn clock", () => {
  it("splits a streamed turn at the prompt and at the first real text", async () => {
    await emit("GENERATION_STARTED", "normal", {}, false);
    after(1_500);
    const turn = clock.promptReady();
    // The first chunk of a thinking model is empty, which is where ST stops its own clock.
    after(130);
    await emit("STREAM_TOKEN_RECEIVED", "");
    after(80_000);
    await emit("STREAM_TOKEN_RECEIVED", "Aster");
    after(1_000);
    await emit("STREAM_TOKEN_RECEIVED", "Aster nods");
    after(59_000);
    await emit("GENERATION_ENDED", 6);

    expect(phasesOf(turn)).toEqual({
      build: 1_500,
      wait: 80_130,
      write: 60_000,
      total: 141_630,
    });
  });

  it("does not call thinking written into the reply its first text", async () => {
    await emit("GENERATION_STARTED", "normal", {}, false);
    const turn = clock.promptReady();
    after(200);
    await emit("STREAM_TOKEN_RECEIVED", "<think>The user");
    after(30_000);
    await emit("STREAM_REASONING_DONE", "The user", 30_200, 6, "done");

    expect(phasesOf(turn).wait).toBe(30_200);
  });

  it("leaves waiting unknown when nothing was streamed", async () => {
    await emit("GENERATION_STARTED", "normal", {}, false);
    after(1_000);
    const turn = clock.promptReady();
    after(9_000);
    await emit("GENERATION_ENDED", 6);

    expect(phasesOf(turn)).toEqual({ build: 1_000, wait: null, write: null, total: 10_000 });
  });

  it("ignores dry runs and quiet prompts, which are not turns", async () => {
    await emit("GENERATION_STARTED", "normal", {}, true);
    expect(clock.promptReady()).toBeNull();
    await emit("GENERATION_STARTED", "quiet", {}, false);
    expect(clock.promptReady()).toBeNull();
  });

  it("gives a turn to one prompt only, so a raw call during it is not the turn", async () => {
    await emit("GENERATION_STARTED", "normal", {}, false);
    expect(clock.promptReady()).not.toBeNull();
    expect(clock.promptReady()).toBeNull();
  });

  it("names the reply it wrote, and none for an impersonation", async () => {
    context.chat = [makeMessage({ isUser: true }), makeMessage()];
    await emit("GENERATION_STARTED", "normal", {}, false);
    const reply = clock.promptReady();
    await emit("GENERATION_ENDED", 2);
    expect(reply.message).toBe(1);

    await emit("GENERATION_STARTED", "impersonate", {}, false);
    const impersonated = clock.promptReady();
    await emit("GENERATION_ENDED", 2);
    expect(impersonated.message).toBeNull();
  });

  it("reports a stopped turn as stopped, though ST says so after it ends", async () => {
    await emit("GENERATION_STARTED", "normal", {}, false);
    clock.promptReady();
    after(4_000);
    await emit("GENERATION_ENDED", 6);
    await emit("GENERATION_STOPPED");
    expect(onEnd).not.toHaveBeenCalled();
    vi.runAllTimers();

    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(timingEntry(onEnd.mock.calls[0][0])).toMatchObject({
      kind: "timing",
      stopped: true,
      total_ms: 4_000,
      chat_id: "synthetic-chat",
    });
  });

  it("lets go of every listener when it stops", () => {
    clock.stop();
    for (const type of Object.values(context.eventTypes)) {
      expect(context.eventSource.listenerCount(type)).toBe(0);
    }
  });
});
