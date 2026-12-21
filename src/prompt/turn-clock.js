/**
 * How long a turn took, and what kind of turn it was (docs/decisions.md D-0114).
 *
 * SillyTavern's own numbers can't say it: `time_to_first_token` stops at the first stream
 * chunk (public/script.js:4037), which is often empty, and `reasoning_duration` counts
 * from the button press. So the first real text is timed here.
 *
 * Quiet and dry runs are left out: neither is a turn. Handlers only note the time, so
 * they cannot hold a generation up (CLAUDE.md §4.17).
 */
import { warn } from "../util/log.js";

/**
 * Stop is announced just after the end it caused (public/script.js:5853-5856), so the
 * finished turn is reported a moment later, with both known.
 */
const SETTLE_MS = 500;

/**
 * @param {() => StContext} getContext Returns a fresh SillyTavern.getContext()
 * @param {{now?: () => number, settleMs?: number, onEnd?: (turn: TurnTiming) => void}} [options]
 */
export function createTurnClock(getContext, { now = Date.now, settleMs = SETTLE_MS, onEnd } = {}) {
  /** @type {TurnTiming|null} */
  let turn = null;
  let running = false;

  /** `(type, params, dryRun)`, public/script.js:4481. */
  function onStarted(type, _params, dryRun) {
    if (dryRun || type === "quiet") return;
    turn = {
      type: String(type || "normal"),
      chatId: getContext()?.chatId ?? null,
      startedAt: now(),
      promptAt: null,
      textAt: null,
      endedAt: null,
      stopped: false,
      message: null,
    };
  }

  const generating = () => Boolean(turn?.promptAt && !turn.endedAt);

  /** The reply so far, on every chunk (public/script.js:4054). Empty while the model thinks. */
  function onToken(text) {
    if (turn && generating() && !turn.textAt && String(text ?? "").trim()) turn.textAt = now();
  }

  /** Thinking written into the reply looks like text until it closes (reasoning.js:555). */
  function onReasoningDone() {
    if (turn && generating()) turn.textAt = now();
  }

  function onEnded() {
    if (!turn || !generating()) return;
    const finished = turn;
    finished.endedAt = now();
    finished.message = replyIndex(finished.type);
    setTimeout(() => {
      try {
        onEnd?.(finished);
      } catch (err) {
        warn("Could not report the turn's timing.", err);
      }
    }, settleMs);
  }

  function onStopped() {
    if (turn?.promptAt) turn.stopped = true;
  }

  /** An impersonation writes to the message box, so no message is its own. */
  function replyIndex(type) {
    if (type === "impersonate") return null;
    const chat = getContext()?.chat ?? [];
    const last = chat[chat.length - 1];
    return last && !last.is_user && !last.is_system ? chat.length - 1 : null;
  }

  const handlers = () => {
    const { eventTypes } = getContext();
    return /** @type {Array<[string, (...args: any[]) => void]>} */ ([
      [eventTypes.GENERATION_STARTED, onStarted],
      [eventTypes.STREAM_TOKEN_RECEIVED, onToken],
      [eventTypes.STREAM_REASONING_DONE, onReasoningDone],
      [eventTypes.GENERATION_ENDED, onEnded],
      [eventTypes.GENERATION_STOPPED, onStopped],
    ]);
  };

  return {
    start() {
      if (running) return;
      const { eventSource } = getContext();
      for (const [type, handler] of handlers()) eventSource.on(type, handler);
      running = true;
    },

    stop() {
      if (!running) return;
      const { eventSource } = getContext();
      for (const [type, handler] of handlers()) eventSource.removeListener(type, handler);
      running = false;
      turn = null;
    },

    /**
     * The turn a finished prompt belongs to, taken once. Null for a prompt no turn asked
     * for: an extension's raw call reaches the same hooks without starting a generation.
     *
     * @returns {TurnTiming|null} The live record; its later times fill in as they happen.
     */
    promptReady() {
      if (!turn || turn.promptAt || turn.endedAt) return null;
      turn.promptAt = now();
      return turn;
    },
  };
}

/**
 * A turn's parts in milliseconds. `wait` runs to the first real text, so it is prompt
 * reading and thinking together: nothing outside the backend can tell them apart.
 * Without streaming there is no first text, and `wait` is null.
 *
 * @param {TurnTiming|null|undefined} turn
 */
export function phasesOf(turn) {
  if (!turn?.promptAt) return null;
  const { startedAt, promptAt, textAt, endedAt } = turn;
  return {
    build: promptAt - startedAt,
    wait: textAt ? textAt - promptAt : null,
    write: textAt && endedAt ? endedAt - textAt : null,
    total: endedAt ? endedAt - startedAt : null,
  };
}

/** The turn's own line in the chat's log: times and kind, never text. */
export function timingEntry(turn) {
  const phases = phasesOf(turn);
  return {
    kind: "timing",
    at: new Date(turn.endedAt ?? turn.startedAt).toISOString(),
    chat_id: turn.chatId,
    // Joins it to its generation line, whose `turn_started` is the same.
    turn_started: new Date(turn.startedAt).toISOString(),
    turn_type: turn.type,
    message: turn.message,
    stopped: turn.stopped,
    build_ms: phases?.build ?? null,
    wait_ms: phases?.wait ?? null,
    write_ms: phases?.write ?? null,
    total_ms: phases?.total ?? null,
  };
}
