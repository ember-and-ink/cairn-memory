# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

**Breaking means the stored data shape changed**, not the API — a major bump is
about your accumulated memory, not our internals (CLAUDE.md §8.32).

## [Unreleased]

### Added

- **Canon entries: Auto.** Canon now sizes itself to the story: 3 entries early on,
  growing slowly with the story's major moments, to about 13 at 46 messages and 22 at 100.
  It is on by default. Untick **Auto** to set the number yourself, now up to 40. A short
  chat no longer gets fifteen entries padded with near-duplicates.

- **Cairn: last turn**, a popup in the wand menu and on `/cairn`. It says why the last
  turn was slow, if it was, then shows its time, its tokens, its lorebook and what Cairn's
  memory is doing. It only reads: nothing in it changes a setting or calls a model. The
  log on disk gains the same numbers, and a lorebook entry that breaks the prompt is now
  named.

- **A warning when the memory block doesn't reach the model.** If Cairn has held messages
  back but its memory block is missing from the finished prompt, an error stays on screen
  until you close it, naming the likely causes: a prompt over the context limit, Chat
  History switched off, or another extension or a SillyTavern fork removing it. The
  inspector repeats it every turn it happens.

- **Pin and edit canon.** **Edit & pin…** on the Canon card lists the chat's pinned
  facts, its current canon and the pick's runners-up, the facts that came closest to an
  entry. Pin a fact to keep it whatever the pick says; pins take entries first. Edit a
  fact to correct it: the next pick keeps your words unless the story changes them.
  Pin a runner-up to bring it in. Unpinning hands a fact back to the pick, and your
  changes go in on your next message. The canon prompt now also asks for the
  runners-up; an edited canon prompt is kept, and Reset to default picks up the new one.

- **Summaries fold**, like the World state: each one sits under a **Cairn summary**
  line that opens and closes it. **Collapse Cairn summaries automatically**, at the
  top of the settings, starts them folded; off by default.

- **A Canon card** in the settings, between What Cairn keeps and Advanced settings. It
  holds Keep canon and Canon entries, shows the open chat's canon, and has **Rebuild
  canon**: one fresh pick from the whole story, which goes in on your next message.

- **Edit the world state**: pencils on the newest World state open the scene
  (location, weather, who is present) and each character's hair and outfit. An empty
  box means "Not described"; the state then reads "(edited)" and the next update
  builds on it. It can't be edited while Cairn is updating it.

- **Edit a summary**: a pencil at the end of each Cairn summary opens it for editing.
  The new wording reaches the next prompt and the summary reads "(edited)". Up to
  1,500 characters; it can't be edited while Cairn is writing a new one.

- **Tell it the chat is fiction**, under Memory model, on by default: each memory
  request starts by telling the memory model that the chat is a collaborative story,
  and that the task is to keep a record of it. It only says what the material is. If
  the model still declines, Cairn does not argue with it.

- **Drop example dialogue once summarised**, a switch for what Cairn already did:
  on by default; off leaves SillyTavern's own example-messages setting alone.

- **Adopt this chat**, in a collapsed section of the settings panel. It walks a chat
  started before Cairn from its first message: takes Qvink's summaries as its own,
  summarises what has none, then indexes the story and re-picks canon a step at a
  time, carrying the canon forward. It says how many calls it will make and asks
  first, and it can be stopped between calls.
- **Redo from scratch**, beside it: the same walk, but every message is summarised
  again even where Qvink or Cairn already has, and the index and canon are rebuilt
  from nothing. For an old chat you want redone on today's memory model.
- **Every memory call is logged.** With the inspector log on, each summary, state,
  index and canon call writes its own line: what it was for, whether it was written,
  failed or thrown away and why, how long it took and how big it was. Before this an
  adoption left no trace in the log, because it makes no generation.
- **A failed memory call logs where its reply broke**: the parse error and a short
  window of the reply around it, so a malformed reply can be told from a cut-off one.
- `scripts/replay-canon.mjs`, the same walk offline over the stage 0 fixture, scored
  against the yardstick as 0d was.

### Changed

- **The Canon card folds its list away**, with one bullet per fact, under a line that
  says how many entries are in the prompt and, under Auto, how many major moments it was
  sized from.

- **Cairn now needs SillyTavern 1.20.0 or newer.** 1.20 changed how lorebook entries are
  ordered, and Cairn follows the new order. On 1.19, held lore in an outlet prints newest first.

- **Held lorebook entries keep their place.** New lore joins the end of the lorebook text
  instead of being sorted into the middle or the top, so what is already in the prompt stays
  put. Entries that share an inclusion group no longer swap at random from turn to turn: the
  one in the prompt stays until Cairn next rebuilds its memory block. Both could make the
  whole prompt be read again on most turns of a chat with a detailed lorebook.

- **On chat completion the memory block sits at the top of Chat History**, not inside the
  Main Prompt. It now follows wherever you put Chat History in the Prompt Manager, stays
  below your own system prompt entries, and counts as Chat History in the token breakdown
  rather than as Main. Text completion is unchanged.

- **Canon keeps what a story turns on.** The canon prompt now keeps a relationship that has
  changed for good and where the story has moved to, gives one thing one fact, and states it
  as it stands now — "the boat sank", never "she owns a boat" once it has sunk. If you have
  edited the canon prompt, yours is kept; **Reset to default** takes the new one.

- **Canon keeps up with the story.** Canon is picked again about once a step, each pick
  starting from the canon so far, and a newer pick reaches the prompt at the next step
  instead of waiting for a page reload or for the memory block to fill. In a roomy chat
  canon could otherwise stay as it was for a whole sitting. Rebuild canon asks sooner.

- **The world state lists who is present under a `Present:` heading**, one line per
  character, instead of a `Present:` line of names followed by the same names again.
  The roleplay model gets the same facts in fewer tokens; the first prompt after
  updating misses the cache at the state.

- **The lorebook cap is a percentage now**, 11% of the prompt by default, so it grows
  with your context: the same 3,500 tokens at 32k, about 14,000 at 128k. Turning
  Cairn off, or setting it to 0, gives SillyTavern its previous World Info budget
  cap back. An existing cap moves to the 11% default.

- **The memory budget is a table** that is always open under Advanced settings:
  the percentages you set, the tokens each comes to at your context size, and the
  rows that make it add up. Diagnostics is now a fold like Memory prompts.

- **Logging each generation to disk is off by default.** It is a diagnostic. An
  install that had it on keeps it on.

- **Cairn's memory profile can be the one your chat uses.** The toast that fired
  when they matched is gone. A quiet note under the connection profile picker now
  says a general-purpose model is fine for both, and that a roleplay finetune is the
  one to swap out. A cheaper separate profile is still a good way to save money.

- **The README is now a short quick start.** The full settings reference moved to
  `docs/settings.md`, the Qvink handover to `docs/qvink-handover.md`, and
  `docs/README.md` indexes the rest. The P4 and P5 phase plans and the naming notes
  are gone from `docs/`; every decision in them was already in `docs/decisions.md`,
  and the code cites those entries now.

- **The settings panel is regrouped and shorter.** **Memory model** (connection
  profile, reasoning), then **What Cairn keeps** (the feature switches), with the
  budget, prompts, adopt and diagnostics folded under **Advanced settings** and
  the inspector folded under **Last generation**. The lorebook cap moved into the
  memory budget. Renamed: _Write the memory block_ is **Replace old messages with
  summaries**, _Keep the world state_ is **Track the world state**, _Canon lines_
  is **Canon entries**, _Hold World Info entries_ is **Hold lorebook entries**,
  _Show inspector_ is **Show last generation**. Nothing stored changed.
- The world state in the inspector is in the chat's font, not monospace.
- **The index, canon and world state prompts are laid out for lighter models**: the
  task, the fields one by one, one complete example reply, then your chat, then a
  one-line ask. They also say to write speech inside a value in single quotes, the
  likeliest reason a reply's JSON would not parse. If you have edited any of these
  prompts, your edit is kept; clear it to get the new default.
- **Memory calls ask the model not to reason.** On an OpenRouter memory profile a
  reasoning model spent its whole reply budget thinking, came back empty, and was
  billed for it: in one chat GLM-5.3 cost ten times what GLM-4.7 did for worse
  results. Cairn now asks for no reasoning on OpenRouter; on other sources, turn it
  off in the profile's preset. An empty or cut-off reply now says this in its toast.
  Some providers cannot stop a model reasoning and refuse the request; Cairn then asks
  for less, then for whatever the preset says, and remembers that for the session.
- **A failing index batch gives up after three tries.** It used to be retried after
  every reply, because each new summary made it count as a new batch.
- **The inspector log names the memory model** (`memory_model`) and whether Cairn
  asked it not to reason (`memory_reasoning`).

- **Opening a chat no longer makes any memory calls.** Cairn used to catch up on
  leftover work the moment a chat opened, so clicking the wrong character cost
  money. It now waits until you send, generate, edit or resummarise in that chat.
- **A "Memory model reasoning" setting**: None (the default), Low, or the profile's
  own preset. If a provider refuses None, Cairn remembers it for that model, so
  later page loads don't pay for the refusal again.
- **Debug logging shows what the queue sends and why**: which event started it,
  which kind of call, and the reasoning effort asked for.
- **A button to rebuild the world state on a message** (stacked boxes), beside
  **Summarise with Cairn** (stacked cubes), for a state that failed or went missing.
- **The world state shows a spinner while it is written**, after a reply or from
  the rebuild button, instead of appearing silently.
- **The inspector log counts thrown-away replies.** A reply that arrives after its
  messages changed is discarded rather than stored; each kind now logs how many it
  discarded and why (`state_discarded`, `state_last_discard`, and the same for
  summaries, the index and canon), so a missing world state can be explained.

### Fixed

- **Editing a message while a reply streams no longer updates the world state early.**
  The edit woke Cairn, which read the half-written reply and mostly copied the previous
  state. The state now waits for the reply to finish; the edit's summary still goes
  straight away (#39).

- **Established facts under a message wrap and match the world state.** They were drawn
  in a large monospace font that didn't wrap, so on a narrow screen most of each line was
  cut off (#34).

- **A character who leaves and comes back keeps their hair and outfit.** They start from
  how they were last seen instead of from nothing.

- **The world state always has the same shape.** Location, weather, and each present
  character's hair and outfit always get a line, reading "Not described" where nothing is
  known yet. Before, a present character could have no line at all. A memory model's
  "Unspecified" or "Not mentioned" no longer overwrites a detail the story already
  established. The world state prompt also tells the model not to guess, and to give the
  weather outside when the scene is indoors.
- **Fewer failed index, canon and world state calls.** A model that finished its reply
  but dropped one closing bracket, or wrote a full-width `，` between fields, now has
  its reply read as meant. A reply that was really cut off is still rejected.
- A reply with mismatched brackets is reported as unreadable, not as cut off, so its
  toast no longer advises turning reasoning off.

- The inspector's "Cap from" line said the block's share was 35% whatever the setting
  held. It now names the share you set.
- **The world state stopped updating alongside WeatherPack** or any extension that
  tidies a reply's markdown after it arrives. Cairn read the reply before the tidy,
  saw it change, threw the update away and did not try again until the next reply,
  so the state went stale and then vanished at the next memory step. Cairn now reads
  the reply after it is shown, and reads again at once if a message changes under it.
- Switching chats now resets the index counters, as it already did the others.

- **The inspector log is one file per chat, and it keeps growing.** Each chat
  writes to its own `cairn-<chat>-<id>.jsonl` and every session adds to it, so a
  chat played over several evenings reads as one trail. It used to be a single file
  that was rewritten from scratch whenever you switched chats. Every line now says
  which chat and which session wrote it.
- **A memory model that writes a little long no longer loses the line.** Index
  records and canon facts used to be thrown away if they ran past the length the
  prompt asks for, which cost some models half their index. Now anything up to half
  again that length is kept as written, and anything longer is cut at a word.
- **Canon is picked without the index's labels.** Lower-tier models treated a
  record's kind as a rule even when told it was a hint, and passed over the facts
  it had labelled as small. The pick now reads the records without it.

- **Canon is now chosen from the whole story, not from what is about to be
  forgotten.** Cairn used to ask, just before old summaries were dropped, whether
  any of them said something permanent — which meant it only ever saw the handful
  of scenes on their way out, and most of those are scenery. It now reads the
  compact record of _every_ summary in the chat at once and asks for exactly N
  facts: the few the rest of the story cannot be understood without. Choosing a
  fixed number is what stops a smaller model calling everything important.
- **A canon fact is no longer permanent.** Each fact records which summaries it
  came from, so re-summarising a message, editing it, or branching away removes the
  facts that rested on it, and the next pick fills the slots again. Facts you have
  already accumulated keep working and simply cannot be removed that way.
- **New setting: Canon lines** (default 10). How many facts to keep at the head of
  the block. The spine of a story does not grow as the story does, so a long chat
  wants about the same number as a short one.

### Added

- **The canon is shown as text in the panel.** What the prompt carries, what the
  cap left out, and a newer pick waiting for the next rebuild.
- **The budget is in the settings.** The memory block's share of the prompt,
  canon's share of the block, the one-line summaries' share, how many recent
  messages stay in full, and how many build up before they are summarised. The
  defaults are the numbers Cairn used before.
- **Every memory prompt is editable.** The index, canon and world-state prompts
  join the summary prompt, each with **Reset to default**, and each falls back to
  its default if an edit loses the placeholder it needs.

- **The panel now shows the index and the two fidelities.** How many summaries have a
  compact record and what kinds they were read as; how much of the block is held in
  full against shortened, and how many were shortened this turn; how many canon slots
  the pick filled; and whether example dialogue has been dropped yet. Anything that has
  not happened yet shows nothing at all, so a chat that has never indexed looks exactly
  as it did.

- **The memory block now holds two fidelities, so old scenes fade instead of
  vanishing.** A fixed part of the block is kept for one-sentence versions of older
  summaries: when a summary no longer fits in full it is shortened rather than
  dropped, and only when the compact tail is also full does anything leave the block
  at all. On the chat this was measured against it roughly doubles how much of the
  story the block carries — about 86 summaries where it held 51 — for the same
  tokens. The short version comes from the compact record Cairn writes beside each
  summary, so the longer memory costs no extra call to your memory model. Until
  those records exist, full summaries keep the whole block, and a summary with no
  record behind it is dropped exactly as it was before.
- **Cairn reads each summary into a compact record.** One small record per summary,
  written on the same message, holding who it was about, what happened, what
  lastingly changed, why, anything the summary says was already true, and the
  one-sentence version the block uses. It rides the same queue as summaries, in
  batches, after them, and a failed batch changes nothing at all. These records are
  what the next release derives long-term canon from.

- **Lorebook cap.** A new setting, in tokens, for the most of the prompt your
  lorebook may take. SillyTavern has always had this cap and ships it at 0 — no
  cap — so only its 25% budget binds, and on a large book that is more than the
  character card costs and more than the whole memory block gets. Cairn defaults
  it to **3,500** and hands the difference to memory. Set it to 0 to leave
  SillyTavern's budget exactly as it was. It is SillyTavern's own setting, so it
  applies to every chat and is saved with the rest of your settings — that is why
  it is a number you can see and change rather than something Cairn decides.

### Changed

- **Your stored memory moves to version 4.** Older chats are read and carried
  forward exactly as they were — nothing is re-summarised and nothing is lost —
  and a chat written by a newer Cairn than yours is left alone rather than
  overwritten. The new version holds one compact record per summary. A record is
  tied to the summary it was read from, so re-summarising a message or editing it
  clears the record too, and it is written again from the new summary.
- **Example dialogue is dropped once summaries stand in for messages.** A card's
  example messages say how a character _would_ speak in a situation that never
  happened, and they do not move as the character develops — thirty turns of
  someone growing into confidence are contradicted by examples that still show
  them meek. Once any message behind the raw window carries a summary, the real
  messages say it better, so Cairn switches SillyTavern's own **Strip Examples**
  behaviour on and the card's examples leave the prompt for good. On the run's
  card that is about 2,176 tokens, 49% of the card, handed back to memory. It
  latches: it happens once per chat, never flips back while you play forward, and
  a branch taken before the first summary correctly gets its examples again.
  **Your saved setting is not changed** — the switch lasts for the session, so a
  brand-new chat still opens with its examples, which is the one place they earn
  their tokens. SillyTavern's own dropdown still shows what you chose; Cairn's
  inspector says when it is stripping.
- **The raw window is narrower: 8 messages behind the threshold, advancing in
  8s.** It was 10 and 10. The window swings between 8 and 15 messages instead of
  10 and 19, which is the six-to-ten-message lag that reads correctly in play,
  and it hands the memory block about 1,855 tokens it was reserving to carry
  prose the summaries already carry.
- **The held World Info set is re-checked against SillyTavern's lorebook budget,
  and only on a rebuild turn.** Cairn holds every lorebook entry that has ever
  fired so a missed keyword scan cannot make the block vanish, which means the
  set only ever grows. Once it outgrows the budget SillyTavern drops the tail
  itself, and it picks where the tail starts from a count taken mid-scan — so the
  entry on the boundary moves turn to turn and the prompt below it is rewritten
  each time. Cairn now trims the held set to the budget itself, lowest priority
  first, on the turn the memory block is being rebuilt anyway. Between rebuilds
  nothing is ever dropped, so a keyword miss still cannot evict an entry, and an
  entry that was trimmed comes straight back if the lorebook activates it again.
  Entries set to ignore the budget are never trimmed.

## [0.10.0] — 2026-09-18

### Added

- **Keep canon.** Before the oldest summaries are dropped from the prompt to make
  room, Cairn asks the memory model which of them said something permanent — a
  death, a kinship, a promise made, a place learned, something broken or given —
  and keeps those one-liners under **Established facts** at the top of the memory
  block. It runs one see-saw step before the rebuild that would drop them, so the
  facts and the rebuild change the block together and cost one break instead of
  two, and it is the last of the three memory calls: the world state and every
  waiting summary come first. Each batch of facts is stored on the newest summary
  it read, so branches and swipes carry it correctly, and each is shown in the chat
  under that message. Canon takes at most a fifth of the memory block, and always
  less than that if the summaries would otherwise be left with under two steps of
  room. That share is settled when the block is rebuilt and held until the next
  rebuild, so the facts at the top of the block never move on an ordinary turn.
  A chat with no canon yet has exactly the memory block it had before.
  **A fact kept this way cannot be removed**, so the prompt errs towards keeping
  fewer, and a fact longer than 160 characters is thrown away rather than shortened.
  On by default, and inert until a memory connection profile is chosen.
- New log fields: `memory_canon_facts`, `memory_canon_admitted`,
  `memory_canon_tokens`, `memory_canon_cap`, `memory_canon_limited_by`,
  `memory_canon_full`, `memory_canon_spilled`, `memory_canon_through`,
  `memory_canon_cap_applied`, `memory_scene_cap`, `memory_step_tokens`, and the
  `compaction_*` group for the pass queue.
- The inspector gains a **Canon** line in the memory block section, a **Scene
  budget** line saying what the summaries were fitted to, and a **Canon** section
  under the summaries with the pass tally: facts promoted, facts canon already
  held, and facts the parser refused.

### Changed

- **Stored data is now version 3.** A canon batch is written to
  `message.extra.cairn.canon` alongside the summary and the world state. Chats
  written by an earlier version are read unchanged and upgraded by the next write —
  nothing is lost and nothing needs converting.

- Cairn writes its own summaries. After each reply, and as soon as you edit a
  message, it summarises the messages waiting for one, one request at a time, through the **Memory connection**
  profile, and stores each summary on its message in `message.extra.cairn`. It
  starts after the newest summary your existing extension wrote, and waits while
  Qvink Memory is enabled with Auto Summarize on. A failed summary writes nothing and warns
  once per run of failures. A message that fails three times is skipped for the
  session, and the memory step waits before it. **Back up your chats before
  turning off Qvink's Auto Summarize**: this is the first version that writes to
  message data.
- **Summary prompt** setting. `{{message}}` is the message and `{{history}}` is
  the summaries before it, with Qvink's `{{#if history}}` syntax, so a Qvink
  prompt can be pasted in unchanged. Left unedited, it follows the built-in
  default. **Reset to default** restores it.
- Cairn's summaries appear under their messages, as Qvink's do. The message being
  summarised shows that a request is out, the ones behind it show they're
  waiting, and a failed summary shows why and whether it will be retried.
- **Summarise with Cairn** in each message's actions menu writes that message's
  summary again, replacing Cairn's or Qvink's. A failure keeps the old one. It
  also works on the newest message and on a message Cairn gave up on.
- Qvink's summaries appear under their messages as `Qvink:` while Qvink isn't
  drawing its own.
- Each message that carries a world state shows it under the message, in a
  collapsed **World state** section.
- The inspector has a **Summaries** section that updates as summaries are written.
  It shows what Cairn is doing or waiting on, what the open chat has cost
  (summaries, requests, failures, time, estimated tokens), and any message it gave
  up on. The memory block section says who wrote the summaries in it and whether
  a step is waiting.
- **Cairn keeps the world state**: where the scene is, the weather, who is there,
  and each character's hair and outfit. After each reply, and as soon as you edit a
  message, it updates the state through the **Memory connection**, before the
  summaries, and stores it on the newest message it read, in
  `message.extra.cairn.state`. Each update asks for the whole record back, so a
  field that was missed once is asked for again every turn until it is filled. A
  field is never cleared: what the model leaves out, sends blank or writes too long
  keeps the value it had. The characters the model lists are the ones present, so a
  character leaves by being left out. The state goes into the prompt just above your
  newest message. Swipes, edits, deletions and branches fall back to the previous
  state on their own. A failed update writes nothing and warns once per run of
  failures. Cairn does nothing with the state while WTracker or WTrackerLite is
  loaded.
- **Keep the world state** setting, on by default. It does nothing until a memory
  profile is chosen.
- The inspector has a **World state** section: what the state queue is doing, the
  state as the last prompt carried it, its depth and size, and the open chat's
  requests, failures, dropped fields, time and tokens.
- Log fields `state_*`: whether a state went in and why not, its depth, size,
  whether it changed and the kinds of change, and the state queue's gate, in
  flight, pending, given up and running totals. The state's text is never logged.
- Log fields `memory_source` (now `qvink`, `cairn` or `mixed`),
  `memory_cairn_scenes`, `memory_step_waiting`, `prompt_near_limit`, and
  `summary_*`: gate, in flight, pending, given up, and running totals of calls,
  writes, failures, time and tokens. `summary_prompt_default` is also new.

### Changed

- **Cairn no longer mirrors Qvink Memory.** The block uses Qvink's default
  template, separator and placement as Cairn's own, whatever Qvink's settings
  say, and Cairn no longer waits to match Qvink's block byte for byte before
  taking over. A disabled or uninstalled Qvink counts as silent: its leftover
  **Auto Summarize** and **Exclude messages after threshold** settings are
  ignored, so Cairn writes the block and the summaries straight after a reload.
  If your Qvink template, separator or prefill display wasn't the default, the
  block's wording changes and the first turn rebuilds. The inspector no longer
  shows the byte-for-byte match, and the handover reasons `unproven` and
  `unplaced` are gone. Log fields `memory_placement`,
  `memory_placement_defaulted`, `memory_fidelity`, `memory_fidelity_resolved`,
  `memory_fidelity_diverge_at` and `memory_live_chars` are gone.
- **The memory block's cap is 35% of the max prompt, or less when the rest of the
  prompt needs the room.** It replaces Qvink's short-term limit, which Cairn no
  longer reads, and there is still no setting. Cairn now reserves what your
  character card, lorebook, raw history and world state can cost — each worked out
  from the chat and your settings, never measured from a prompt that went out —
  and the block gets what is left, down to a floor of 10% of the prompt. On a
  chat with a large card and lorebook on a small context this is about half the
  old cap, which is the space SillyTavern was already taking from the card's
  example messages and the oldest raw messages without saying so. The cap changes
  only when one of those inputs does; a fall costs one rebuild at most and a rise
  costs nothing. The first turn after updating rebuilds the block and may drop a
  lot of summaries. The log field `memory_cap_type` is gone.
- The inspector's memory section says where the cap came from and what each
  reserve costs, and warns when a chat is starved — its card, lorebook and history
  leave the block less than a tenth of the prompt.
- Log fields `budget_*`: `limited_by`, `share`, `room`, `minimum`, `margin`,
  `card`, `lore`, `lore_bound`, `window`, `window_now` and `state`.
- A memory step now waits for a missing summary. The block stays where it is
  instead of moving past a message with no summary, so no message leaves the
  history without a summary to replace it. This can't happen while your
  summarising extension keeps up, because Cairn only waits on messages after
  the newest one that extension summarised.
- Cairn reads its own summaries from `message.extra.cairn` alongside your
  existing ones, and prefers its own when a message has both. A summary whose
  message has been edited is ignored until it is written again.

## [0.9.0] — 2026-09-16

### Changed

- **The memory block is a function of the chat.** Its cap is the short-term limit
  already set in the summarising extension (tokens, or percent of the prompt), and
  nothing measured from a previous prompt feeds back into the next plan. The first
  turn of a session rebuilds the block and trims it to half the limit; from the
  second turn on it is byte-identical until a step appends to its end
  (`docs/decisions.md` D-0033). This replaces the measured budget, the growth
  projection and the half-budget first-turn estimate, which together took a
  reloaded page four turns to reach a stable prefix. Log fields
  `memory_cap_estimated`, `memory_evicted_provisionally` and `memory_other_tokens`
  are gone; `memory_cap_type` is new.
- The recommended memory model is now a strong one, GLM-4.7 class or better
  (`docs/decisions.md` D-0036).

### Fixed

- The inspector no longer counts a block parked for a macro ("Macro Only") as a
  second writer. SillyTavern never places it, so after a handover the panel
  warned about two writers and the log said `writers: 2` while Cairn was the only
  one writing. Parked injections are still listed.

## [0.8.0] — 2026-09-15

### Added

- **Cairn writes the memory block** (`src/prompt/injector.js`). The plan is made
  in the generate interceptor, ahead of prompt assembly, and parked with
  `setExtensionPrompt` at the same position, depth and role the existing memory
  extension used — so the handover changes who writes and nothing else
  (`docs/decisions.md` D-0027).
- **Cairn holds summarised messages out of the sent history**, taking over the
  blanking threshold as well as the injection (D-0020). Written in place on the
  live chat with SillyTavern's own ignore flag; nothing is cloned and nothing
  reaches the saved chat.
- The block's placement is mirrored from the other extension only when it names a
  position SillyTavern actually collects. "Macro Only" — the setting the handover
  asks you to change — is not a placement, so Cairn uses its own default and says
  so in the panel. It refuses to hold messages back at all if its block would not
  be placed (`docs/decisions.md` D-0029). Log fields `memory_placement`,
  `memory_placement_defaulted`.
- **The handover gate** (`src/prompt/handover.js`). Cairn writes only when the
  setting is on, the other extension is placing neither of its injections and has
  stopped excluding messages, and our render of its own block has matched it byte
  for byte in this chat. Otherwise it plans and measures as before, and the
  inspector names the switch it is waiting for.
- **Setting: "Write the memory block"** (on by default; the gate still decides
  each turn).
- Inspector: a "Writing" line saying whether Cairn is the writer this turn and,
  when it is not, why; log fields `memory_writing`, `memory_handover`,
  `memory_blanked`, `memory_cap_estimated`.

### Changed

- The memory block is planned once per turn in the interceptor rather than after
  the prompt has gone out; the observer now feeds its measurement back for the
  next turn's budget.
- On the first turn of a chat — before any prompt has been measured — the block is
  capped at half the prompt budget rather than all of it, and any eviction that
  cap causes is **provisional**: the block is cut to fit for that turn, but the
  summaries come back on the first measured turn that has room for them
  (`docs/decisions.md` D-0028). Log field `memory_evicted_provisionally`.
- The fidelity check resolves a template's macros before comparing, so a template
  carrying `{{char}}` is no longer a permanent false divergence. Its log field
  `memory_fidelity_approximate` is now `memory_fidelity_resolved`.
- The generate interceptor is now `cairn_intercept` (it was
  `cairn_holdWorldInfo`); it carries both writes.

## [0.7.0] — 2026-09-15

### Added

- **Cairn now plans the memory block, and the inspector shows what it would
  inject.** It reads the summaries Qvink Memory has already written and works out
  which of them belong in the prompt — but it does not inject anything yet. The
  panel and the log carry the plan beside the block that is actually there, so
  the change can be measured before it is made.
- **The block's two cadences are separated.** Summaries enter the block in steps,
  and old ones are dropped only when the prompt genuinely cannot hold them —
  where today both happen at once. The point is where the prompt breaks: a step
  now adds to the _end_ of the block, leaving the beginning where the model
  already has it cached, instead of rewriting the block from its first character
  and everything below it with it. Simulated over 170 turns, that is 2 full
  rebuilds instead of 90.
- **How much room the block gets is worked out, not configured.** Cairn asks
  SillyTavern how large the prompt may be and subtracts what the rest of the
  prompt measured last turn. No new setting.
- The inspector reports where in the block the first change fell — near the end is
  the whole point of this release — and warns when the context is too tight for
  the two cadences to stay apart, which otherwise looks exactly like working.
- The inspector also says whether Cairn's version of the block matches Qvink's
  byte for byte. Cairn will not take over the injection until it does.

## [0.6.0] — 2026-09-15

### Added

- **Lorebook entries no longer drop out of the prompt.** SillyTavern re-derives
  which World Info entries are active from a keyword scan over the last couple of
  messages, every turn. When that scan happens to seed nothing, the entire lore
  block vanishes — and comes back the next turn. Measured on a real chat that
  cost two full prompt rebuilds in a row, the worst event in a nine-turn run and
  worse than the summary see-saw it was masking. Cairn now remembers which
  entries have activated and pushes them back in before each scan, so an entry
  stays once it has appeared. Add-only: nothing is evicted on a keyword miss.
- New setting, **Hold World Info entries** (on by default). Off restores stock
  SillyTavern behaviour; the inspector keeps measuring either way, so a run can
  be compared with and without it.
- Editing a lorebook releases Cairn's hold on that book, so your change shows up
  on the next turn rather than being masked by the held copy.

## [0.5.0] — 2026-09-15

### Added

- **Warns when lorebook entries share an `order` value.** ST sorts World Info
  with one key and no tiebreak, so tied entries fall back to activation order —
  which changes with the chat text. A tied block silently reshuffles itself every
  turn and invalidates everything below it. Measured on a real book: 29 of 31
  entries tied, prefix stability 14-16% on every turn. The inspector now says so
  in a sentence, and the log carries `world_info_tied` and each entry's `order`.

## [0.4.0] — 2026-09-15

### Added

- **The stability meter now names the block it broke inside.** Each injection is
  located in the finished prompt, and the divergence index is attributed to
  whichever block owns that character — "0 chars into Qvink Memory (short)"
  rather than "character 7,687". This is what turns a stability number into a
  thing you can act on, and it is the measurement P1 is steered by.
- The inspector log carries each injection's `offset`, `offset_percent`, `chars`
  and `match`, plus `divergence_in*` for the attributed break. A run can now be
  read for _where_ the prefix failed, not only that it did.

### Changed

- Attribution states its own confidence. An injection carrying macros — such as
  `{{outlet::key}}` — is not in the prompt verbatim, so it is matched on its
  macro-free head and reported as approximate. An approximate location presented
  as a certain one sends tuning after the wrong block.

### Fixed

- Two `docs/st-api-surface.md` citations had rotted against the pinned checkout
  (`updateChatMetadata` 8979 → 8978). Exactly the drift D-0009 predicted.

## [0.3.1] — 2026-09-15

### Fixed

- Injection token counts used the chars/4 estimate while the prompt total used
  ST's tokenizer, so the two were not comparable — an injection inside its
  budget could read as ~30% over it. Injections now use the real tokenizer, and
  the log carries `injected_tokens_estimated` when they fall back.
- `.cairn-settings label` beat ST's `.checkbox_label` on specificity and stacked
  every checkbox. The inspector also scrolls now instead of blowing out the
  drawer.

## [0.3.0] — 2026-09-15

### Added

- **Inspector log on disk.** Each observed generation is appended to
  `data/<user>/user/files/cairn-inspector.jsonl` as one flat JSON line, so a run
  can be read or scripted against instead of copied out of the panel by hand.
  Uses ST's own Data Bank endpoint; no server plugin. New setting, on by default,
  and writes are debounced.

### Changed

- A settings version with no registered migration now merges defaults instead of
  resetting to them. Losing someone's configuration to our own gap is not an
  acceptable failure mode.
- The migration engine is exported as `applyMigrations` so paths that only open
  up at a future schema version are tested now rather than in production.

## [0.2.2] — 2026-09-15

### Fixed

- The inspector reported "0 injections" while other extensions were visibly
  injecting. Cairn captured `SillyTavern.getContext()` once at load, but ST
  reassigns `extension_prompts` when a chat opens, so the observer was reading
  an orphaned object. The context is now re-read on every observation, which
  also fixes a stale `maxContext` after a preset change.

## [0.2.1] — 2026-09-15

### Fixed

- The stability meter kept one baseline across both generation paths, so the
  first turn after switching connection profiles compared a text-completion
  string against a flattened chat-completion array and reported a collapse that
  was an artifact of the switch. Baselines are now per-API.

## [0.2.0] — 2026-09-15

Phase P0: instrumentation. Read-only — Cairn observes generations and writes
nothing into the prompt yet, so it is safe to run alongside an existing memory
extension.

### Added

- Prompt observer, watching both generation paths (text completion and chat
  completion). It reads the outgoing prompt in place: no write-back, no cloning.
- **Prefix stability meter** — how much of this turn's prompt the model had
  already cached, with the divergence point and an excerpt of what changed.
- Injection inventory: every writer into the prompt, in prompt order, with
  placement, depth and token share — and a warning when more than one extension
  is writing.
- World Info accounting: which lorebook entries fired for the turn.
- Inspector panel in the extension settings drawer, updating each generation.

### Changed

- `docs/st-api-surface.md` now covers 36 verified citations, up from 29.

## [0.1.0] — 2026-09-15

### Added

- Project scaffold: `Makefile`, ESLint, Vitest, GitHub Actions (lint, tests on
  Node 20/22/24, secret scan, version check, CodeQL).
- Settings panel with the four P0 settings, and a versioned settings schema with
  a forward-migration runner.
- SillyTavern and memory-model mocks built against the real ST shapes, including
  the catalogue of malformed model output that parsers must survive.
- `make verify-st`: machine-checks every `file:line` citation in
  `docs/st-api-surface.md` against a local SillyTavern checkout.
- Documentation: design, decision log, ST API surface, development guide.

[Unreleased]: https://github.com/ember-and-ink/cairn-memory/compare/v0.3.1...HEAD
[0.3.1]: https://github.com/ember-and-ink/cairn-memory/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/ember-and-ink/cairn-memory/compare/v0.2.2...v0.3.0
[0.2.2]: https://github.com/ember-and-ink/cairn-memory/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/ember-and-ink/cairn-memory/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/ember-and-ink/cairn-memory/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/ember-and-ink/cairn-memory/releases/tag/v0.1.0
