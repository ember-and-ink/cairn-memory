/**
 * "Cairn: last turn", in the wand menu and as `/cairn`: a read-only popup that says why
 * a turn was slow or odd (docs/decisions.md D-0114). The settings panel's Last generation
 * stays the raw readout; this is the short one.
 *
 * `turnPopupHtml` is pure. `installTurnPopup` is the DOM glue.
 */
import { SLUG } from "../constants.js";
import { toast, warn } from "../util/log.js";
import { escapeHtml, fmt } from "./html.js";
import { describeCanon, describeIndex, describeSummaries, renderDivergence } from "./inspector.js";
import { describeReason, describeState } from "./state-section.js";
import {
  count,
  latestTurn,
  loreSummary,
  seconds,
  tokenParts,
  turnTime,
  turnTitle,
  verdict,
} from "./turn-report.js";

const BUTTON_ID = `${SLUG}_turnButton`;

const TONES = Object.freeze({
  bad: { icon: "fa-circle-exclamation", className: "poor" },
  warn: { icon: "fa-triangle-exclamation", className: "fair" },
  note: { icon: "fa-circle-info", className: "note" },
});

/**
 * @param {{snapshots: Array<Record<string, any>>, status: any}} sources The observer's
 *        snapshots for this chat, and the summarizer's `status` as it stands now.
 * @returns {string}
 */
export function turnPopupHtml({ snapshots, status }) {
  const { snapshot, earlier } = latestTurn(snapshots);
  if (!snapshot) {
    return shell(
      "",
      `<p>No turn seen since this chat was opened. Send a message, then look again.</p>${section("Memory", queueRows(status))}`,
    );
  }

  const at = new Date(snapshot.turn.startedAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  return shell(
    `${turnTitle(snapshot.turn)} · ${at}`,
    [
      renderVerdict(verdict(snapshot, earlier, status), snapshot.turn),
      section("Time", renderTime(turnTime(snapshot, earlier), snapshot.turn)),
      section("Tokens", renderTokens(tokenParts(snapshot))),
      section("Lorebook", renderLore(loreSummary(snapshot, earlier))),
      section("Memory", renderMemory(snapshot) + queueRows(status)),
      renderDivergence(snapshot.stability, snapshot.divergenceIn),
    ].join(""),
  );
}

function shell(subtitle, body) {
  return `<div class="${SLUG}-turn"><h3>Cairn: last turn</h3>
        <div class="${SLUG}-turn-sub">${escapeHtml(subtitle)}</div>${body}</div>`;
}

function section(title, body) {
  return `<section class="${SLUG}-turn-section"><h4>${title}</h4><div>${body}</div></section>`;
}

/** A fact on its own line. `label` is ours; `value` is already escaped. */
function line(label, value) {
  return `<div class="${SLUG}-turn-line"><span>${label}</span><span>${value}</span></div>`;
}

function fair(text) {
  return `<b class="${SLUG}-fair">${text}</b>`;
}

function renderVerdict(lines, turn) {
  if (!lines.length) {
    if (turn.stopped) return verdictLine(TONES.note, "Stopped before it finished.");
    return verdictLine(
      { icon: "fa-circle-check", className: "good" },
      turn.endedAt ? "Nothing unusual." : "Still writing. Nothing unusual so far.",
    );
  }
  return lines.map(({ tone, text }) => verdictLine(TONES[tone], text)).join("");
}

function verdictLine({ icon, className }, text) {
  return `<p class="${SLUG}-turn-verdict"><i class="fa-solid ${icon} ${SLUG}-${className}"></i><span>${escapeHtml(text)}</span></p>`;
}

function renderTime(time, turn) {
  if (!time) return "—";
  const usual =
    time.usual === null ? "" : ` <span class="dim">(usually ${seconds(time.usual)})</span>`;
  const end = turn.stopped ? ' <span class="dim">(stopped)</span>' : usual;
  const total = time.total === null ? "still writing" : `<b>${seconds(time.total)}</b>${end}`;

  // Without streaming nothing marks the first text, so waiting and writing are one part.
  const generating =
    time.wait === null
      ? time.total === null
        ? ""
        : line("Waiting and writing", seconds(time.total - time.build))
      : line(
          "Waiting for the first text",
          `${seconds(time.wait)} <span class="dim">reading the prompt, and any thinking</span>`,
        ) + (time.write === null ? "" : line("Writing", seconds(time.write)));
  return line("Total", total) + line("Building the prompt", seconds(time.build)) + generating;
}

/** One bar for the whole prompt, and the same numbers as text under it. */
function renderTokens({ used, limit, parts }) {
  const scale = Math.max(limit, used, 1);
  const share = (tokens) => `${Math.round((tokens / scale) * 1000) / 10}%`;
  const bar = parts
    .map(
      ({ key, label, tokens }) =>
        `<i class="${SLUG}-part-${key}" style="width: ${share(tokens)}" title="${label}: ${fmt(tokens)} tokens"></i>`,
    )
    .join("");
  const legend = parts
    .map(
      ({ key, label, tokens }) =>
        `<li><i class="${SLUG}-part-${key}"></i><span>${label}</span><b>${fmt(tokens)}</b></li>`,
    )
    .join("");

  return `${line("Prompt", `<b>${fmt(used)}</b> of ${fmt(limit)} <span class="dim">(${share(used)})</span>`)}
        <div class="${SLUG}-turn-bar" aria-hidden="true">${bar}</div>
        <ul class="${SLUG}-turn-legend">${legend}</ul>`;
}

function renderLore({ entries, tokens, cap, overflowed, added, full }) {
  if (!entries.length) return "No entries in this prompt.";

  const size = cap ? `${fmt(tokens)} of ${fmt(cap)} tokens` : `${fmt(tokens)} tokens`;
  const room = overflowed ? `, ${fair("full")}` : full ? `, ${fair("nearly full")}` : "";
  const fresh = added === null ? "" : added ? `, ${fmt(added)} new this turn` : ", none new";
  const items = entries
    .map((entry) => {
      const isNew = entry.isNew ? " <b>new</b>" : "";
      return `<li><span>${escapeHtml(entry.comment || `uid ${entry.uid}`)}${isNew}</span><b>${fmt(entry.tokens)}</b></li>`;
    })
    .join("");

  return `${line("Size", size + room)}
        <details class="${SLUG}-details"><summary>${count(entries.length, "entry", "entries")}${fresh}</summary>
        <ul class="${SLUG}-list">${items}</ul></details>`;
}

/**
 * What this prompt carried from memory.
 * @param {Record<string, any>} snapshot
 */
function renderMemory({ memory, state }) {
  if (!memory) return "";

  const range = memory.included
    ? ` <span class="dim">(#${memory.oldest}–#${memory.newest})</span>`
    : "";
  const moved = memory.evicted
    ? `rebuilt, and ${count(memory.evicted, "old summary", "old summaries")} dropped for room`
    : memory.rebuilt
      ? "rebuilt this turn"
      : memory.stepped
        ? "moved forward this turn"
        : "unchanged this turn";
  const waiting = memory.stepWaiting ? `, ${fair("waiting for a summary")}` : "";
  const held = !memory.writing
    ? "not written by Cairn"
    : !memory.included && !memory.canonAdmitted
      ? "nothing yet"
      : `${count(memory.included, "summary", "summaries")}${range}, ${count(memory.canonAdmitted ?? 0, "canon fact", "canon facts")}`;
  const placed = state?.injected
    ? `yes${state.changed ? ", changed since the last turn" : ""}`
    : state
      ? `no <span class="dim">(${describeReason(state)})</span>`
      : "no";

  return (
    line("In the prompt", held) +
    line("Memory block", moved + waiting) +
    line("World state in the prompt", placed)
  );
}

/**
 * What each queue is doing now, which may have moved on since the prompt went out. Queues
 * saying the same thing share a row, so a healthy chat is one line and trouble stands out.
 */
function queueRows(status) {
  if (!status) return "";
  const queues = [
    ["Summaries", status, describeSummaries],
    ["Index", status.index, describeIndex],
    ["Canon", status.canon, describeCanon],
    ["World state", status.state, describeState],
  ];
  /** @type {Map<string, string[]>} */
  const rows = new Map();
  for (const [name, queue, describe] of queues) {
    const text = atRest(queue) ? "up to date" : describe(queue);
    rows.set(text, [...(rows.get(text) ?? []), name]);
  }
  return [...rows]
    .map(([text, names]) =>
      line(names.length === queues.length ? "Cairn's updates" : names.join(", "), text),
    )
    .join("");
}

/** `givenUp` is a list for summaries and a flag for the rest; `pending` a count or the work. */
function atRest(queue) {
  if (!queue || queue.gate !== "ready" || queue.inFlight != null || queue.pending) return false;
  return Array.isArray(queue.givenUp) ? !queue.givenUp.length : !queue.givenUp;
}

/**
 * @param {() => StContext} getContext
 * @param {{snapshots: () => Array<Record<string, any>>, status: () => any}} sources
 */
export function installTurnPopup(getContext, { snapshots, status }) {
  let open = false;

  /**
   * Escape also stops the reply being written (public/script.js:12818), and this popup is
   * most use while one is. Kept from ST's handler; the dialog still closes on its own.
   */
  const keepEscape = (event) => {
    if (event.key === "Escape") event.stopPropagation();
  };

  async function show() {
    if (open) return;
    open = true;
    document.addEventListener("keydown", keepEscape, true);
    try {
      const { callGenericPopup, POPUP_TYPE } = getContext();
      const html = turnPopupHtml({ snapshots: snapshots(), status: status() });
      await callGenericPopup(html, POPUP_TYPE.DISPLAY, "", {
        wider: true,
        leftAlign: true,
        allowVerticalScrolling: true,
      });
    } catch (err) {
      warn("Could not show the last turn.", err);
      toast("Cairn could not show the last turn; see the console.");
    } finally {
      document.removeEventListener("keydown", keepEscape, true);
      open = false;
    }
  }

  try {
    // ST adds the menu before it loads any extension (public/script.js:775, :780).
    const menu = document.getElementById("extensionsMenu");
    if (menu && !document.getElementById(BUTTON_ID)) {
      const button = document.createElement("div");
      button.id = BUTTON_ID;
      button.className = "list-group-item flex-container flexGap5 interactable";
      button.tabIndex = 0;
      button.title = "What Cairn did on the last turn, and where its time and tokens went";
      button.innerHTML = `<div class="fa-solid fa-layer-group extensionsMenuExtensionButton"></div><span>Cairn: last turn</span>`;
      button.addEventListener("click", show);
      menu.appendChild(button);
    }

    const { SlashCommandParser, SlashCommand } = getContext();
    SlashCommandParser.addCommandObject(
      SlashCommand.fromProps({
        name: SLUG,
        // Not awaited: a script that runs it should not wait for the popup to close.
        callback: () => {
          show();
          return "";
        },
        helpString:
          "Show what Cairn did on the last turn: how long it took, where the tokens went, and the state of the lorebook and memory.",
      }),
    );
  } catch (err) {
    warn("Could not add the last turn popup.", err);
  }
}
