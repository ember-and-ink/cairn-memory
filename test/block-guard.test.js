import { describe, expect, it } from "vitest";
import { blockMissing, blockMissingMessage } from "../src/prompt/block-guard.js";

/** Located inventory entries, in the shape locateInjections() returns (src/prompt/locate.js). */
const located = (match, { key = "cairn_memory", placed = true } = {}) => [
  { key: "2_floating_prompt", placed: true, match: "exact" },
  { key, placed, match },
];

describe("the missing-block guard (docs/decisions.md D-0111)", () => {
  it("fires when a parked block that holds messages back is not in the prompt", () => {
    expect(blockMissing({ blanked: 12 }, located("none"))).toBe(true);
  });

  it("is quiet when the block was found, exactly or by its head", () => {
    expect(blockMissing({ blanked: 12 }, located("exact"))).toBe(false);
    expect(blockMissing({ blanked: 12 }, located("probe"))).toBe(false);
  });

  it("is quiet when nothing was held back, since then nothing is lost", () => {
    expect(blockMissing({ blanked: 0 }, located("none"))).toBe(false);
  });

  it("is quiet for a prompt this generation did not plan, such as someone's raw call", () => {
    expect(blockMissing(null, located("none"))).toBe(false);
  });

  it("is quiet when there was no block to look for", () => {
    expect(blockMissing({ blanked: 12 }, located("none", { key: "someone_else" }))).toBe(false);
    expect(blockMissing({ blanked: 12 }, located("none", { placed: false }))).toBe(false);
    expect(blockMissing({ blanked: 12 }, [])).toBe(false);
  });

  it("names what was lost and every fix, in plain text toastr will not mangle", () => {
    const message = blockMissingMessage(12);

    expect(message).toContain("12 messages");
    expect(message).toContain("Context Size");
    expect(message).toContain("Chat History");
    expect(message).toContain("another extension");
    expect(message).not.toMatch(/<[a-z]/i);
  });
});
