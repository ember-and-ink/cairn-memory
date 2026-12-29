import { EXTENSION_PATH, SLUG } from "../constants.js";
import { CANON_PROMPT } from "../memory/canon-strategy.js";
import { INDEX_PROMPT } from "../memory/index-strategy.js";
import { DEFAULT_SUMMARY_PROMPT } from "../memory/scene-strategy.js";
import { STATE_PROMPT } from "../memory/state-strategy.js";
import { budgetCeilings, MARGIN_FRACTION } from "../pipeline/budgeter.js";
import { sharesChatProfile } from "../pipeline/gates.js";
import { createMaxPromptTokens } from "../util/context-size.js";
import { setDebugEnabled } from "../util/log.js";
import { escapeHtml } from "./html.js";

/**
 * Settings panel. Every control here has a one-sentence description in
 * settings.html and a default that works unconfigured (CLAUDE.md §4.16).
 */

/**
 * Render the panel into ST's extension settings column and bind its controls.
 * @param {StContext} context SillyTavern.getContext()
 * @param {{onEnabledChange?: (enabled: boolean) => void,
 *           onCollapseSummariesChange?: (collapsed: boolean) => void,
 *           onLogToDiskChange?: (enabled: boolean) => void,
 *           onHoldWorldInfoChange?: (enabled: boolean) => void,
 *           onLoreFractionChange?: (fraction: number) => void,
 *           onOwnMemoryBlockChange?: (enabled: boolean) => void,
 *           onWorldStateChange?: (enabled: boolean) => void,
 *           onKeepCanonChange?: (enabled: boolean) => void,
 *           onCanonSlotsChange?: (slots: number) => void,
 *           onMemoryProfileChange?: (profileId: string) => void}} [handlers]
 * @returns {Promise<HTMLElement>} The element the inspector renders into.
 */
export async function renderSettingsPanel(context, handlers = {}) {
  // index.js loads and migrates the settings before it draws the panel.
  const settings = /** @type {CairnSettings} */ (context.extensionSettings[SLUG]);
  const html = await context.renderExtensionTemplateAsync(EXTENSION_PATH, "settings");
  // ST's own extensions drawer, always on the page.
  /** @type {HTMLElement} */ (document.getElementById("extensions_settings")).insertAdjacentHTML(
    "beforeend",
    html,
  );

  // The panel reports the change; index.js decides what it means.
  bind(context, "enabled", CHECKBOX, (value) => handlers.onEnabledChange?.(value));
  bind(context, "collapseSummaries", CHECKBOX, (value) =>
    handlers.onCollapseSummariesChange?.(value),
  );
  bind(context, "showInspector", CHECKBOX, (value) => toggleInspector(value));
  bind(context, "logToDisk", CHECKBOX, (value) => handlers.onLogToDiskChange?.(value));
  bind(context, "holdWorldInfo", CHECKBOX, (value) => handlers.onHoldWorldInfoChange?.(value));
  bind(context, "ownMemoryBlock", CHECKBOX, (value) => handlers.onOwnMemoryBlockChange?.(value));
  bind(context, "worldState", CHECKBOX, (value) => handlers.onWorldStateChange?.(value));
  bind(context, "keepCanon", CHECKBOX, (value) => handlers.onKeepCanonChange?.(value));
  // The budget, the pick and the examples latch are planned afresh every generation, so
  // these need no handler: a changed slot count makes the next plan's pick due (pipeline/canon-pick.js).
  bind(context, "canonSlots", wholeNumber(), (value) => handlers.onCanonSlotsChange?.(value));
  // Auto owns the number while it is on, so the box is greyed rather than ignored (D-0115).
  const syncSlotsBox = (auto) => {
    const box = /** @type {HTMLInputElement|null} */ (field("canonSlots"));
    if (box) box.disabled = Boolean(auto);
  };
  syncSlotsBox(settings.canonAuto);
  bind(context, "canonAuto", CHECKBOX, (value) => {
    syncSlotsBox(value);
    handlers.onCanonSlotsChange?.(settings.canonSlots);
  });
  bind(context, "dropExamples", CHECKBOX);
  bind(context, "fictionFrame", CHECKBOX);
  for (const key of ["memoryFraction", "canonFraction", "compactFraction"]) {
    bind(context, key, PERCENT, () => refreshBudget(context));
  }
  bind(context, "loreFraction", PERCENT, (value) => {
    refreshBudget(context);
    handlers.onLoreFractionChange?.(value);
  });
  bind(context, "rawWindow", wholeNumber({ min: 1 }));
  bind(context, "step", wholeNumber());
  bind(context, "debugLogging", CHECKBOX, (value) => setDebugEnabled(value));

  populateProfiles(context, settings.memoryProfileId);
  bind(context, "memoryProfileId", SELECT, (value) => {
    noteSharedProfile(context);
    handlers.onMemoryProfileChange?.(value);
  });
  noteSharedProfile(context);
  refreshBudget(context);
  // A new choice is a fresh start: what a provider refused before is asked again (D-0088).
  bind(context, "memoryReasoning", SELECT, () => {
    /** @type {CairnSettings} */ (context.extensionSettings[SLUG]).reasoningRefused = {};
    context.saveSettingsDebounced();
  });
  bindPrompt(context, "summaryPrompt", DEFAULT_SUMMARY_PROMPT);
  bindPrompt(context, "indexPrompt", INDEX_PROMPT);
  bindPrompt(context, "canonPrompt", CANON_PROMPT);
  bindPrompt(context, "statePrompt", STATE_PROMPT);

  toggleInspector(settings.showInspector);
  // settings.html carries it, and the template was inserted above.
  return /** @type {HTMLElement} */ (document.getElementById(`${SLUG}_inspector`));
}

function toggleInspector(visible) {
  const block = document.getElementById(`${SLUG}_inspector_block`);
  if (block) block.hidden = !visible;
}

const maxPromptTokens = createMaxPromptTokens();

/** The budget table's token column, and which cell each figure goes in. */
const BUDGET_CELLS = {
  maxPrompt: "budgetMaxPrompt",
  memory: "budgetMemory",
  canon: "budgetCanon",
  compact: "budgetCompact",
  full: "budgetFull",
  lore: "budgetLore",
  margin: "budgetMargin",
  rest: "budgetRest",
};

/**
 * Fills the budget table's read-only cells: each share's ceiling at this context size
 * (D-0098). Called again when ST switches profile or starts a generation, so a changed
 * context size shows up by the next one.
 * @param {StContext} context SillyTavern.getContext()
 */
export async function refreshBudget(context) {
  if (!field("budgetMaxPrompt")) return;
  /** @type {Partial<CairnSettings>} */
  const settings = context.extensionSettings[SLUG] ?? {};
  const ceilings = budgetCeilings({
    maxPromptTokens: await maxPromptTokens(context),
    memoryFraction: settings.memoryFraction,
    canonFraction: settings.canonFraction,
    compactFraction: settings.compactFraction,
    loreFraction: settings.loreFraction,
  });
  for (const [key, id] of Object.entries(BUDGET_CELLS)) {
    const cell = field(id);
    if (cell) cell.textContent = ceilings[key].toLocaleString();
  }
  const restShare = field("budgetRestShare");
  if (restShare) restShare.textContent = String(ceilings.restShare);
  const marginShare = field("budgetMarginShare");
  if (marginShare) marginShare.textContent = String(Math.round(MARGIN_FRACTION * 100));
}

/**
 * Shows the note under the profile picker when Cairn shares the chat's profile.
 * Called again when ST switches profile, so the note follows the top bar (D-0097).
 * @param {StContext} context SillyTavern.getContext()
 */
export function noteSharedProfile(context) {
  const note = document.getElementById(`${SLUG}_sharedProfileNote`);
  if (note)
    note.hidden = !sharesChatProfile(context, context.extensionSettings[SLUG]?.memoryProfileId);
}

/**
 * Lists Connection Manager profiles and stays empty-by-default rather than guessing:
 * the user chooses, even when the choice is the chat's own profile (D-0097).
 */
function populateProfiles(context, selectedId) {
  const select = field("memoryProfileId");
  if (!select) return;

  const profiles = context.extensionSettings.connectionManager?.profiles ?? [];
  const options = ['<option value="">— none selected —</option>'];
  for (const profile of profiles) {
    const selected = profile.id === selectedId ? " selected" : "";
    options.push(
      `<option value="${escapeHtml(profile.id)}"${selected}>${escapeHtml(profile.name)}</option>`,
    );
  }
  select.innerHTML = options.join("");
}

/**
 * Shows the default rather than an empty box, so there is something to edit, and
 * stores the default as empty, so an unedited prompt keeps following the default.
 */
function bindPrompt(context, key, fallback) {
  const input = /** @type {HTMLTextAreaElement|null} */ (field(key));
  if (!input) return;
  const store = (value) => {
    context.extensionSettings[SLUG][key] = value.trim() === fallback.trim() ? "" : value;
    context.saveSettingsDebounced();
  };

  input.value = context.extensionSettings[SLUG][key] || fallback;
  input.addEventListener("input", () => store(input.value));
  field(`${key}Reset`)?.addEventListener("click", () => {
    input.value = fallback;
    store(input.value);
  });
}

/**
 * One control, bound to its setting: it shows the stored value, and a change stores what
 * the control reads, shows that back (so a clamped number reads as stored), saves, and
 * tells the caller.
 *
 * @param {{show: (input: HTMLElement, value: unknown) => void, read: (input: HTMLElement) => unknown}} kind
 * @param {(value: any) => void} [onChange] Gets the value as `kind` reads it.
 */
function bind(context, key, kind, onChange) {
  const input = field(key);
  if (!input) return;
  kind.show(input, context.extensionSettings[SLUG][key]);
  input.addEventListener("change", () => {
    const value = kind.read(input);
    context.extensionSettings[SLUG][key] = value;
    kind.show(input, value);
    context.saveSettingsDebounced();
    onChange?.(value);
  });
}

const CHECKBOX = {
  show: (input, value) => {
    input.checked = Boolean(value);
  },
  read: (input) => input.checked,
};

/**
 * A whole number of tokens, never negative and never NaN: a blanked box reads as
 * 0, which is the same "no cap" ST's own field means (src/prompt/lore-cap.js).
 */
const wholeNumber = ({ min = 0 } = {}) => ({
  show: (input, value) => {
    input.value = String(value ?? 0);
  },
  read: (input) => Math.max(min, Math.floor(Number(input.value)) || 0),
});

/**
 * A share, shown as a whole percent and stored as a fraction, so the budget reads it as
 * the constant it replaced. Held under 90%: a block that takes the whole prompt leaves
 * nothing for the story.
 */
const PERCENT = {
  show: (input, value) => {
    input.value = String(Math.round((value ?? 0) * 100));
  },
  read: (input) => Math.min(90, Math.max(0, Math.round(Number(input.value)) || 0)) / 100,
};

const SELECT = {
  show: (input, value) => {
    if (input.options.length && value !== undefined) input.value = value;
  },
  read: (input) => input.value,
};

function field(key) {
  return document.getElementById(`${SLUG}_${key}`);
}
