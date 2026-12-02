/**
 * Did the memory block reach the model? (docs/decisions.md D-0111)
 *
 * On chat completion the block is the oldest entry in Chat History, and ST trims history
 * oldest-first when the prompt is over budget (public/scripts/openai.js:1070-1073). If the
 * block goes, the messages it stands in for are already held back, so the model loses both.
 * This only detects it. Repairing the prompt on its way out would make Cairn the last
 * writer in the pipe again, and un-blanking would grow a prompt that is already too big.
 */
import { MEMORY_INJECTION } from "./injector.js";

/**
 * @param {{blanked: number}|null} expected What this generation parked, from the injector.
 * @param {Array<{key: string, placed?: boolean, match?: string}>} inventory Located, from the observer.
 * @returns {boolean}
 */
export function blockMissing(expected, inventory) {
  if (!expected || !(expected.blanked > 0)) return false;
  const entry = (inventory ?? []).find((item) => item.key === MEMORY_INJECTION);
  // No entry means nothing was parked to look for; that is not this failure.
  if (!entry || entry.placed === false) return false;
  return entry.match === "none";
}

/** Plain text: ST's toastr escapes HTML (public/scripts/slash-commands.js:4535). */
export function blockMissingMessage(blanked) {
  return (
    `Cairn's memory block didn't reach the model, so it can't see the ${blanked} messages ` +
    "Cairn summarised. Usually one of: (1) the prompt went over the context limit and " +
    "SillyTavern dropped the oldest history first, which is where Cairn's memory sits: raise " +
    "Context Size, lower Response Length, or lower the lorebook cap; (2) Chat History is " +
    "switched off in the Prompt Manager; (3) another extension, or a SillyTavern fork, " +
    "removed it from the prompt."
  );
}
