# Plan: the memory block on chat completion

**Status: built 2026-12-01 as D-0111, steps 0-7. Waiting on step 8, the live check.** For
issues [#32](https://github.com/ember-and-ink/cairn-memory/issues/32) and
[#40](https://github.com/ember-and-ink/cairn-memory/issues/40). Once the live check passes,
this file moves to the archive, as the P4 and P5 plans did; the decision entry is the record.

Citations are against the ST checkout at **1.19.1 (`82b64a45c`)**. Every line Cairn already
cites is unchanged since 1.19.0: the only cited frontend file 1.19.1 touches is
`public/scripts/chats.js`, at line 621, below our only citation there (`:157`).

## The problem

Cairn does not rebuild the prompt. It writes one extension prompt for the memory block
(`src/prompt/injector.js` `park`), one for the world state, the ignore flags, the lore hold,
and two settings it puts back. The trouble is where SillyTavern sends the block on **chat
completion**:

| Path            | What `IN_PROMPT` becomes                                                                                                                                                                                                           | Where it lands                                                            |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Text completion | `afterScenarioAnchor` (`public/script.js:4701`), the story string's `{{anchorAfter}}`, which ST appends if a template drops it (`public/scripts/power-user.js:1977-1978`)                                                          | After system, card and persona; before examples and chat. Correct.        |
| Chat completion | `'end'` (`public/scripts/openai.js:1145`), then `injectToMain` (`:1265`) via the relative-extension loop (`:1304-1307`). A disabled Main gets an empty stand-in so this still works (`public/scripts/PromptManager.js:1532-1536`). | Appended to the **Main Prompt**, wherever the user dragged it. Issue #32. |

So on chat completion the block follows Main. A preset that keeps its real instructions in a
custom entry below Main gets 8k tokens of memory above its system prompt, and the token
breakdown calls it Main. Vanilla ST does the same to its own Summarize and Vectors.

There is no lever for an extension to own a draggable Prompt Manager entry: the marker swap at
`openai.js:1449-1452` still routes a positioned prompt into Main at `:1305`, and an
unpositioned one is filtered out at `:1454`.

## Decided

1. **Chat completion only.** The block moves to `IN_CHAT` at depth `MAX_INJECTION_DEPTH`
   (10000, `public/script.js:500`). ST splices in-chat prompts by depth from the newest
   message, so anything deeper than the history lands at its oldest end (`openai.js:867-868`):
   the top of Chat History, just after `[Start a new Chat]` (`openai.js:1078-1079`). It follows
   Chat History wherever the user drags it, and the itemization counts it there
   (`oaiConversationTokens`, `public/script.js:6006`).
2. **Text completion is untouched.** `{{anchorAfter}}` is already the right slot and is the
   layout every measurement was taken on.
3. **A fixed maximum depth, not an exact count.** Counting unblanked messages is the kind of
   index that drifts when hidden or system messages get involved; the fixed maximum is always
   the top.
4. **Role stays `system`.** On Claude, ST turns any system message after the first non-system
   one into `user` (`src/prompt-converters.js:232-253`), so there the block reads as user
   content. The world state has worked under that rule since D-0042. Note it; do not code
   around it.
5. **A missing-block guard, which warns and never repairs.** See below.
6. **No setting.** No placement knob, no "old behaviour" toggle.
7. **Macro-only placement is parked**, not built: `{{cairn_memory}}` via
   `getContext().macros.register(name, { handler, description })`
   (`public/scripts/st-context.js:245`). It reopens when a user needs the block somewhere
   other than the top of Chat History. Matt is reviewing it separately.

The order the model sees on chat completion:

```
[the user's stack: system, card, lore, persona … in their Prompt Manager order]
[Start a new Chat]
cairn_memory: established facts → recent events      ← top of Chat History
raw window (the unblanked messages)
cairn_state                                           ← depth 1 (D-0042)
the user's new message
```

**D-0019 still holds.** The block stays above the growing tail. On chat completion the cache
gets _better_: on a default preset Main comes first, so today a rebuild breaks the prefix
before the card and lore; at the top of history it breaks after them.

## The guard

**Why it is needed.** `populateChatHistory` adds messages newest-first and stops at the first
one it cannot afford (`openai.js:1070-1073`). Inside Main the block was never trimmed; as the
oldest history entry it is trimmed _first_. If that happens the messages are blanked and their
summaries are gone too: the model has forgotten everything behind the raw window. Cairn's
budget normally keeps the prompt under the context size, so this needs an overflow, but when
it happens it breaks the extension.

**What fires it.** The observer already runs `locateInjections` on every finished prompt
(`src/prompt/observer.js:78`). The guard fires when Cairn parked a block this turn, blanked at
least one message, and the block's location is `match: "none"`. It runs on both APIs, because
"something removed it" is not specific to chat completion. TauriTavern is the obvious case.

**What it does.**

- A sticky error toast, once per chat: `toastr.error(…, { timeOut: 0, extendedTimeOut: 0,
  closeButton: true })`, through a new helper in `src/util/log.js`. Reset on `CHAT_CHANGED`.
- An inspector line and a log field **every** turn it happens, so it is visible whether the
  problem is ongoing.
- No auto-degrade. Un-blanking next turn grows the prompt, which makes the likeliest cause
  worse. No repair in `CHAT_COMPLETION_PROMPT_READY` either: that is exactly the
  last-in-the-pipe behaviour this plan removes.

**The text.** One message listing every cause, most likely first. Working out _which_ cause
happened would mean matching message text in the finished prompt, and WeatherPack rewrites a
reply's `mes` after render, so a classifier would sometimes give the wrong advice.

> **Cairn's memory block didn't reach the model** — it can't see the N messages Cairn
> summarised. Usually one of:
>
> 1. The prompt went over the context limit and SillyTavern dropped the oldest history
>    first — which is where Cairn's memory sits. Raise Context Size, lower Response Length, or
>    lower the lorebook cap.
> 2. Chat History is switched off in the Prompt Manager.
> 3. Another extension, or a SillyTavern fork, removed it from the prompt.

## Build steps

0. **Pin ST 1.19.1 (`82b64a45c`).** `CLAUDE.md` §0, the pin line in `docs/st-api-surface.md`,
   and the header of `test/mocks/sillytavern.js`. The README's minimum stays 1.19.0 (D-0003):
   nothing here needs 1.19.1. `task verify-st` already reports the pin as its only problem.
1. **Placement.** In `src/prompt/assembler.js`, a pure `blockPlacement(mainApi)`: `"openai"`
   gets `{ position: IN_CHAT, depth: 10000, role: system, scan: false }`, everything else the
   current `BLOCK_PLACEMENT`. `mainApi` is read from the context each turn (it is a snapshot,
   `public/scripts/st-context.js:200`), as `src/prompt/reserves.js:272` already does. The
   injector's `park` needs no change.
2. **Guard.** The condition goes in the observer, after `locateInjections`. The sticky toast
   helper goes in `src/util/log.js`. Add a new log field, and update the field-list test with it
   (D-0083).
3. **Inspector.** `src/prompt/inventory.js` already labels position 1 `in-chat`; show depth
   10000 as "top of chat history", not as a number.
4. **`docs/st-api-surface.md`.** New rows: `MAX_INJECTION_DEPTH` (`script.js:500`), the
   in-chat splice (`openai.js:867`), `injectToMain` (`:1265`), the history budget break
   (`:1070`), `getPromptPosition` (`:1141`), `convertClaudeMessages`
   (`src/prompt-converters.js:197`), `autoFixMissingField` (`power-user.js:1977`). A Hazards
   line: a block at the top of history is the first thing trimmed.
5. **Docs that describe placement.** `docs/how-it-works.md` "Taking over the injection" (it
   says "after the story string", which is true only on text completion) and `DESIGN.md` §6's
   `IN_PROMPT` line. `docs/settings.md` is unchanged: there is no new setting.
6. **Tests.** Chat completion gets `IN_CHAT` at depth 10000 and text completion keeps
   `IN_PROMPT`. That is the new invariant: on chat completion the block never lands in Main
   (CLAUDE.md §10). The guard fires on parked + blanked + `none`; stays quiet with nothing
   blanked; fires once per chat and again after a chat change. The existing
   `test/assembler.test.js` placement assertions (`:383`, `:388-391`, `:562`) become per-API.
7. **Record and release.** The decision entry, closing #32, pointing #40 at it, and parking
   Macro-only with its reopen condition. `CHANGELOG.md`: _Changed_ — on chat completion the
   memory block sits at the top of Chat History instead of inside the Main Prompt, so it
   follows the Prompt Manager order and no longer counts as Main; _Added_ — the
   missing-block warning. Version 1.13.0 → 1.14.0 in `manifest.json` and `package.json`.
8. **Live check, three generations** (instrument, don't simulate). Chat completion through
   the local llama-server as a _Custom (OpenAI-compatible)_ source, so nothing is billed:
   1. Chat completion: Prompt Itemization shows the block under Chat History, not Main.
   2. Text completion: nothing has changed.
   3. Chat completion with Context Size forced too small: the sticky toast appears.
9. **Issues.** Draft the #32 reply (cause, fix, an invitation to check it on TauriTavern) for
   Matt to post. #32 closes on release; #40 stays open as the extension-compatibility
   umbrella, with this as its first item and Macro-only as the parked idea.

## Not changing

The world state (depth 1, D-0042). The lore hold, the examples latch and the lorebook cap,
each of which already hands control back to ST when its setting is off. The blanking, which
only ever clears its own flags. The block's text, so a chat handed over from Qvink keeps it
byte for byte (D-0040); only its position moves.

## Known costs

- **One prefix break** on the first chat-completion turn after upgrading, and whenever a chat
  switches between text and chat completion. Both are one-offs.
- **Another extension injecting at depth 10000** would share the slot, ordered by role and
  then key. Nobody does this in practice; noted, not handled.
