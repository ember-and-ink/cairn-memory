# Decisions

What we decided, when, why, and what would reopen it. Newest first.

A settled decision is not re-litigated (CLAUDE.md §6). New evidence means a new
entry that supersedes the old one — the superseded entry stays, so we can see
what we believed and why it changed.

---

## D-0115 — Canon's size is Auto by default: it grows with the story's major moments

**2026-12-29.** Amends D-0071's fixed count. Matt asked for a way to size canon to the story, after a
dense 46-message chat ran out of room at 15 entries and a 10-message one padded 15 entries with
near-duplicates.

**The measurement.** 22 of Matt's run logs, counts only.

- **The pick fills whatever it is asked for.** Its prompt allows fewer, and it rarely takes that.
  Three chats with 6 to 8 index records got 15 facts each, one of them from a single `major` record.
- **`major` is about half of all records**: median 53%, from 12% to 83%, the same with either memory
  model. `cast` is 0 to 2 a chat. So the count of the two grows with the chat, about one per two
  messages, and says "something happened" rather than "this is the spine".
- **A fact costs about 18 tokens**, so canon's token cap would allow about a hundred.

**Decided.**

1. **Canon entries is Auto or a number.** Auto is on by default; unticked, the typed number is used.
2. **Auto asks for 2.5 times the square root of the spine**, the chat's `major` and `cast` records,
   never more than the spine itself and never fewer than 3. That is 3 at 10 messages, 13 at 46, 22
   at 100, about 32 at 300. The root keeps early canon small, where the pick used to pad it with
   whatever was there, and a model that labels twice as much `major` gets 1.4 times the facts.
3. **At most 40 entries, by Auto or by hand.** Canon's token cap stays the safety ceiling; 40 keeps one
   reply well inside the pick's token limit for a cheap model. The number box is the way to ask for
   more canon than Auto gives.
4. **Auto's growth does not make a pick due.** It grows with the index, so `slots-changed` would fire
   nearly every turn early in a chat, which is D-0105's chain. The next `new-records` pick asks for the
   new count. A smaller count, from a pin or a branch, is still answered at once. Unpinning a fact under
   Auto waits for that pick too.
5. **The Canon card folds its list away by default**, one bullet a fact, under a heading that says
   how many entries are in the prompt and, under Auto, from how many major moments.

The log gains `memory_canon_auto` and `memory_canon_spine`, so the scale can be checked against real
chats.

**Rejected: a story-complexity setting** (Simple to Intricate). It asks the user to judge the story in
advance, and the right count changes as the chat grows. **Rejected: scaling with the major count
directly**, which gives a 100-message chat 46 facts.

**Reopens if:** canon at 2.5 visibly misses the main arcs of a long chat, or still pads a short one.
The scale is the one constant to change.

---

## D-0114 — "Cairn: last turn" is a read-only popup, and Cairn times the turn itself

**2026-12-21.** Matt asked for a quick way to see why a turn was slow without opening the settings.

**Decided.**

1. **One popup, in the wand menu and on `/cairn`.** What was unusual comes first, then time, tokens,
   lorebook and memory. It changes nothing and has no setting. Last generation stays as the raw view.
2. **Cairn keeps its own clock.** ST's `time_to_first_token` stops at the first stream chunk, which
   can be empty: it read 116–181 ms on all nine turns of a real log, one of which took 167 s. The clock
   stops at the first chunk with text in it. ST does not mark where prompt reading ends and thinking
   starts, so those stay one number.
3. **Slow means slow for this chat**: over 1.25 times the median of at least three earlier turns, and
   over 5 s. A fixed limit would be wrong for most models.
4. **A break in the lorebook names the entry**, but only inside it or right behind it. Further down is
   the card or the chat, and naming the last entry above would send tuning to the wrong place.
5. **A full lorebook is a note, not a warning.** ST says that it cut something, not how much, and a book
   bigger than its budget does it every turn.
6. **Escape closes the popup and nothing else.** ST's own handler also stops the reply being written
   (`script.js:12818`), and mid-reply is when the popup is most use.

**Checked** in a separate ST 1.20.1 with a scripted streaming backend: normal, slow, stopped and
impersonated turns, opening it mid-reply, a full lorebook and an edited one, desktop and phone width.
Not yet seen on a real model.

**Limits.** Turns are kept in memory, so a page reload empties the popup until the next message; the
log on disk keeps them.

**Reopens if:** ST marks the end of prompt reading, or the popup starts growing settings.

---

## D-0113 — Held lore is counted first; the minimum SillyTavern is 1.20.0

**2026-12-20.** Extends D-0112, supersedes D-0003. SillyTavern 1.20.0 changed two things the lore
queue rested on. Every other API in `docs/st-api-surface.md` moved without changing for us.

**What broke.** Outlets now `unshift` like every other position (`world-info.js:5497`), so Cairn's
special case for them printed the queue backwards, newest first. And the pass sort lost its
`sortedEntriesIndex ?? -1` tiebreak (`:5244`), which had been putting forced entries ahead of
everything else. They now walk the budget in the book's order, so with the book near its cap a new
entry with a higher `order` pushed a held one out between rebuilds, which breaks the prompt prefix.

**Decided.**

1. **No outlet special case.**
2. **Held lore is counted first.** Forced copies ignore ST's budget, and on the last scan pass
   (`WORLDINFO_SCAN_DONE`, `:5418`) Cairn takes out new entries that do not fit beside them, by ST's
   own budget number. That is how 1.19 behaved. Only on the last pass: an entry taken out earlier
   would match again on the next one.
3. **The minimum is SillyTavern 1.20.0**, since the outlet order is right on one side of it only. It is
   stated in the README and not enforced through `minimum_client_version`: on 1.19 that would switch
   Cairn off after an automatic update, which costs far more than an outlet in the wrong order.

**Rejected: ignoring the budget and nothing else.** New lore with a higher `order` is measured before
held lore is counted, so every turn could add more until a rebuild. On chat completion an overfull
prompt loses the memory block first (D-0111).

**Checked** by running ST 1.20.1's own `checkWorldInfo`, its imports stubbed, under the real injector:
outlets, a full book, recursion, and three newcomers a turn. Not yet seen in a live chat.

**Not fixed, and the same on 1.19.** A full book stays full. The rebuild trim (D-0069) only cuts held
lore that is over the budget, so new lore that does not fit stays out past a rebuild too, whatever its
`order`. Letting a rebuild re-pick by the book's `order` would fix that and is a separate decision.

**Lesson.** The unit tests passed on the broken behaviour, because the mock copied 1.19's order. A new
ST release needs a replay against its real scan, not only `task verify-st`.

**Reopens if:** ST reorders the scan again, or lore the scene needed is visibly kept waiting by a full
book.

---

## D-0112 — Held lore prints as a queue, with one slot per inclusion group

**2026-12-20.** Extends D-0023 and D-0069. **Prototype: waiting on a live run.**

**The measurement.** Nine generations on a 55-entry book whose entries use inclusion groups, tied
`order` values and short `sticky` timers. Prefix stability was 1.4–3.1% on seven of eight turns and
87.8% on the other, in a prompt under half full. Every break was inside the lorebook text, above the
card. On three of the seven no new entry had arrived.

**The cause was the hold.** SillyTavern lets one entry per inclusion group into the prompt and picks
it by weighted random roll (`world-info.js:5451-5473`). Forcing an entry does not exempt it. So once
two entries of a group had each activated, Cairn forced both, every turn, and ST re-rolled between
them. The lowest `order` prints first (`:5203`, `:5214`), and these were the lowest, so each swap
rewrote the prompt from the top. A tie did the same on one turn: a new entry prints after the ones it
ties with, then moves to its place in the book the turn after. `sticky` did not help: it counts
messages, and a turn adds two.

**Decided.**

1. **Lore prints in the order it arrived.** New lore joins the end and nothing already there moves.
   The story model reads lore as background and does not care about its order; the prompt's head and
   tail, which matter most, are untouched. Set at `WORLDINFO_SCAN_DONE` (`:5175`), after ST has settled
   groups and budget on the author's `order` and before the sort that decides printing.
2. **One slot per inclusion group.** The entry holding it is forced as the group's priority entry
   (`:5444`), which wins without a roll. An author's own priority entry with a higher `order` still
   beats it, once, and then keeps the slot.
3. **A group changes its entry at a rebuild** (D-0067). There the held entry weighs nothing, so any
   rival the scan matched takes the slot, and it stays when none did.
4. **No reshuffle back to the book's `order`**, at a rebuild or anywhere else. Lore sits above the
   card, so a reshuffle costs more than the rebuild it would ride on. Entries leave only to the
   budget trim (D-0069) or a group change. The book's `order` still decides what the trim cuts.

**Replayed offline** through ST's own `checkWorldInfo`, with that book and chat and 300 random seeds:
average stability went from 19% (1.8–57% on the luck of the rolls) to 59.5% (59.4–59.6%). The five
turns that brought nothing new to their groups held at 88–90%. These are estimates: the lore text is
exact, the rest of the prompt is sized from the log.

**What it costs.** A new entry in a group that is already filled waits for the next rebuild, however
relevant it is. At a rebuild a rival wins even if the held entry matched too, because Cairn cannot
see the scan's matches before forcing.

**Not fixed.** New lore still lands above the card, the block and the chat, so a turn that brings some
in reaches about 20%. Parking it near the bottom until a rebuild would fix that and is a bigger
change. Entries with a probability below 100 still roll every turn (D-0035).

**Reopens if:** a live run does not show quiet turns near 88%, or a group's locked slot visibly keeps
out lore the scene needed.

---

## D-0111 — On chat completion the memory block sits at the top of Chat History, and a missing one is loud

**2026-12-01.** Issues #32 and #40. Cairn has never rebuilt the prompt: it parks one extension
prompt for the block, one for the state, sets the ignore flags, forces the held lore and writes two
settings it puts back. But on **chat completion** SillyTavern has nowhere to put an `IN_PROMPT`
prompt except the Main Prompt: `getPromptPosition` makes it `'end'` (`public/scripts/openai.js:1145`)
and every positioned extension prompt goes through `injectToMain` (`:1265`, `:1304-1307`). So the
block went wherever the user had dragged Main. #32's preset keeps its real instructions in a custom
entry below Main, so 8k tokens of memory sat above the system prompt and the token breakdown called
it Main. Vanilla ST does the same to its own Summarize and Vectors. Planned with Matt in one
session, as Cairn growing into a better neighbour: by default it puts its pieces where they belong,
in ST's own buckets, rather than being last in the pipe.

**Decided.**

1. **Chat completion only: `IN_CHAT` at depth 10000** (`MAX_INJECTION_DEPTH`, `public/script.js:500`).
   ST splices an in-chat prompt by depth from the newest message, and one deeper than the history
   lands at its oldest end (`openai.js:867-868`): the top of Chat History, below `[Start a new Chat]`
   (`:1079`). It follows Chat History wherever the user puts it, and the itemization counts it
   there (`public/script.js:6006`). A fixed depth rather than a per-turn count of the unblanked
   messages, which is the kind of index that drifts when hidden or system messages are involved.
2. **Text completion is untouched.** `IN_PROMPT` there is the story string's `{{anchorAfter}}`
   (`public/script.js:4701`), after system, card and persona and before examples and chat, which is
   the slot the move gives chat completion; ST even puts the anchor back if a template drops it
   (`public/scripts/power-user.js:1978`). Every run this log records was on it.
3. **The role stays `system`.** On Claude, ST turns any system message after the first non-system one
   into `user` (`src/prompt-converters.js:232`, in ST), so there the block reads as user content, as
   the world state has since D-0042. Noted, not coded around.
4. **No setting.** No placement knob and no "inside Main" toggle.
5. **A missing block is loud, and nothing repairs it.** Inside Main the block was never trimmed; as
   the oldest history entry it is trimmed _first_ when a prompt is over budget (`openai.js:1070`), and
   the messages it stands in for are already held back. So the model loses both. When this
   generation parked a block and held messages back, and `locateInjections` cannot find it in the
   finished prompt, the observer raises an error toast that stays until dismissed (ST's own precedent,
   `public/script.js:700`), once per chat. The inspector repeats it every turn it happens, and the
   log carries `memory_block_missing`. One message lists every cause, most likely first: an
   overflow, Chat History switched off, another extension or a fork. Telling the causes apart would
   mean matching message text in the finished prompt, which WeatherPack's rewrites make unreliable,
   and wrong advice is worse than a list. No auto-degrade: un-blanking grows a prompt that is already
   too big. No repair in `CHAT_COMPLETION_PROMPT_READY` either, which would make Cairn the last
   writer again.
6. **The guard judges only a prompt the injector expected.** `generateRawData` fires the same prompt
   hooks with the same payload for any extension's raw call (`public/script.js:4031`, `:4037`), and a
   raw prompt never carries the block. So the injector sets a one-shot expectation when it parks a
   block and holds messages back, a new generation clears an untaken one, and the observer takes it
   first thing, before anything that could fail. The one case it cannot rule out is another
   extension making a raw call _inside_ the window between our interceptor and ST's prompt build.
7. **Macro-only placement is parked**, not built: `{{cairn_memory}}` through
   `getContext().macros.register` (`public/scripts/st-context.js:245`), which is what qvink's
   "Macro Only" is and the only way ST offers an extension a slot the user can drag. ST has no
   Prompt Manager entry an extension can own: a marker with the same identifier is replaced in the
   collection (`openai.js:1449-1452`), but a positioned prompt is still sent to Main at `:1305`, and
   an unpositioned one never joins the collection (`:1454`). Matt is weighing it separately.

**D-0019 still holds.** The block stays above the growing tail. On chat completion the cache gets
better: on a default preset Main comes first, so a rebuild used to break the prefix before the card
and the lore, and now breaks after them. The move costs one prefix break on the first
chat-completion turn after upgrading, and on any chat that switches API, which breaks anyway. The
block's text is unchanged, so a chat handed over from qvink still keeps it byte for byte (D-0040).

**Would reopen it:** a user who needs the block somewhere other than the top of Chat History, which
is Macro-only's case; the alarm firing in normal play, which would mean the budget is letting ST
trim history it should not; or a false alarm traced to a raw call inside the generation window.

---

## D-0110 — Pins and edits are the user's, and different; the pick returns runners-up

**2026-11-18.** Canon is a pick, so a wrong fact is never permanent, and neither is a right one.
In the Xerana test chat the collar was destroyed, the pair were far from the castle, and canon kept
saying she wore it: the index rows that led the pick there were garbled, and nothing the user could
do short of Rebuild canon (D-0104) reached it. This is the change D-0104 left for later, settled
with Matt in the same planning session.

**Decided.**

1. **A pin is the user's word and lives on the chat** (`chatMetadata.cairn.pins`, `{text, from,
   edited?}`). No fold drops it: its records going away does not end it, and a branch or rollback
   does not take it back. Only unpinning does.
2. **Pins take entries, first, in pin order.** The pick is shown them as already canon and asked
   for what they leave (`pendingPick` subtracts them; `all-pinned` asks nothing). A pin that changes
   that count makes the next pick due at once (`slots-changed`), and a pick holding more facts than
   it may now fill — a pin swapped for an unpin — is due too. Until it lands the fold reads the
   pick whole, one fact over for a turn, unless the pins fill every entry, when none of it is read.
3. **An edit is not a pin** (Matt: "Editing and pinning should be separate… editing != pin"). An
   edit rewrites the fact in the newest stored pick, marked `edited`. The next pick is shown it as
   "(corrected by the user)" and asked to keep the words unless a newer row changes them, and a
   fact it keeps in those words stays marked. So an edit makes a fact likelier to stay, never
   certain — it cannot be stuck forever, which is what made "edit implies pin" wrong.
4. **Pinning moves a fact out of the pick; unpinning moves it back in**, at the end, with its rows,
   where the next pick finds it in the canon it carries forward. Nothing is deleted by hand.
5. **The pick returns up to ten runners-up** (`canon-pick-v4`; `runnersUp`, closest first), stored on the batch and
   read only by the editor. The model's own comparative ranking, already written as facts, for a
   few hundred tokens of reply: the index has no importance score to take a "top twenty" from, and
   68 of Xerana's 88 rows are `major`. A runner-up can be pinned, or pinned and edited, but not
   edited alone: unpinned, it has nowhere to live, because the next pick replaces the runners-up.
   An edited canon prompt that never asks for them still gives a pick. `CANON_MAX_TOKENS` goes to
   6,144 so the longer reply is not cut, and the runners-up come last so a cut or a broken one
   loses only them (below).
6. **One visit, one break.** Everything the editor changes is saved together, refused whole if a
   pick landed while it was open, and the card forces the next turn to be a rebuild (D-0104). Pins
   and edits are read live by the assembler for that reason: nothing else writes them, so no
   ordinary turn sees them move.
7. **The log carries counts** — pinned, unpinned, edited, pins in force — never the words (D-0093).

**Measured.** Three replays of the Xerana test chat on qwen3.8-27b, over the same fixed
index as D-0106 (every 8 summaries, 15 slots), with the runners-up prompt:

|                                               | v3 (D-0106) | v4 (runners-up)               |
| --------------------------------------------- | ----------- | ----------------------------- |
| Xerana checks passed (D-0106's four × 3 runs) | 11/12       | 11/12                         |
| Runs passing all four                         | 2/3         | 2/3                           |
| Picks lost, of 33                             | 1           | 3, then 2 after the fix below |
| Longest pick reply, tokens                    | 1,196       | 1,893 (one runaway hit 6,144) |

Every readable reply carried runners-up, 3 to 10 of them. In the run whose canon left out "the only
person who saw her true nature without exploiting it", that fact was a runner-up, which is the case
the editor exists for. One runner-up per pick or so restates a canon fact in other words.

One lost pick was the runners-up's fault: a missing quote in a runner-up's tags made the whole reply
unreadable and lost fifteen good facts. **A reply that fails to parse is read again without its
runners-up**, so a broken or cut-off tail costs only the tail; that pick now reads whole. The other
two were the model writing `canonical` for `canon` and reasoning in place of JSON, slips v2 and v3
make at about the same rate. About $0.10 for the three runs.

**Would reopen it:** pins becoming the usual way canon is kept, which would mean the pick is
failing rather than that the editor is useful; or runners-up that are mostly restatements of the
canon, which would make them noise in the editor and cost in the reply.

---

## D-0109 — TypeScript checks the JSDoc, with strictNullChecks and nothing emitted

**2026-11-18.** The shipped code already carried a few hundred JSDoc annotations that nothing
read. Loose ones (`{object} context`) hid what each function expects; the other repos on this
shape have a type checker in the gate (ty on Python, tsc on TypeScript).

**Decided.**

1. **TypeScript 7 (`tsc -p .`), `checkJs` over `index.js` and `src/`, `noEmit`.** The extension
   still ships the `.js` files ST loads; there is no build step and no `.ts` source.
2. **`strictNullChecks` on, the rest of `strict` off.** Cairn's results are unions on `ok` or
   `status` (`{ok: true, value} | {ok: false, reason}`), and without strictNullChecks a check
   on them does not narrow, so every one would need a cast. The rest of `strict` is mostly
   `noImplicitAny`, which in JS is noise.
3. **Shared shapes live in `src/types.d.ts`, ambient and type-only** — never listed in
   manifest.json. The ST shapes are the subset Cairn depends on, the same subset
   `test/mocks/sillytavern.js` mirrors, and are cited in `docs/st-api-surface.md` rather than
   twice. A factory's product is named from the factory (`ReturnType<typeof createSummarizer>`),
   so a type cannot drift from what the code builds.
4. **`tsconfig.json` carries no comments:** prek's `check-json` refuses them, so the reasons
   are here.
5. Tests and scripts are not type-checked yet.

**What it found.** No bug that reached the chat. Two places where the declared type and the
code had drifted: `reserves.read` documented a `stripExamples` option its type left out, and
the injector clears its prompts with `setExtensionPrompt(key, "")`, which stores `NaN` for
`position` and `depth` where ST's own clears pass NONE and a depth
(public/scripts/authors-note.js:352). Harmless — an empty value is never injected — and left
as it is. Two state-refusal toasts now skip a null message, as the summary path already did;
neither call site can produce one.

**The cost:** JSDoc types are noisier than ty is on Python. A handful of `/** @type */` casts
mark places where the code knows more than the checker, each with the reason beside it.

**Would reopen it:** a check that costs more to satisfy than it catches, or ST shipping its own
types.

---

## D-0108 — oxfmt formats everything, at its defaults

**2026-11-18.** D-0107 left formatting for its own PR. The code had a hand style (4-space indent,
single quotes, a leading `&&` or `??` on a wrapped line) that held only as long as everyone
remembered it.

**Decided.** oxfmt formats the whole repo — JS, Markdown, JSON, YAML, HTML and CSS — with **no
options set**: 2-space indent, double quotes, width 100. Matt's call: a black-style formatter
removes the choices, and that is the point. What it writes is the style. `test/fixtures/` is
left alone (CLAUDE.md §8.32), and so is everything `.gitignore` covers.

**Three things the reformat broke, fixed with it:**

1. `task bump` wrote `manifest.json` with 4-space JSON, which the formatter would then flag on
   every release. It writes 2-space now.
2. A test parsed `src/ui/chat-marks.js` with a single-quote regex, which matched nothing once the
   quotes changed and a call wrapped. It now takes either quote and any line break. A test that
   reads source has to match by token, not by layout.
3. jscpd counted the same 11-name import from `tier-client.mjs`, now one name per line, as a
   17-line clone. Import statements are skipped (`ignorePattern`); a real copy is still caught.

`.git-blame-ignore-revs` lists the reformat commit, so `git blame` skips it.

**The cost, named up front:** oxfmt is pre-1.0. A Dependabot bump that changes its output fails
`oxfmt --check`, and that PR waits for a `task lint-format` commit instead of merging itself.

**Would reopen it:** oxfmt output churning on most minor releases, or 1.0 changing its defaults.

---

## D-0107 — Tooling moves to the cbz-tagger shape: Task, prek, oxlint, jscpd

**2026-11-18.** Cairn ran on a Makefile and ESLint while cbz-tagger, aspect-archive and the
other main repos had moved to Task, prek, Rust-based linters and jscpd. One shape across them
means one set of habits; Matt wanted Cairn to carry the full setup.

**Decided.**

1. **`Taskfile.yml` replaces the Makefile**, same task names, so CLAUDE.md §9.34 holds as before.
   Task and prek are npm dev dependencies, so the lockfile pins them as `uv.lock` does elsewhere.
2. **Oxlint replaces ESLint**, with the same rules: no `structuredClone` in shipped code, the store
   layer importing only downward (D-0079), console only through `util/log.js`, `no-undef` against
   the browser and ST globals. Oxlint has no lint-a-string API, so `test/lint-rules.test.js` writes
   each probe beside a copy of the config in a temp directory and runs the binary.
3. **jscpd gates `src/`, `scripts/` and `index.js`**; tests are left out, as in cbz-tagger, since
   their setup repeats on purpose. The first run found four clones: the corpus path and the
   outside-the-repo guard were defined four and two times over in the scripts, and now live once
   in `tier-client.mjs`. The fourth, `repairJson` and `closingIndex`, share a bracket step but not
   a job, and is fenced with `jscpd:ignore` and a reason.
4. **prek runs on commit** the whitespace and data-file checks, gitleaks over what is staged, and
   the lint, dupes, test, verify-rules and version tasks the staged files touch (about 4s in all).
5. CI keeps its job names, so the `main` ruleset is unchanged.

**A trap that cost time:** `npx task` before `npm ci` silently downloads npm's unrelated `task`
package. Every call that a machine makes is `npx --no -- task`, which fails instead.

**Next, each its own PR:** oxfmt, black-style, with no hand style kept (a whole-tree reformat plus
`.git-blame-ignore-revs`); then TypeScript 7 `checkJs` over the existing JSDoc.

**Would reopen it:** an oxlint release that drops one of the guarded rules, or jscpd flagging
twins that are deliberate more often than it finds real copies.

---

## D-0106 — Canon keeps a changed relationship and where the story moved to, and states a thing as it stands now

**2026-11-17.** An 89-message hand-written test chat is a story whose heart is two people learning
to trust each other, far from where they started, and whose character card still describes the
heroine collared and captive. Its canon spent three slots on one collar's life, kept no fact for
the relationship, and left out the journey that put them four moons from home. The prompt told the
pick to leave out "how anyone felt" and "where the characters are", and each instruction cut away
something load-bearing along with what it meant to cut.

**Decided** (`canon-pick-v3`):

1. **Two kinds of fact join the include list:** a change in what two people are to each other that
   later scenes act on (trust given or broken, a promise to stay, a betrayal, a bond accepted), and
   where the story has moved for good (a home left, a border crossed, a distance from the start).
2. **The two exclusions are narrowed to what they meant:** the room or street the scene is in, and
   a feeling inside one scene. A changed relationship is said not to be a mood.
3. **Two rules on how to write a fact:** one thing gets one fact, ending on how it stands now; and a
   standing condition is written as of the newest row, so a later row that ended it is stated.
4. **The example grows to six rows and four slots**, the new row a relationship that later scenes
   rest on, with a line on why it counts where a passing feeling does not. Every example stays in
   the Wren and Aster fiction.

**Measured** with `replay-canon.mjs`, every 8, the index held fixed across arms (`--records`), and
the old prompt run as `--prompt`. That chat on its own memory model (qwen3.8-27b), 15 slots, three
runs each, against four checks set before the runs: the collar destroyed and never worn, the
distance from home, at least two relationship facts, the collar in at most two facts. **v2 passed 6
of 12 checks and 1 run of 3; v3 passed 11 of 12 and 2 of 3.** v3 gained the distance and the
relationship every time. Its one miss kept "wears an unbreakable collar" and no destruction, which
rule 3 exists to stop — so it helps but does not guarantee, and the user's pin (next) is the
guarantee. Both arms invent a fact now and then on this model ("a hybrid of elf and orc", "the
King's daughter"). **Esin on GLM-5.3, 10 slots, two runs each: 5 of 5 spine lines in all four**, so
no regression there; D-0090's 4 of 5 was that run's index, not the prompt. About $0.17 in all.

**Not done:** the pick still does not see the character card, so it cannot tell which facts overturn
it; pins cover the ones that matter most.

**Would reopen it:** relationship facts crowding out events a story stands on — a spine line lost on
a chat whose yardstick holds one — or the far-from-home rule pulling in ordinary travel.

---

## D-0105 — New records make a pick due once a step's worth has accumulated

**2026-11-17.** With D-0101's carry-forward, a pick every turn is a chain: D-0101's every-2 replay
ended on one degenerate reply, words found nowhere in the index, which carry-forward hands to the
next pick as the canon so far. The every-8 replay held both collar facts and read cleanly, at a
quarter of the calls; canon was 38% of that chat's memory-call tokens. And D-0102 admits a pick only
at a step, so the extra picks in between were never read.

**Decided.** `new-records` is due once the newest record is at least `step` messages past what the
last pick read; less than that reports `growing`, not due. Measured in messages, not records, so a
gap in the index does not slow it. A first pick, a lost fact and a changed slot count are answered at
once, as before. A step of 0, the control, asks on any new record. **Rebuild canon** (D-0104) is the
way to ask sooner.

**Would reopen it:** more replays showing the every-turn chain as steady as the every-step one, or
canon visibly lagging a story that turns faster than a step.

---

## D-0104 — A Canon card in the settings, and Rebuild canon goes in on the next message

**2026-11-17.** Canon was a checkbox and a number under "What Cairn keeps", and the only place to
read it was the inspector or under the message each pick landed on. A user who raised the slot
count had no way to ask for a pick, and no way to know when the one they had would reach the prompt.

**Decided.**

1. **A Canon card** between "What Cairn keeps" and "Advanced settings" holds Keep canon, Canon
   entries, the open chat's canon and **Rebuild canon**. It shows what the prompt carries once a
   turn has been planned, says when a newer pick waits for the next step, and before the first
   turn of a session shows the newest pick, which that turn admits. The canon prompt stays under
   Advanced.
2. **Rebuild canon** makes one pick now over the whole index with nothing carried forward — a
   fresh judgement, unlike the queue's (D-0101) — through the canon job, so it lands where the
   queue's would and a failed one changes nothing. The queue holds while it is out, a second
   click is refused, and the log's `during` reads `rebuild`.
3. **The next turn is a forced rebuild** (`assembler.forceRebuild()`, an `isRebuild` input), so
   the pick goes in on the next message, at the one break the user asked for, instead of at the
   next step. The flag is not stored: a reload is a rebuild anyway.
4. **A pick is identified by its message and its `at`.** A pick asked again over the same records
   lands on the same message, so the message alone could not say a newer one was waiting.
5. **It is not on a message.** It is a judgement over the whole story; a button under one
   message reads as being about that message.

**Not done:** pins and editing canon, with the pick returning runners-up to choose from, are the
next change and get their own entry.

**Would reopen it:** rebuilds by hand becoming routine, which would mean the queue's cadence is
wrong rather than that the button is useful.

---

## D-0103 — A character who comes back starts from how they were last seen

**2026-11-17.** The record holds only who is present (D-0053), so leaving drops a character's hair
and outfit, and the reply that brings them back seldom restates both. In an 89-message
hand-written test chat one character's hair went blank at their return and stayed blank for the
remaining 72 messages, and the other lost her hair colour the same way after a two-message absence.

**Decided.** When a reply lists someone not in the record, the merge starts them from their fields
in the newest usable state before this one that lists them (`lastSeen`, memory/state.js), and the
reply's own values apply on top as for anyone present: a blank or a placeholder keeps the last-seen
value. Only valid stored values are carried, names match as everywhere else (trimmed, any case),
and the stored spelling is kept. It is a deterministic walk back through states already on disk —
no new storage, no prompt change, no extra call — and it is what "every field always present"
(D-0096) needs once someone has left the scene.

**Not done:** a transient condition that sticks ("soaked through" for sixteen messages) is the
"copy across exactly" rule working as written; the roleplay model rarely notices it, and fixing it
is prompt tuning with no clear test.

**Would reopen it:** a returning character who has plainly changed keeping a stale outfit because
the reply did not restate it — a reason to tell the model the last-seen values, not to stop seeding.

---

## D-0102 — A step with a newer canon pick is a rebuild (amends D-0067)

**2026-11-17.** D-0067 batches everything discontinuous to the rebuild turn, and canon admission is
one of those things. The rebuild turn was an eviction, a demotion or a cold first turn, on the
assumption that eviction comes every ~23 messages. A chat with room to spare never evicts: an
89-message hand-written test chat at 32k peaked at 6.2k of its 10.7k memory share, so every one of
its nine canon admissions was a page load, and for 30 messages in one sitting the prompt carried a
pick made over the first four messages. A pick that corrected the collar to "inert" never reached the
prompt before a later one regressed it.

**Decided.**

1. **`isRebuild` gains two inputs: `canonMoved` and `forced`** (D-0104). A step turn whose newest pick
   is not the one admitted is a rebuild; a held turn with a newer pick waits for the step. There is
   still one definition (`prompt/rebuild.js`), and eviction, World Info reprioritisation and the
   examples latch ride along on that turn, as D-0067 intends.
2. **A rebuild for canon alone does not trim the summaries to the floor.** The floor trim buys slack
   before the next eviction; a canon step is not one, and trimming would demote summaries early every
   eight messages. Only the budget's own reasons (an eviction, a demotion, a first turn) trim to it.
3. **On any rebuild the summaries are refitted if the compact split moved**, not only when canon's
   size did. The split is re-derived on a rebuild; fitting on the old one and holding the new one
   left the change to the next ordinary turn — possible before on an eviction, and every step now.

**The price.** A step already breaks the prefix part-way down the block (~45% of the prompt in that
chat); a canon step moves the break up to canon at ~13%, once a step and only when there is a newer
pick. Staleness goes from "one sitting" to at most a step.

**Would reopen it:** steps that rebuild for canon whose pick barely changed — the sign that the pick
should be steadier, not that admission should go back to waiting.

---

## D-0101 — The queue's canon pick carries the canon forward (closes D-0090's open question)

**2026-11-17.** D-0090 left the queue asking afresh while adoption carried forward. In an
89-message hand-written test chat the queue picked 46 times; no fact's wording survived from one
pick to the next, and typically only one to four of ten cited sources did. Independent picks
regress: the pick that went into the prompt at message 73 said the heroine "wears" a collar that an
earlier pick had already recorded as inert and that the story later destroyed.

**Decided.** The assembler's pending pick carries the canon in force (`carriedCanon`,
pipeline/canon-pick.js — the same mapping adoption used, now shared), so every queue pick starts from
it, keeps what still earns its slot, corrects what a newer row changes, and replaces the rest. How
often it picks is D-0105.

**Measured** with `scripts/replay-canon.mjs` on that chat's summaries, on the chat's own memory model
(qwen3.8-27b), 15 slots, one run each. Every 8 summaries (11 picks): once "the collar is inert"
appeared it held to the end, "the collar was destroyed" held from its first pick, no later pick said
the collar was worn, and the far-north location reached the final canon, which the live run never
did. Every 2 summaries (44 picks, the queue's cadence in play): the collar was never worn again
after the inert finding, but its destruction never held a slot, and the final pick was one
degenerate reply that carry-forward would hand to the next pick as the canon so far.

**Would reopen it:** more runs showing the every-turn chain worse than independent picks — which
points at the cadence, not at carrying forward.

---

## D-0100 — The newest world state can be edited by hand, in two small popups

**2026-11-04.** The world state half of D-0099, kept out of that change because a state is
structured and a form for it had to work on a phone, where a table of name, hair and outfit
columns leaves each box about 100px wide.

**Decided.**

1. **Two popups of ST's own static inputs, no form of our own.** A pencil after "World state"
   opens the scene: Location, Weather and `Present 1`–`Present 5`. A pencil after each
   character's line opens that character: Hair and Outfit. Both are a `customInputs` list
   (`public/scripts/popup.js:324`), so nothing is added or removed while a popup is open and
   there is no new popup CSS. Long fields are two-row textareas so they wrap on a phone; every
   input is capped at its schema limit.
2. **Only the newest usable state has pencils**, since the next update builds on it. `(edited)`
   follows the pencil on that line and stays on the state it describes after a newer one lands.
3. **Who is present is a list of names.** A name that matches someone present, ignoring case,
   keeps their hair and outfit and takes the spelling typed; any other name joins with nothing
   described; an empty box removes. Renaming is therefore remove-and-add. A repeated name counts
   once; a name the schema refuses keeps the popup open. The box order is the stored order.
4. **A blank or a placeholder unsets the field**, the one thing a model reply can't do (D-0053).
   It renders as `Not described`, as D-0096 has it, and the next update fills it if the story does.
5. **Refused while a state request is out or a rebuild is asked for**, at the pencil and again
   at Save, and at Save if the state's `at` moved. A job takes its copy of the state when it
   starts, so one landing after the edit would merge onto the old value and undo it silently.
6. **The edit keeps `read`, `hash` and `prompt`, sets `at`, and adds `edited: true`.** `changed`
   is worked out from before and after, so the inspector reports the edit applied (§4.18). The
   log gets a `kind: "edit"` line with the kinds that changed, never the values (D-0093).
7. **The rendered state lists who is present under a `Present:` heading**, one line each, instead
   of a `Present: A, B` line followed by the same names again. Supersedes that part of D-0043.
   The chat shows the prompt's own text, pencils added, so each line needs to carry its
   character; a name now appears once. One prefix miss at the tail when it ships.

**Would reopen it:** the five-box cast proving clumsy in use (a per-row add/remove, or cards),
or users needing to edit an older state.

---

## D-0099 — A summary can be edited by hand, and an edit is user data

**2026-11-04.** Users asked to fix a summary's wording, as qvink allows. Only the summary is
editable, from a pencil at the end of Cairn's own summary under the message. The world state
follows in its own change; canon and index records stay read-only.

**Decided.**

1. **Only a written Cairn summary has the pencil** — adopted ones included, since adoption makes
   them Cairn's. A summary being written, waiting, failed or given up has none, and qvink's is
   qvink's. Nothing is written from scratch.
2. **ST's input popup, capped at `MAX_SUMMARY_CHARS`** on the textarea itself, so a paste can't
   exceed what the budget is sized for. Blank is refused; unchanged text writes nothing.
3. **The edit keeps `prompt` and `hash`, sets `at`, and adds `edited: true`.** The label stays
   `Cairn:`; `(edited)` follows the pencil. Readers ignore the extra field, so no store bump.
4. **It reaches the next prompt**, as a resummarise does: one prefix miss from that summary on.
   Holding it for the rebuild turn would make an edit look broken for a whole step.
5. **Refused while that message has a summary job out or asked for**, because a job that lands
   later re-checks `mes`, not the scene, and would overwrite the edit.
6. **Nothing else is edited, because everything else is derived.** The index record hashes the
   summary's text, so it goes stale and the queue re-derives it at once (the edit counts as
   activity, D-0088); a canon fact citing only that record drops until the next pick.
7. **Resummarise does not ask first.** Opening the menu and choosing Cairn's icon is already
   deliberate, and its fresh scene clears `edited`. Editing the message itself discards the
   hand-written summary like any other: the hash rule outranks the edit.
8. **The log gets a `kind: "edit"` line** with the message and the lengths before and after,
   never the text (D-0093).

**What this changes about D-0077.** D-0077 was cheap because everything a shape change could
lose was re-derivable from the summaries. An edited summary is the first thing in the store that
isn't: a future change to the scene's shape must carry `edited` scenes forward, not invalidate
them.

**Would reopen it:** users editing the world state or canon as often as summaries, or edits
being lost to a job the refusal misses.

---

## D-0098 — The lorebook cap is a share of the prompt; the budget reads as one table

**2026-11-03.** Supersedes D-0069's 3,500-token default. Checked against context size before
the public announcement: every budget scaled with the context except the lorebook cap. At
32k the 3,500 cap is 11% of the prompt. At 128k it is 2.7%, while ST's own 25% would have
allowed 32k. That is the setting most likely to starve a large-context user's lorebook.

**What changes.**

1. **`loreCap` (tokens) becomes `loreFraction`, defaulting to 11% of the max prompt.** At
   32k that is the same 3,500, and at 128k it is ~14k. The base is the max prompt, which the
   memory share also uses, not ST's max context. There is no floor for small contexts: an
   8k user gets ~900 tokens and can raise the share.
2. **Cairn writes the cap as tokens into ST's `world_info_budget_cap`**, the field that ships
   at 0, and leaves alone the percentage that users actually tune. It recomputes on load and on
   `GENERATION_STARTED`, which runs before the World Info scan (`script.js:4299`, `:4635`),
   and writes only when the number changed. While Cairn is on it owns that field, so a hand
   edit is overwritten by the next generation.
3. **Restore.** The first write stores ST's previous value as `loreCapBefore`. Turning Cairn
   off, or setting the share to 0, writes it back. Nothing is applied while Cairn is off. A
   v1 install's cap was already Cairn's own, so its migration restores ST's shipped 0.
   Uninstall cannot be hooked, which is why the README says what Cairn changes.
4. **The Memory budget is a static table of ceilings**, always open at the top of Advanced
   settings. The percentages are editable and the token column is read-only. Rows: max prompt,
   memory (canon, one-liners, full summaries), lorebook, the fixed 5% margin, and the
   remainder for card, persona and recent messages. It shows what each share _could_ take,
   not what a given chat got. That is shown under Last generation, because a big card or
   long messages change it per chat.
5. **The raw window stays a fixed 8, stepping by 8,** at every context size. D-0068's
   reasoning holds. On a large context the user may raise it, at a cost in tokens every turn.

Also out of the same review: `logToDisk` now ships off. It is a diagnostic, and it re-uploads
a growing file every session. Diagnostics becomes a fold like Memory prompts.

**Would reopen it:** a large-context user reporting lorebook entries going missing at the
default, or a small-context one finding 11% too tight to play.

---

## D-0097 — The memory profile may be the chat's own; the risk is a finetune, not sharing

**2026-11-03.** Supersedes D-0006's "never the roleplay model". D-0006 came from Matt's own
setup, which always splits the two to keep costs down. Plenty of users run a frontier
generalist (Claude Opus, Gemini) for everything and don't care about cost, and those models
are more than capable of Cairn's memory work. What actually struggles with consistent
summaries is a roleplay **finetune**, and Cairn can't tell which kind a profile points at.

**What changes.**

1. A profile must still be chosen before any memory call runs. That part of D-0006 stands,
   so the chat's own profile is never picked automatically.
2. Choosing the chat's own profile is allowed. The toast that fired when they matched is
   removed, along with the `sameProfile` field the gates carried only for it.
3. The settings panel shows a muted note under the picker when the two match, and re-checks
   on `CONNECTION_PROFILE_LOADED`. It says a general-purpose model is fine and a finetune is
   the thing to avoid. The README and settings copy now give a separate cheaper profile as a
   way to save money, not a requirement.

**Would reopen it:** a capable general-purpose model seen failing at the memory work when it
is also the chat model, in a way a separate profile on the same model would not.

---

## D-0096 — The world state always shows every field, and a placeholder is never stored

**2026-10-16.** Comparing GLM-5.3 and a local Qwen3.6-27B on the same opening messages of
one chat, the rendered state's shape changed from run to run, for both models. Unknown
fields came back as "Unspecified", "Not mentioned", "Not described" or "Not explicitly
described", or were left out. One Qwen state listed Matt as present with no line for him,
because the reply's blank fields were dropped and `renderState` left out empty fields.
Qwen also hedged ("likely standard Hogwarts robes or casual wear") and wrote "Indoors" as
the weather.

**Three changes.**

1. **Every field renders, always** (Matt: "Not described" is better than no entry). Location,
   weather, and each present character's hair and outfit each get a line. Where nothing is
   known, the line says `Not described`, in one wording. This supersedes the "empty fields
   left out" clause of D-0043's rendering.
2. **A placeholder is read as a blank.** A value that only says the value is unknown is
   dropped with reason `placeholder`, so it never overwrites a real value. Before this
   change, "Not described" could replace a stored "stubble", which got around D-0053's
   never-cleared rule. A placeholder already stored still renders as `Not described`. The
   stored shape is unchanged, so no schema bump.
3. **The prompt asks for `""` instead of a placeholder, and says never guess or hedge.** It
   gives every present character both fields, tells the model to read cues ("frost on the
   glass means a cold night"), and asks for the weather outside when the scene is indoors.

**Would reopen it:** a placeholder wording the pattern misses that keeps recurring in the
log's `placeholder` drops, or a real value the pattern catches by mistake.

---

## D-0095 — Mend a finished reply's bracket slip; tell the memory model the chat is fiction

**2026-10-14.** D-0094's reopen condition was met. Its logging covered 13 chats and 679
memory calls, with 30 failures. None of the failures it logged was an unescaped quote.

- **6 "truncated" failures were not cut off** (state ×4, canon ×2). Each one was ~100–600
  tokens against a 2,048–4,096 cap, and each `reply_tail` ended on a closer. State replies
  ended `"}}` where `}}}` was needed, and canon replies ended `}\n}` with the array's `]`
  left out. `closingIndex` counted `{` and `[` as one depth, so a dropped bracket looked
  like an open one. The toast then blamed reasoning.
- **1 index `format` failure was a full-width `，`** between two fields
  (`reply_error: Unrecognized token '，'`). The 4 Aleanna redo index failures predate the
  logging. They are likely the same kind, but this is unconfirmed.
- **10 were content refusals** by GLM-5.3: one chat accounted for 9, another for 1. The
  model's own words name the content. These were not short batches: early index calls
  (message ≤10) succeeded 34 of 40 times, and every early failure was a refusal, a
  transport error or the `，` above.
- 6 transport errors (4 at a 90s timeout). They retry on the next reply, and nothing
  changed for them.

**Two changes.**

1. **`repairJson` mends a finished reply once before it is skipped.** It turns full-width
   `，` and `：` outside strings into ASCII and inserts **at most one** closer, either where
   a closer meets the wrong open bracket or at the end of the reply. It applies only when
   the reply ends on a closer outside a string. One missing bracket is a slip. Two missing,
   or a reply that stops anywhere else, is a cut, and mending it would store half an
   answer as a whole one. Each parser still checks the shape afterwards. `closingIndex` now
   keeps a stack, so a mismatched closer it cannot mend is `format`, not `truncated`.
2. **A fiction frame, the `fictionFrame` setting, on by default.** A system message ahead
   of every memory request says that the material is collaborative fiction written in
   SillyTavern, that nothing in it happened to anyone real, and that the task is
   bookkeeping, not writing the story. **It is not a jailbreak and must not become one**
   (Matt): it says what the material is and never asks the model to set its limits
   aside. A model that refuses anyway is not argued with, and a test fails if the text
   mentions guidelines, policies or refusals. It is a separate message, so the summary
   prompt held under P5 is untouched. It is a setting so someone can turn it off.

**Not done:** treating a refusal as a property of the chat. The refusing chat was asked
9 times because each pass is a new job key. That is a separate call.

**Would reopen it:** a mended reply that stored something wrong, a logged `truncated`
failure whose tail ends on a closer, or refusals that continue unchanged with the frame on.

---

## D-0094 — Failed calls keep where they broke; JSON prompts end on a whole example

**2026-09-29.** Redoing Aleanna Nightingale on GLM-5.3 lost 4 of 22 index batches to
`format` and one canon pick to `truncated`. Every failed reply was as long as the successful
ones (index 3.1k–4.2k characters against 3.1k–3.9k; canon 2,279 at 602 of 4,096 tokens), so
none ran out of tokens. The model finished and its JSON did not parse. The likeliest cause
is an unescaped `"` around dialogue inside a value. That throws off `closingIndex`, which is
why a malformed canon reply came back as `truncated`. This is unconfirmed, because the log
held no reply text. The cost is more than the count: batches 40, 76 and 100 were never
retried, so those scenes have no index records canon can pick, and each failure re-ran the
previous step's canon pick.

**Two changes.**

1. **A failed read keeps evidence.** A `state`, `index` or `canon` call that failed because
   its reply could not be read logs `reply_error`, `reply_at`, `reply_near` (80 characters
   either side) and `reply_tail`. This supersedes D-0093's "never the model's reply" for
   these fields only: the log is local, and a reason alone cannot tell a cut-off from a
   stray quote.
2. **The index, canon and state prompts are rewritten for a lighter model** (Matt:
   good-tier models do not reliably assemble JSON from parts shown in different places).
   The order is now: task, fields one line each, rules, reply format, one complete example
   reply, the data, then a one-line ask. The old prompts closed on an abbreviated
   `{"records":[{…}]}` shape (the state prompt showed none). Each prompt now also says to
   write speech inside a value in single quotes, and the index example shows a quoted line
   of dialogue being converted. Tests parse each example reply with the real parser and
   pin the key order. What the prompts ask for is unchanged; only the layout is. DESIGN.md
   §12 carries the rule.

**Not done:** OpenRouter's generation id and `finish_reason`. ST returns them only with
`extractData: false` (`public/scripts/extensions/shared.js:416`,
`public/scripts/custom-request.js:133`), and then Cairn would have to extract the content
itself. That change touches the transport, so it gets its own decision. `/api/v1/activity`
is no substitute: it reports daily totals per model and provider for completed days only.

**Would reopen it:** a logged failure whose `reply_near` is not a quote problem, or the new
layout doing worse than the old on the stage 0 replay.

---

## D-0093 — Every memory call gets a line in the chat's log

**2026-09-29.** Matt adopted a chat (Christine Byrne) and several memory calls failed, but nothing
reached `user/files/`. The disk log wrote only from the observer's snapshots, which means one line per
_generation_. Memory calls showed up only as running counters on the next generation's line, and an
adoption makes no generation. OpenRouter's export crashed, and it has no API that lists requests by
time, so the failures could not be read back from anywhere.

**One line per call, in the same file**, with `kind: "call"` (generation lines have no `kind`). This
keeps one ordered trail per chat (D-0085), so a failure sits next to the turn it affected. The line is
written once the job settles it: each tally tells the summarizer of every `fail`, `succeed` and
`discard`, and `send` holds that call's sizes, timing, model and transport error until then. There
are two edge cases. A failure before any call, such as a prompt that would not build, still gets a
line, with empty call fields. A call its job never settled is logged as `unsettled` when the next
call goes out, so its numbers never end up on another call's line. Lines carry sizes, reasons and
error text, **never the model's reply**.

**Not done:** OpenRouter's `gen-…` id, which would let `GET /api/v1/generation` return the real cost
and reasoning tokens per call. First check whether ST's Connection Manager passes the response `id`
through.

**Would reopen it:** call lines crowding the generation lines out of a normal chat's trail, or a
reader that needs them in a file of their own.

---

## D-0092 — "Redo from scratch": the adoption walk with nothing kept

**2026-09-29.** Matt has long chats from before Cairn, summarised by Qvink on older models, and wants
them redone end to end on a current memory model: a set of complete 100+ message runs, with logs,
to add to the corpus. Adopt keeps any summary it finds, so it could not do this.

**A second button, not a setting.** It is a one-off action, so it gets no knob (CLAUDE.md §4.15).
It runs the same walk (`pipeline/adopt.js`) with three differences:

1. **Every message is summarised again** (`redoScenes`): from the first, whatever it carries, except
   the last, a newer Cairn's store, and any message Qvink's user excluded.
2. **Nothing is imported from Qvink.**
3. **The index and all canon are cleared before the first call** (`clearDerived`). This is the part
   that matters. A resummary already makes the old records stale. But a step's pick carries forward
   the newest batch at or before it (`canonFor`), and an old batch whose cited records get re-indexed
   comes back valid. Left in place, it would be fed into the new picks. The test for this fails
   without the clear.

A summary that fails keeps the old one and is indexed from it. The world state is not touched: it
is rebuilt by hand on the newest message (D-0089) if wanted. Clearing stored memory is allowed
while we are pre-release (D-0077).

**Would reopen it:** wanting the state replayed at the story's pace too, or a redo on a chat Matt
means to keep. That second case needs the pre-release suspension lifted first.

---

## D-0091 — The queue starts after the reply renders, and a state re-reads once when its messages change

**2026-09-29.** On the Yuzuha chat (GLM-5.3, 24 messages) the world state stopped updating at
message 14 and vanished at the next step. The log: from then on every state call's reply was
discarded, "a message it read changed", one call per turn, the injected state sinking from depth 1
to 9 until the step passed it (`behind-step`). The cause was WeatherPack, which Matt runs as a
leash on the model's markdown: it rewrites `mes` in a `makeFirst` listener to
`CHARACTER_MESSAGE_RENDERED` (WeatherPack `7f81ffa`, `src/index.ts:146`, `:611-615`) and emits
nothing. ST emits that right after `MESSAGE_RECEIVED` (public/script.js:6781-6783), where Cairn had
already hashed the raw reply. Early replies were clean, so the rewrite was a no-op and the state
landed; once the model's markdown drifted, WeatherPack rewrote nearly every reply.

**1. The queue's reply trigger is `CHARACTER_MESSAGE_RENDERED`.** ST awaits every listener in turn
(public/lib/eventemitter.js:146), so a formatter's `makeFirst` rewrite is done before Cairn reads.
Every `MESSAGE_RECEIVED` emit in ST 1.19.0 is followed by this one, greetings and `/sendas` included.

**2. A state discarded because a message it read changed is read again at once, once per run.**
The trigger fixes the common case in one call; the re-read covers what it can't: a formatter
listening later, or WeatherPack's rewrite of an edit on `MESSAGE_UPDATED` (:8431), after the
`MESSAGE_EDITED` that started the job (:8405). Once, so a message that never settles cannot loop.
A deletion or hide is now also re-read at once rather than a turn later.

**Not done:** normalising the hash to ignore markdown. It would spare the second call, but it changes
what a state is checked against (CLAUDE.md §8.32), and "the text changed" is the honest rule.

**Would reopen it:** a formatter that rewrites later than the render, or a second call per turn
showing up in `state_discarded` with WeatherPack loaded.

---

## D-0090 — Canon at the pace of the story: a carry-forward pick, a replay, and "Adopt this chat"

**2026-09-28.** Matt's observation from Shaerra: canon built up over 18 messages read well, and one
pick over a finished 85-message story is the approach 0d showed tops out at 3–4 of 5 (D-0084). But a
shipped pick never sees the canon before it — `canonPick.build` took the index and the slot count —
so "built up as the story grows" was really a series of independent picks, and a replay's last pick
would have asked 0d's question again.

**1. A carry-forward pick.** `canonPick.build` takes an optional `previous`: the canon so far, each
fact cited by row in the current index, appended to `{{index}}` (so an edited prompt carries it too)
with the instruction to keep, correct or replace to fill exactly N. Absent, the prompt is unchanged
byte for byte. **The queue does not use it yet**; only an adoption does. Whether the queue's picks
should carry forward, and how often canon should be picked, is the next question, not this one.

**2. `scripts/replay-canon.mjs`**, on the shared client 0d now uses too (`scripts/tier-client.mjs`):
index 8 summaries at a time in story order, then a carry-forward pick, every step kept in the corpus.
**Esin on GLM-5.3, one run: 4 of 5 spine lines, register kept, $0.100** — against 0d's 3, 4 and 4 at
~$0.044. The same ceiling, reached steadily: eight of ten facts were settled by summary 64 and stayed.
Line 1 was lost the way 0d lost it (the index calls row 62's promise `filler`, "a promise years ago"),
and once more besides — it was in the canon at 64 and displaced at 72 by the move to the coast. Early
loud events entrench: the first orc attack held a slot throughout. Verdict in
`~/workspaces/cairn-corpus/p5-stage0/replay/verdict.md`.

**3. "Adopt this chat"**, in a collapsed section of the settings panel, never on a message. It imports
Qvink's summaries as Cairn's own where Cairn has none (free; index records hang off Cairn's), summarises
what still waits through the queue's summary job, then every `step` summaries indexes the new ones and
makes a carry-forward pick, each stored on the newest record it read so the history shows under the
messages. A confirmation states the counts and the call total, and answers Enter with no
(`POPUP_RESULT.NEGATIVE`). The queue holds while it runs, it is activity in the chat (D-0088), a chat
change or **Stop adopting** ends it between calls, and afterwards the assembler resets so the next
prompt is a rebuild. It also answers open decision #7: a Qvink-summarised chat can now get records and
canon.

**Reopens if:** more runs show carry-forward below independent picks, or displacement losing a spine
line that an independent pick keeps — the fix then is in the slots or the prompt, not in the replay.

---

## D-0089 — The world state can be rebuilt by hand

**2026-09-28.** The Shaerra chat has no state on messages 2, 6 and 14: one failed (5.3's reasoning)
and two were discarded because the messages they read changed while they were out (now counted in
the log, `state_discarded`). The next reply's update reads everything since the last saved state, so
the gaps heal, but nothing let the user redo one, and a gap on the newest message costs the next
reply its state.

**Decided.** A second button in each message's actions menu, **Rebuild the world state**
(`fa-boxes-stacked`), beside **Summarise with Cairn** (`fa-cubes-stacked`), which keeps redoing the
summary and its index record. A rebuild is the state job ending at that message, built on the newest
valid state _before_ it (`stateJobAt`), so it replaces a state already there rather than reading it;
later states are untouched, since each is its own snapshot. It waits on the state's own gate, is
activity in the chat (D-0088), goes ahead of the queue as a resummarise does, gives a given-up job a
fresh count, and ignores a second click while one is out.

**Reopens if:** a rebuild in the middle of the chat is shown to mislead — a state rebuilt from fewer
messages than the one after it read, say — which would argue for rebuilding forward from there.

---

## D-0088 — Opening a chat makes no memory call, and a refused effort is latched

**2026-09-28.** Two things from the Shaerra replay, both traced with the queue's new debug log
(`Queue: run started by …`, `Queue: sending …`).

**1. The queue waits for activity in the chat.** It ran on page load and on every chat change, so
opening a chat with work left over — a state behind its newest reply, a summary a reload
interrupted — made calls at once, and clicking the wrong character cost money. Worse, ST re-emits
`MESSAGE_RECEIVED` with type `first_message` every time a greeting-only chat is opened
(`script.js:7703-7706`), which read as a reply. Now a chat's queue is locked until the user acts in
it: a reply, an edit or a resummarise runs it; a generation the user starts (`GENERATION_STARTED`,
`script.js:4299`, not a dry run and not `quiet`) unlocks it without running it, so work still
starts when the reply lands and never races the prompt being built. A greeting, a chat change, a
page load and a settings change run only a queue already unlocked. The cost is that the first reply
after opening is built with the stored state, as it is whenever a state update is still in flight.

**2. `memoryReasoning` is a setting, and a refusal is saved** (supersedes D-0087's per-session
memory). None (the default), Low, or the preset's own. D-0087's ladder starts where the setting
says, and a refused effort is written to `reasoningRefused` under the profile and model, so a reload
starts past it instead of paying a refused call on every page load. Changing the setting clears
the latch. It is a knob because "none" and "low" are a real trade on a provider that must reason,
and the one sentence it needs is plain (CLAUDE.md §4.15).

**Reopens if:** a state or summary left from the last session turns out to matter on the first reply
after opening (then run the state alone on the first generation), or an extension's ordinary
generations arrive without `quiet` and unlock the queue.

---

## D-0087 — An endpoint that must reason refuses `none`, so the ask steps down

**2026-09-28.** D-0086's first play test failed every call: OpenRouter answered GLM-5.3 with
`400 Reasoning is mandatory for this endpoint and cannot be disabled.` The profile's preset was
written for a Custom source, so its provider list never went out (ST sends it only when the
preset's own source is OpenRouter, `openai.js:2890-2892`) and OpenRouter routed to an endpoint
that cannot stop thinking. D-0086 assumed an unsupported ask would be ignored; it is refused.

**Decided.** On a `Bad Request` to a request that carried an effort, Cairn asks again one step
down — `none`, then `low`, then nothing, which is the preset's own setting — and remembers the
refusal for that profile and model for the session, so it is paid for once. The browser sees only
the status text (`chat-completions.js:2705-2710`), so the test is the 400 itself, and only a
request that carried an effort is retried: any other failure costs one request, as before. One
toast names the refused effort and the real fix, a provider that allows reasoning off.

**Reopens if:** a 400 turns out to be common for another reason on an OpenRouter profile (the
retry then doubles its cost), or OpenRouter starts returning its reason to the browser, which
would let the test read it instead of the status.

---

## D-0086 — Memory calls ask for no reasoning, and a growing index batch still gives up

**2026-09-28.** The first chain played entirely on Cairn (18 real messages, long on both sides) ran
its memory profile on GLM-5.3 through OpenRouter, then GLM-4.7 through a custom endpoint with
reasoning off. OpenRouter's activity export, filtered to this chat:

|         | calls | cost   | completion tokens | of which reasoning | hit the cap |
| ------- | ----- | ------ | ----------------- | ------------------ | ----------- |
| GLM-5.3 | 13    | $0.196 | 37,765            | 36,453 (96.5%)     | 6           |
| GLM-4.7 | 18    | $0.020 | 4,622             | 0                  | 0           |

Four 5.3 index batches spent all 6,144 tokens reasoning and returned nothing: 61% of the bill for
no output. The 5.3 summaries that did land averaged ~140 words against 4.7's ~95. Yet 5.3 was the
best model at 0d (D-0084), where it reasoned 1–383 tokens a call: **what made it good was never
the reasoning.** In play the preset's `reasoning_effort: auto` sent no effort, ST's OpenRouter path
hides reasoning rather than stopping it (`chat-completions.js:2306-2312`), and the preset's
include-body YAML only reaches a Custom source (`openai.js:2922-2924`) — which is why Matt had to
build a bare Custom profile to switch it off.

**1. Every memory request asks for no reasoning.** For an OpenRouter profile Cairn passes
`reasoning_effort: 'none'` as `sendRequest`'s override, which lands after the preset
(`custom-request.js:605`) and is the value ST itself sends for "Minimum" (`openai.js:2620`). Other
sources get nothing: they forward the value unchecked and not every provider accepts `none`. No
setting (CLAUDE.md §4.15): summarising under a thousand tokens of text needs no thinking, and no
run has shown a memory output that did.

**2. An index batch is keyed on where it starts** (supersedes D-0075's "tried again once the range
it would read moves on"). The range grew by a summary or two every reply, so the key changed, the
count restarted, and a failing batch was retried every turn and never given up — the four $0.03
calls above. Now it gives up after `MAX_ATTEMPTS` and is tried again after a reload.

**3. An `empty` or `truncated` failure says why in its toast**, the log carries `memory_model` and
`memory_reasoning` (the switch between models had to be read off latency), and a chat change
resets the index counts as it already did the other three kinds'.

**Not decided here: the summary prompt.** 5.3's density may be partly the reasoning; the prompt is
judged on output made without it.

**Reopens if:** an OpenRouter provider ignores `effort: none` (the activity export shows reasoning
tokens on a Cairn call), or a memory output is shown to need reasoning.

---

## D-0085 — Usable before tuned: the budget and the prompts are settings, caps are soft and hard, the pick loses the kind, and the log is per chat

**2026-09-26.** Matt's call after 0d (D-0084): the margins 0d measured are too narrow to tune the
prompts against one chat, so the next step is a build that can be installed and played on several
story chains, with everything a QA pass wants to move reachable from the panel. Six changes; the
first four supersede parts of earlier entries.

**1. `COMPACT_FRACTION` replaces `COMPACT_RATIO`** (supersedes D-0075's "derived rather than
chosen", and the plan to move the constant once at 0d, D-0081). The share was `1/(1 + r)` with `r`
measured, and 0d measured `r` from 3.4 to 5.7 across five models and three runs each — it is a
property of the model, not of the story. A fraction is what the budget actually uses, and it is
what we can set; how well a model's lines fit it is what the log shows. **Default 0.20**, near
`1/(1 + r)` for the GLM-class `r` ≈ 4 that Cairn will run on. It stays a ceiling, not a
reservation.

**2. The budget's numbers are settings** (supersedes D-0038's "no setting" for the block's share
and p4-plan decision 5's "derived, not a setting" for canon's). `memoryFraction` (0.35),
`canonFraction` (0.20), `compactFraction` (0.20), `rawWindow` (8) and `step` (8), each with one
plain sentence in the panel and a default equal to the constant it replaced, so an unconfigured
install behaves exactly as before. CLAUDE.md §4.15 says derive before adding a knob; these were
derived, and 0d is the evidence that the derivation does not transfer between models. A change to
the window or the step restarts the see-saw, so it lands as a first turn — a rebuild — and never
mid-cycle.

**3. Soft and hard caps** (supersedes D-0053 for index records and canon facts; state values are
unchanged). The prompt states the soft cap; the parser keeps anything up to **1.5×** it as written
and cuts past that at a word, with an ellipsis (`util/clip.js`). At 0d a `what` over its cap cost
the whole record — up to 44 of 85 for DeepSeek — and 131 of 1,335 lines were dropped; at 150 and
240 characters the same replies lose one `what`. Cuts are counted apart from drops
(`index_clipped_slots`, `compaction_clipped`), so the log still reports the applied change. **No
stored-shape change:** a stored string is only allowed to be longer, and every old record is still
valid.

**4. The pick no longer sees the kind** (D-0084 finding 2; chosen over cutting the kinds to two,
which would still have gated a promise labelled `minor`). `renderRecord` and `INDEX_HEADER` drop
the column and the canon prompt's example and rule are rewritten without it. The kind is still
written, because the inspector's and the log's kind spread is how a run shows whether the pass
discriminates at all.

**5. The index, canon and state prompts are editable** (supersedes D-0044's "built in, not a
setting", which D-0053 and D-0071 repeated). An edit missing the macro the call needs —
`{{summaries}}`, `{{index}}`, `{{state}}` and `{{messages}}` — falls back to the built-in prompt,
as the summary prompt always has (`resolvePrompt`). The objection was that an edit could only break
the parser; the fallback and the soft/hard caps between them make that a worse prompt, not a
broken tier, and prompt work is exactly what the next phase needs to do in play.

**6. One log per chat, appended to across sessions.** ST's upload endpoint replaces whole files,
so the first write of a session reads the file back (`src/users.js:1218`) and every write carries
what was there; a failed read-back writes nothing rather than risk replacing a trail. Every line
carries `chat_id` and `session`. And canon is shown as text in the inspector — in the prompt, left
out by the cap, and waiting for a rebuild — because the log carries counts only and a wrong fact
should be seen, not inferred.

**Found in the doing.** `reset()` never cleared the held compact split, so a new chat's first
block was fitted to the last chat's tail: the rebuild re-derived it, but after the fit had used it.
Now a test. And `hashString` returns `h:` and hex — a colon ST's upload refuses — which the
filename test caught before any log was lost.

**Reopens if:** a QA chain shows a setting nobody moves (fold it back to a constant, §4.15), or a
clipped fact or line that misleads where a dropped one would only have been missing.

---

## D-0084 — Stage 0d, run: the class reaches four of five spine lines at best, the kind gates in practice, and `r` is the model's

**2026-09-26.** The stage 0 fixture — the same 85 summaries, the shipped prompts and parser —
re-run on the model class Cairn will run on, through nano-gpt with `scripts/run-tier.mjs`. Five
models, three full runs each; DeepSeek-R1-0528 smoke-tested only. $0.37 in all. Scored against
the frozen `yardstick.md` exactly as D-0080 scored the reference; the verdict and every run's
output are in the corpus (`p5-stage0/0d/verdict.md`).

| model           | spine lines per run | register kept | `r` (lines only) |
| --------------- | ------------------- | ------------- | ---------------- |
| reference       | 5                   | yes           | 4.13             |
| glm-5.3         | 3, 4, 4             | 3 of 3        | 3.6–3.8          |
| gemma-4-31b-it  | 3, 3, 2             | 3 of 3        | 4.2–4.4          |
| deepseek-v4-pro | 2, 2, 3             | 2 of 3        | 3.5–3.7          |
| glm-4.7         | 2, 2, 1             | 2 of 3        | 4.3–5.7          |
| kimi-k2.6       | 0, 2, 2             | 0 of 3        | 3.4–3.6          |

**1. No run reaches five.** Line 4 (the army, the contract, her freedom) survives in 12 of 15 and
line 5 in 11. Line 1 fails in 13 and line 3 — the price of the power — in 11.

**2. The kind gates in practice** (D-0080 §1's watch item, now observed). Every index carries the
childhood promise at row 62, but 12 of 15 label that row `filler`, and the only two picks that
carry the promise are the only two indexes that labelled it `major`. Several picks cite nothing
but `major` rows. The prompt said the kind was a hint; a modest model obeyed it anyway. **Taken
in D-0085: the pick no longer sees the kind.**

**3. The register is a pick loss, not an index loss.** Kimi's indexes carry more captivity rows
than the reference's, and all three of its picks leave them out, so the canon reads as a rescue
romance. That is D-0071 decision 9's reopen condition met on one model. It is **noted, not acted
on**: a tone field is a design change, and one model on one chat is not the evidence to make it
on. The QA chains D-0085 makes possible are.

**4. The caps drop what these models write.** A `what` past 100 characters loses its record, and
DeepSeek lost 16–44 of 85 that way; up to 21 lines per run went the same way. **Taken in D-0085:
soft and hard caps.**

**5. `r` is the model's, not the story's.** 3.4 to 5.7 against the constant's 5.36, so the
constant was right for one model in two runs of fifteen. **Taken in D-0085: a fraction.**

**6. R1 cannot run the index at the shipped cap.** It spent all 6,144 tokens reasoning and wrote
nothing. Raising `INDEX_MAX_TOKENS` for a reasoning model is a design question, not a test setting.

**What was decided.** GLM is the baseline memory model for play. The prompts are not tuned against
this one chat: the margins are a line or two of five, and a fix fitted to one yardstick is the
teacher examining itself again. Instead Cairn is made usable (D-0085) and played on several chains
for a few days, and the prompts are tuned against that wider corpus.

**Reopens if:** the QA chains show the same misses — line-1-shaped facts lost from `background`,
captivity-shaped register dropped by the pick — on more than one model and chain, which is when
the prompt change D-0080 names, or D-0071's tone field, becomes the next step.

---

## D-0083 — Stage 4 as built: the log's field list is a test, and the inspector's renderers are pure

**2026-09-26.** P5 stage 4, the surface. Small in itself; two things found in the doing are worth
the entry.

**1. Two fields the run's own checks need were never in the log.** Stage 1's check is
"`examples_stripped` goes false→true exactly once **and** `budget_card` falls on the same turn —
both, or the reclaim did not happen", and `examples_stripped` was reported by the assembler,
rendered nowhere and logged nowhere. Stage 3's rename of the canon tally from `promoted` to
`picked` left five `compaction_*` fields reading a key that no longer existed, so they would have
logged `null` through a whole run. Neither was visible because **no disk-log test asserted on a
single canon or examples field.**

So the field list is now a test (CLAUDE.md §9.35): a fixture supplying every key the two queues
actually report, and an assertion that no `compaction_*` or `index_*` field comes out null. That is
the check that would have caught the rename on the turn it was made, and it is cheaper than the
run it would otherwise have spoiled. **The general lesson: a log field is not covered by the test
that covers the thing it reports.**

**2. The inspector's renderers are now exported, and it has a test for the first time.** It mixes
a DOM mount with pure string-building, and the string-building carries the invariants in words —
"6 shortened this turn _on a turn that was not rebuilding_" is how a demotion leak reads in play.
`renderSnapshot` and `renderSummaries` are exported for the same reason `state-section.js` and
`canon-section.js` were always separate: the pure part is the part worth checking, and the test
environment has no DOM by design (vitest.config.js, CLAUDE.md §1.3).

**What it shows.** A fidelity row (full against shortened, the tail's size, demotions with a
warning when the turn was not a rebuild, and summaries dropped for want of a line); an index row
(records against summaries, and the four-way split); canon's slots filled and facts that lost the
summary behind them; the examples latch in words, only once it has flipped; the lore cap inside the
reserves breakdown; and an index queue section between the summaries it reads and the pick it
feeds. Everything that is zero before it does anything renders nothing at all, so a chat that has
never indexed sees the panel it always saw.

**Reopens if:** the run finds something it needed that neither the panel nor the log carried, which
is the same failure this entry is about and the reason the field list became a test.

## D-0082 — Stage 0b, run: the kind earns nothing, the verdict flips only by supersession, and scenes stay closed

**2026-09-26.** The three zero-generation checks D-0072 left open, against the re-run labelling
fixture. Offline, no SillyTavern generations. Full workings in
`~/workspaces/cairn-corpus/p5-stage0/0b-findings.md`; none of it is in this repo (CLAUDE.md §3.13).

**The confound, named once:** the index, both picks and both segmentations came from one model in
one session, so each number is partly that model agreeing with itself. Check (a) _compares_ two
quantities produced under the same confound, so the comparison survives it; (b) and (c) rest on
single numbers and are weaker for it.

**(c) The `kind` does not help the ranker, and gating on it would lose the premise.** Measured as
a predictor of the 19 rows the stage-3 pick cited: `kind` is `major`/`cast` gives 47% recall at 35%
precision; `changed` or `background` filled gives **84% recall at 36% precision**; combining them
moves neither number, because everything the kind flags the slots already flag. Filtering to
`major`/`cast` leaves spine line 1 with **0 of its 3 rows**. So D-0070's "sort key, never a gate" is
now measured rather than argued, and the kind's remaining value is as a cheap prior for a model
that has not read the slots yet — not as a signal the ranker needs.

**The finding underneath it, which matters more than the check.** Rows 17, 19 and 39 — the
captivity rows, the only ones carrying the story's register (D-0080) — have **neither `changed` nor
`background` filled**. The one fact the genre read depends on is the one fact with no structural
anchor in the index; it is held up by `what` alone. That upgrades D-0080's concern from "a model
might drop it" to "the index gives it nothing to hold onto", and it is the first place to look if
0d's pick launders the story.

**(b) The verdict flips at ~27% of cited rows across a 40-row lag — and every flip is a
supersession.** The same index truncated at row 45 at matched selectivity cites 10 rows in 1–45;
the full pick cites 9; 8 are shared. Dropped later: the 6,500-gold asking price (row 42) and a
restatement of her captivity (row 27). Added later: row 19, a wording-level substitution inside the
same fact. Row 42 is the clean case — at lag 45 the price is the largest thing in the story, and by
lag 85 the army is destroyed and the contract has changed hands, so the number is one nobody needs.

**So D-0072's first proposed mechanism stays unbuilt, now with a measurement rather than an
absence.** That entry left accumulated strength alone because "nothing has shown the verdict
actually flips". It does flip — but wins-minus-losses would have to _unlearn_ row 42, and a ratchet
is exactly the wrong shape for a supersession. The forced-budget re-pick already absorbs it for
free: the later pick does not cite the superseded row, and the newest batch replaces the last
(D-0079). **A flip that re-picking handles is not evidence for a scoring mechanism; it is evidence
against one.**

**(a) Boundaries are more stable than importance — and it is not a reopen.** Segmented at both
lags, the boundaries inside rows 1–45 agree **6/6 (100%)** against importance's 73%, under the same
confound. But D-0072 asks for _both_ conjuncts, and the second — do boundaries line up with Tier 1
state changes more often than chance — is unanswerable from this fixture, which holds summaries and
their index and no state records.

**The bar has also moved, which is the part to carry forward.** Scenes were proposed as the
_selection unit_, and stage 3's gate has since reached 5 of 5 spine lines without them (D-0080). A
more stable boundary is only worth the recursive-rollup hazard `DESIGN.md` §1–2 was founded to
avoid if selection is failing, and it is not. **What would reopen scenes now is a capacity problem,
and capacity is not the binding constraint** (D-0064) — so D-0072's set-aside stands on a firmer
footing than when it was written, not a shakier one.

**Reopens if:** the Tier 1 alignment is ever measured and comes back strong _and_ selection starts
failing on a chat where the index is correct. Both, not either.

## D-0081 — The labelling pass, re-run in the v4 shape: `background` reaches what the record could not, and `r` falls to 4.13

**2026-09-26.** The stage 0a/0c pass re-run over the same 85 real summaries, because the record's
shape changed under it: stage 2.5 added the `background` slot and the prose `line` (D-0076, D-0078)
and the 85 reference records predate both. Run with the shipped prompt through the shipped parser,
batched 15 as the queue batches it. Written as `records-v4.json` beside the reference, which is
untouched (CLAUDE.md §3.14).

**1. `background` did exactly what it was added to do.** "Namtira" appears **0 times** in the 85
reference records and **12 times** in the re-run's, and the promise is carried explicitly in two of
them. The fact the pick built spine line 1 from is made of three `background` clauses (D-0080). The
one real loss stage 0c measured is closed.

**2. A record now costs 51.0 tokens, not 38.2 — and that is the slots doing more work.** The
re-run fills `because` on 70 of 85 records against the reference's sparser hand, and adds
`background` on 25. The whole 85-record index renders to 4,338 tokens, so 159 would be ~8,100: the
pick's prompt measured 5,323 tokens over 85 records including the scaffolding. **One call still
holds**, which was the claim D-0076 re-argued when 20 became 38; it is worth noting the number has
now moved twice in the same direction and that the one-call claim is what to re-check, not the
per-record cost.

**3. `r` falls from 5.36 to 4.13, so the derived share would be 19.5% rather than the shipped
15.7%.** The reference's 23.0-token line was a 21-sample written ad hoc before the slot existed;
the re-run's 29.8-token line is all 85, written to the shipped prompt's actual instruction. The
second number is better grounded — but **`COMPACT_RATIO` is deliberately left at 5.36 until 0d**,
for two reasons. The constant should move once, on the model that will actually run it, not twice.
And the error is in the safe direction: a _higher_ `r` gives the compact tail a _smaller_ share, so
the tier is under-provisioned rather than over, and the full tier's rebuild spacing is never spent
on lines that do not exist. Horizon at 15.7% is ~82 summaries against ~86 — a few summaries of
history, not a correctness question.

**4. The pass labelled `major` 24 times against the reference's 34** (hand count: 14). Better, and
still high. Same prompt, same summaries, different session — which is itself the finding: the
label is noisy between runs of the _same_ model, let alone between tiers, and D-0082 then measured
that it earns nothing anyway.

**`scripts/calibrate-tier.mjs` grew `batches` and `assemble`** so the next re-run is mechanical
rather than hand-batched: render the prompts, answer them, assemble through the shipped parser,
measure. `assemble` refuses to overwrite an existing records file (§3.14). That is the harness 0d
needs, and 0d needs nothing else built.

**Reopens if:** 0d's `r` lands near the re-run's rather than the reference's, which would settle
`COMPACT_RATIO` at something closer to 4 and move the share with it.

## D-0080 — Stage 3's gate: the pick contains the spine, and the `background` slot is what made line 1 reachable

**2026-09-25.** P5 stage 3's check (docs/p5-plan.md, "the phase's actual claim"), run as a
fixture and not as a run (D-0061). Zero SillyTavern generations; one model call, made offline
against the prompt this repo ships. Outputs in `~/workspaces/cairn-corpus/p5-stage0`
(`pick-prompt-v4.md`, `pick-reply.json`, `pick-score-v4.md`, `pick-verdict-v4.md`), none of them
in this repo (CLAUDE.md §3.13).

**The result: 5 of 5 spine lines present, so P5 continues.** Each yardstick line is carried by
one or two of the ten picked facts, and the three facts beyond the spine are all things a reader
given only the five would miss. The pick cost 5,323 prompt tokens over 85 records and rendered to
288 tokens of canon, against canon's post-reclaim room of ~1,591 — so the block is not the
constraint and the slot count is.

**The freeze held.** `yardstick.md` was written into the corpus before the index the pick reads
was written, and it is Matt's own ~90-word telling, not the labelling pass's output
(docs/p5-plan.md §5: the teacher must not also be the examiner).

**1. Line 1 was reachable only through `background`, and only because the kind is not a gate.**
D-0076 found "Namtira" ten times in the summaries and zero times in the 85 reference records and
called it a stage-3 risk. With the `background` slot in the shape, the re-run pass carries it
twelve times — and the fact the pick built from it cites three rows, **all three labelled
`description`**. So the index's own label would have thrown the story's premise away if it
filtered. D-0070's "sort key, never a gate" is load-bearing, not stylistic, and now has a fixture
behind it (`test/assembler.test.js`).

Across the whole pick the 22 cited rows are 11 `description` and 11 `major`, with no `filler` or
`cast` row cited at all. That is a weaker result for the same claim than the Namtira case is a
strong one, and it is the thing to watch in 0d: if a modest model's pick only ever cites `major`,
the label is gating in practice even though nothing in the code lets it.

**2. The genre read agrees — and rests on one fact of ten.** Asked of the canon alone and of a
sample of real summaries, both come back as the same dark story rather than P4's bubbly
adventure. But delete the one line about what was done to Esin in captivity and the remaining
nine read as a rescue adventure with a happy ending. That line is also the one a model is most
likely to drop, because the prompt tells it to leave out how anyone felt and those events sit
close to that instruction. **This is D-0071 decision 9's reopen condition, stated concretely:**
if a lower-tier pick over the same index leaves the captivity out and the genre read diverges,
selection is not safely carrying the register and a tone field earns its place.

**3. What the gate does not establish.** The records and the pick came from the same top-tier
model in one session, and a model that wrote an index has an advantage over one that only reads
it. The yardstick is independent and that is what makes this a gate at all — but the reference is
not the target (D-0076), and **0d is what says whether a GLM/Kimi/DeepSeek-class model reaches
the same five lines.** Stage 3 passing means the harness is not wrong; it does not yet mean the
harness works where it has to run.

**Reopens if:** 0d's pick misses a spine line the reference reached, which is a harness problem
and not a model problem — the fix is in the prompt, not in the model routing.

## D-0079 — Stage 3 as built: canon is a pick that cites its records, and the fold reads one batch

**2026-09-25.** P5 stage 3, implementing D-0071 and D-0070. Five choices made while building,
each of which could have gone another way, plus one latent bug the work surfaced.

**1. A fact cites the records it was picked from, and dies when they all do.** D-0071 promised
that a wrong fact "stops being permanent … removable by fixing the record it came from", and
nothing in the plan said how. The answer is a `from` list on the stored fact: row numbers as the
model cites them, mapped to chat indexes by the caller, checked against `readIndex` on every
read. Delete the record, edit the message, resummarise or branch, and the fact goes with it —
with no rollback code, the same shape as the rest of the store (D-0045). It is also cheap
grounding: a model that must name the row invents less than one that need not, and a fact citing
_no_ row is refused outright, because an uncitable fact is a permanent one again.

A fact survives while **any** one of its rows does, not while all do. A line that chains two rows
is still grounded when one is edited away, and dropping it then would lose something true.

**2. The fold reads one batch — the newest — rather than the union.** A pick supersedes by
definition, so a union would be the bag D-0071 undid, and an older batch would go on asserting
what the newer one deliberately left out. This is the change with the most reach: with a bag,
"admit only at a rebuild" fell out of filtering one list by the admitted mark, and with a
replacement it cannot, because the newest batch would admit itself by being the only one there
is. So the assembler now folds **twice** — once at the mark for the block, once unfiltered for
what a rebuild would admit — and D-0067's invariant is unchanged from the outside.

**3. `slots` is stored on the batch, because a short answer is not an unanswered question.**
"Re-derivation is due when the picked set would change" is not implementable as written: a
four-fact reply to a ten-slot pick looks exactly like a pick with six slots still to fill, and
would re-fire forever. Storing what was _asked_ makes the four cases finite and terminating —
nothing picked yet, the index grew, a fact lost its records, the user moved the slot count.

**4. An empty pick is a rejection, where P4's empty promotion was an answer.** `{"promote":[]}`
was a real reply to "is anything here permanent". There is no real reply to "choose the ten rows
this story cannot be told without" that chooses none, when there are rows. This inverts D-0074
item 3 for the same reason it was decided there: the question's shape decides, not the tier.

**5. The slot count is a setting and the token cap is not.** `canonSlots` (default 10, 1–16) is
the one knob, one plain sentence (CLAUDE.md §4.15). `canonCap` stays as the block's own ceiling,
so the two kinds of "full" are separate: the slot count is the size of the question and the cap
is what the block can afford to answer with. `canonFull` now means the cap bound it, which is the
only one of the two that is a problem.

**What was deleted:** `pendingCompaction`'s pressure test, evict-set simulation and once-per-cycle
`covers` test; `canonRoom`, `COLD_FACT_TOKENS` and `MAX_FACTS_PER_PASS`; the per-pass `room`
plumbing through the assembler, the job and the prompt. The derive half is smaller than what it
replaced, as D-0071 said it would be.

**The latent bug, worth paying for once (CLAUDE.md §6.27): a cycle that only appears outside the
test runner.** Adding `canonSlots` to `DEFAULT_SETTINGS` made `store/schema.js` import
`memory/canon.js`, which imported `store/chat-store.js`, which imports `store/schema.js`. Vitest
resolved it; plain `node` threw `Cannot access 'DEFAULT_SLOTS' before initialization` on the first
script that entered through a different module. The fix is the rule the neighbouring file already
states: `canonFor` takes `readCanon` and `readIndex` as arguments, exactly as `pendingIndex` does,
so `memory/canon.js` imports nothing from `store/` and is pure (CLAUDE.md §1.3). **The lesson is
that the test runner is not a cycle detector**, and a module in `store/` that reaches into
`memory/` is the shape to refuse.

**Not in this stage:** the panel and inspector surface, which is stage 4. A run is still read from
the disk log, which now also carries `canon_slots`, `canon_picked`, `canon_rederived`,
`canon_lost_sources`, `canon_reason`, `index_records` and `index_kinds`.

**Reopens if:** play shows canon churning — a pick re-derived every rebuild with the facts
reshuffled rather than added to — which would mean a replacement fold needs a stability term the
forced budget does not give it.

## D-0078 — Stage 2.5 as built: the tier's split freezes at the rebuild, and `chars` must move with `text`

**2026-09-25.** P5 stage 2.5, implementing D-0075 and D-0076. Six choices made while building,
each of which could have gone another way, plus one bug that is exactly the kind CLAUDE.md §6.27
says to pay for once.

**1. The split is frozen at the rebuild turn, which makes the invariant structural.** D-0075
promised that a demotion only ever lands on a turn already rewriting the block's head, and the
obvious implementation — check the turn before demoting — is a rule that has to be obeyed in every
future call site. Instead `assembler.js` holds `heldCompactCap` across a see-saw cycle and
re-derives it only where `rebuilt` is true, exactly as `admittedCap` does for canon (D-0059). The
caps then _cannot_ move mid-cycle, so an ordinary turn has nothing to demote and the property is
true by construction rather than by inspection. `test/assembler.test.js` still asserts it over a
ninety-turn run, because a structural argument that is never tested is a comment.

**2. The share is a ceiling, not a reservation.** `tierSplit` takes `available` — what the compact
lines on hand would actually cost — and gives the tail `min(share, available)`. Without that, every
chat would lose a sixth of its scene budget to an empty tail from the turn Cairn is installed,
which is D-0068's card-and-examples disagreement in a second place: a reserve for something that is
not in the prompt. With it, a chat with no records behaves exactly as it did before the tier
existed, and `test/budgeter.test.js` pins that equivalence against a fresh single-fidelity fit.

**3. `isRebuild` counts demotions as well as evictions.** A demotion rewrites the same bytes an
eviction would, so by D-0067's own argument it is a head-change. Leaving it out would have let the
_first_ demotion on a turn look like an ordinary turn to everything downstream — the World Info
re-prioritisation, the canon admission — which is the drift `rebuild.js` exists to prevent.

**4. `recoupled()` moved onto the full tier.** The see-saw grows in full summaries only. A guard
still reading the whole scene budget would report slack the growing tier does not have, and it
would stop guarding the moment the tier existed, invisibly. With no tier `fullCap` _is_ the scene
cap, so nothing changed for a chat without records.

**5. No overlap between index batches.** The qvink-era batching that D-0064 credits used 10–15
summaries with a little overlap, and the overlap was there because that pass _judged_ which
summaries mattered and needed its neighbours to do it. This pass extracts what one summary says and
explicitly does not judge, and the compact line is a compression of one summary in isolation, so
overlap would cost tokens and buy nothing. A short reply is not a failure either: the unanswered
summaries are still pending on disk and come back in the next batch.

**6. The index gate reads the handover, not `keepCanon`.** While qvink owns the block Cairn writes
no records, because nothing would read them (D-0020, D-0027). But a user who turned _canon_ off
still gets the compact tier, so `keepCanon` has no say — the records are two things at once now.
This is also why the summary and state test harnesses had to shut the gate with `writing: false`:
the queue genuinely has a fourth kind of work in it now, and those files are about the first two.

**The bug worth paying for once: `chars` must move with `text`.** `blockChars` sizes a candidate
list by each item's `chars` field, not by `item.text.length`, because the budgeter's drop-loop calls
it once per dropped summary and the arithmetic is the point (`prompt/assembler.js`). The first
working version of `fit` swapped in the compact line as `text` and left `chars` at the full
summary's length — so every demoted summary was still _priced_ as the summary it replaced, the tail
filled instantly, and the tier bought exactly nothing while looking like it worked. It was visible
only because a report field read `blockCompact: 0` with `demoted: 6`. The lesson is general: in
this codebase a rendered length and its cached size are two fields, and a function that rewrites
one owes the other.

**Not in this stage:** the panel and inspector surface, which is stage 4, and selection, which is
stage 3. The run can be read from the disk log alone — `memory_block_full`,
`memory_block_compact`, `memory_demoted`, `memory_compact_missing`, `memory_compact_cap` and the
`index_*` queue fields are all in it.

**Reopens if:** play shows a demotion breaking the prefix somewhere other than the block's head,
which would mean choice 1's freeze is not enough; or if the index queue cannot keep ahead of the
boundary in a long chat, which `memory_compact_missing` reports and which is a scheduling fix, not
a design one.

## D-0077 — Migration is not a planning consideration until the user says it is

**2026-09-25.** Stated by the user while stage 0c was being written up, and logged here as a
deliberate relaxation of CLAUDE.md §8.32 rather than a quiet work-around (that file's own
instruction).

**The decision.** Store shape changes do not need a migration, an old-shape fixture or a version
bump planned for them for now. Worst case, chats played on a shipped build end up with metadata a
later shape change invalidates. The user does not expect to return to those scenarios long term,
so it is not worth the design weight, and he will say when it changes.

**Why it is cheap to accept, which is the part worth recording.** The artefacts at risk are the
_derived_ ones — index records, canon, the compact line — and every one of them is re-derivable by
a backfill from the summaries, which are what actually cost model calls. Invalidation degrades to
"no record", which `pendingIndex` already treats as work to do (D-0074). So the realistic cost of
skipping a migration is a backfill, not lost memory.

**What this does not relax.** A store from the _future_ is still refused rather than overwritten,
and an unreadable entry still degrades to nothing rather than to a guess (D-0074). That is safety,
not compatibility: it stops us destroying data we cannot read, which is a different promise from
carrying old shapes forward. The v1–v3 fixtures and their migrations stay; nothing is deleted.

**Reopens when:** the user says migrations are needed — most likely once a chat exists he means to
keep. From that point §8.32 applies as written again, and the first shape change after it owes a
migration and an old-shape fixture.

## D-0076 — Stage 0c, run: the compact tier is a prose line on the record, and a record costs 38 tokens

**2026-09-25.** P5 stage 0c, run over the 85 real summaries of the Esin chat with
`scripts/calibrate-tier.mjs`. The labelling model was this session's frontier model reading the
summaries once, offline; the outputs live in `~/workspaces/cairn-corpus/p5-stage0` and none of
them are in this repo (CLAUDE.md §3.13). Four questions were asked and all four answered, two of
them against what the plan assumed.

**The measurements.** 85 summaries, 10,462 estimated tokens, mean 123.1, median 125, range
76–160. One record written for each, all 85 passing `validRecord`:

|                                           | mean     | median | range  |
| ----------------------------------------- | -------- | ------ | ------ |
| full summary                              | 123.1    | 125    | 76–160 |
| rendered record (`renderRecord`)          | **38.2** | 33     | 25–68  |
| prose line (n=21, sampled across the arc) | **23.0** | 23     | 18–28  |

**1. A record costs 38 tokens, not ~20 — stage 0's gate fails as stated.** 159 of them is ~6,074
tokens, not D-0070's ~2,700. The plan named this branch in advance ("if it comes back at 40 … the
one-call claim needs re-arguing"), so here is the re-argument: **one call still holds.** ~6,000
tokens in and ~150 out, once every ~22 messages, is still a fraction of one summary call's
frequency, and no part of the design needed the index to be small — it needed it to fit in one
context, which 6k does comfortably. What does not survive is quoting ~20 tokens anywhere; every
budget that used it is corrected to 38.

**Where the tokens are, which is the finding that matters:** of 38.2, the slots
(`what`/`changed`/`because`) are **29.4** and the machinery (`n`, `kind`, `who` and the five
separators) is **10.5**. The block has no use for `kind` at all and does not need names repeated
in a column when the prose already names them — so a quarter of the record is dead weight in the
one place the tier wanted to spend tokens.

**2. The compact tier is prose, and it is a slot on the record rather than a second artifact.**
Read as block text, the rendered index reads as a table, and the join to the full summaries in
`chain.md` is visibly two documents stapled together — pipe-delimited columns, then flowing past
tense. The prose lines read continuously with the full summaries and cost 23.0 tokens against the
record's 38.2, which takes `r` from 3.23 to 5.36 and the derived share from 23.7% to 15.7%:

| tier artifact              | r        | share     | full held | compact held | horizon       |
| -------------------------- | -------- | --------- | --------- | ------------ | ------------- |
| none                       | —        | —         | 51        | —            | 51            |
| rendered record (option B) | 3.23     | 23.7%     | 39        | 39           | 78 (+53%)     |
| **prose line (option A)**  | **5.36** | **15.7%** | **43**    | **43**       | **86 (+69%)** |

So option A wins on cost _and_ on readability, which was not the expected result. But option A as
D-0075 described it — a second artifact with its own prompt, parser, store key and schema bump —
is not what to build. **The index pass returns the line in the same reply as the record**, as one
more slot on the record: one call, one store key, one parser, and prose in the block.
`renderRecord` keeps rendering the slots without it, so the deriver's input stays ~6,074 tokens
and does not grow by the lines.

**It lands with stage 2.5 and there is no reason to wait.** Nothing anywhere holds a v4 index
record — the queue wiring is stage 3 — so the slot can be added to the shape before anything has
written one. Migration is not a consideration either way (D-0077).

**3. Four of the five frozen yardstick facts survive the compaction; one is lost, and it is lost
in the record, not in the tier.** The 5,800-gold fabricated debt, the entity and its unknown
price, the orc army bought against her contract and kept as proof, and settling in Avalas all
come through. The miss is the first line — _grew up in Namtira and promised themselves to each
other_. **"Namtira" appears ten times in the 85 summaries and zero times in the 85 records.** It
is always in a background clause, and a 100-character `what` spends itself on the foreground
event; the promise survives only thinly, in two late records about keeping it.

**That is a stage-3 risk, found for the price of stage 0.** The pick reads only the index, so a
fact the index never carries can never be canon, and this one is a fifth of the spine. It is
D-0074's reopen condition met: the record needs somewhere for the standing background a summary
mentions in passing. Whether that is a fifth slot, a longer `what`, or a rule in the prompt that
names of places and origins go in `who` is decided when the slot for the prose line is added —
one shape change, not two.

**4. The kind is over-labelled, which is an argument the plan already made.** The pass produced
major 34, description 16, cast 4, filler 31 over the same 85 summaries that D-0064's hand count
scored as 5 cast, 14 major, ~66 description or filler. Different judges with different framings —
the hand count asked what mattered to the whole story, the pass asked what each summary contains,
with no forced budget — but the direction is the lesson: **an extraction with no budget says
"major" two and a half times too often.** If the kind gated the pick, 34 majors would flood it;
as a prior over a forced-budget pick (D-0070, D-0071) it costs nothing. Treat the label as weak
evidence and keep the budget forced.

**Corrections to numbers quoted elsewhere.** The held horizon without the tier is **51**
summaries, not 57: the plan derived ~112 tokens a summary from `stepTokens`, and the measured mean
is 123.1. `docs/p5-plan.md` §1 and its tier paragraph are updated to the measured values.

**Reopens if:** a lean extraction from the modest model that will actually run this comes back far
under 38 tokens a record — the machinery is fixed but the slots are not, and the share follows
`r`. Also if the prose line, written in the same call as the record, degrades the slots; then the
line splits into its own call and option A is built as D-0075 first described it.

## D-0075 — The block holds two fidelities: summaries demote before they evict

**2026-09-25.** P5 stage 2.5, added to `docs/p5-plan.md` after stages 1 and 2 were built. The
block has always held one fidelity of summary and dropped what would not fit. A fixed share of it
now holds a _compact_ fidelity instead, so distant history is demoted rather than evicted.

**The problem it answers.** Even after the reclaim, `sceneCap` holds ~57 summaries — a horizon of
~57 messages of story, and everything older is simply gone. Canon is supposed to be what survives
that, but canon is a spine of five to twelve lines: it is not a substitute for knowing what
happened eighty messages ago, and it was never meant to be.

**The share is derived, not a setting** (CLAUDE.md §4.15). If a compact line is `r`× smaller than
a full summary, the share `s` at which the compact tail holds as many messages as the full tier
does is `(1 − s) = s·r`, so `s = 1/(1+r)` — 20% at 4:1. Beyond that the tail buys lines about
scenes a hundred messages back by spending the full tier's rebuild spacing, which is the wrong
trade in both directions. On the post-reclaim numbers: full tier ~45 summaries, compact tail ~42,
horizon ~87 against ~57, recoupling 3.4× → ~2.7×, rebuild spacing ~27 messages → ~22. `r` is
unmeasured and stage 0c measures it (`docs/p5-plan.md`).

**Four choices that make it cheap rather than a new mechanism:**

**1. Demotion is eviction's gentler sibling, and it lands in a slot already paid for.** `fit()`
drops oldest-first from the block's head (`src/pipeline/budgeter.js:180-190`), so demoting those
same summaries rewrites the same bytes. Batched to the rebuild turn (D-0067), the prefix break is
the one that turn was taking anyway — the extra cost is zero, not small. This is the whole reason
the tier is affordable, and it is also the claim stage 2.5's check has to confirm: if a demotion
adds a _second_ break, this decision is wrong about where demotion is free.

**2. The compact artifact is the index record, rendered** (option B). D-0070's record already
exists per summary, is derived from the summary alone, is bounded at ~20 tokens and branches for
free — a second prose artifact (option A) would need its own prompt, parser, store key, schema
bump and backfill to produce something the same size. Stage 0c decides it by reading rendered
records as block text: if they read as history rather than as a table, option B ships; if not,
option A is built. **Under option B the deriver and the roleplay model read the same artifact**,
which is worth more than the call it saves — a record that reads wrong in the block is one that
would have ranked wrong in the pick, and it is visible in play before stage 3 exists.

**3. Compaction is lazy and batched, never per message.** A second call on every message taxes
every chat forever to buy something only aged-out summaries use, and most chats never reach the
boundary. The compressor sees the full summary in isolation by design, so running it late costs
nothing in quality: it is queued as a summary approaches the boundary and batched 10–15 like the
index pass. **If the compact text is not there at the rebuild turn, the summary keeps its full
text and evicts exactly as it does today** (CLAUDE.md §4.17) — the tier can be late, never wrong.

**4. `recoupled()` moves onto the full tier.** The see-saw grows in full summaries, so a guard
that keeps measuring the whole scene budget stops guarding the moment the tier exists, silently.
This is the one place the tier can break something currently correct, and it gets a property test
over random caps, shares and step sizes.

**Why this is not D-0065's forbidden reorder.** That was letting the budget guard sacrifice
summaries to protect canon under pressure. This changes the _fidelity ladder_ under the summaries
and never spends a summary on canon; the priority order in `budgeter.js` is untouched, and canon's
share is taken before the split, so `canonCap` does not move.

**Why it is not D-0039 reopened either.** D-0039 found that condensing a summary destroys the arc
— for the messages just behind the raw window, where the model reads summaries as a narrative
bridge. It says nothing about a scene ninety messages back, which the block currently holds at
_zero_ fidelity. The summary prompt does not change; what changes is that the block stops having
only one fidelity to offer.

**Why it goes in before stage 3.** It needs stage 2's record and nothing from selection, and at
~87 summaries of held history against qvink's ~34 at the same budget it puts Cairn at parity or
better on the axis the user plays on. Real chats then accumulate as a by-product of using it,
which is what the summary-quality judgment (D-0041) and later fixtures need anyway. **Migration is deliberately not a
consideration** (D-0077): a played scenario may end up with metadata a later shape change
invalidates, and that is accepted.

**Reopens if:** stage 0c comes back with `r` near 1 — a compaction that saves nothing has no tier
to pay for — or if stage 2.5's check finds a demotion breaking the prefix somewhere other than the
block's head, which would mean the free-slot argument in choice 1 is wrong.

## D-0074 — The index record's shape: hashed to the summary, and degraded rather than dropped

**2026-09-25.** P5 stage 2, items 4 to 6. Implements D-0070 and D-0067; the four choices below
were made while building and are logged because each of them could plausibly have gone the other
way, and the next session should not re-derive them (CLAUDE.md §6.26).

**1. A record is hashed against the summary, not against `mes`.** The record is a reading of the
summary, so the summary is what it depends on. An edited message invalidates the scene, which
invalidates the record through it; a _resummarise_ invalidates it too, which a hash of `mes`
would have missed entirely — the record would have gone on describing prose that no longer
existed. It also means a record can never outlive the summary it came from, so `pendingIndex`
needs no extra bookkeeping to find the work: no valid summary, no valid record.

**2. An unreadable kind degrades to `filler`; a missing `what` drops the record.** The kind is a
prior the deriver may overrule (D-0070), so losing it costs a hint. The slots are the part that
cannot be recovered without another call, so they are kept whenever they are readable. `filler`
rather than a guess because it is the least privileged of the four: a mislabelled record can
still be picked, and cannot be promoted by its label alone. Every degrade is counted, so what
the panel reports is the applied change (CLAUDE.md §4.18).

**3. A reply with no records is a rejection, unlike the canon pass.** `{"promote": null}` is a
real answer to "what here is permanent" — the summaries held nothing durable. There is no real
answer to "write one record for each of these fifteen summaries" that writes none, so an empty
`records` is a broken reply rather than a finding. A _short_ batch is different again: it is
reported as what came back, and whether it is enough to write is the caller's call.

**4. `rollback` is not a rebuild turn.** A branch or a swipe rewrites the block's head, so by
D-0067's wording it looks like the place to batch discontinuous work. It is not: a rollback also
rolls the _store_ back, so the records a re-derivation would read are the ones that just went
away, and the fold already gives the correct smaller set for free (D-0045). The head-change is
paid either way; the work is not. `src/prompt/rebuild.js` is now the single definition, and
test/rebuild.test.js fails if any other module composes the condition itself (CLAUDE.md §9.35) —
which is the mistake this guards, because a second slightly-different rebuild condition is
invisible in play.

**What the record costs, stated honestly.** The slots are clauses, so a filled record renders to
~68 characters, ~17 tokens by our estimator, and 159 of them ~2,700 — D-0070's one call. That is
the _expected_ cost. The caps put the ceiling at 463 characters, ~116 tokens, which is not the
same number and does not pretend to be: the caps stop a pathological record, they do not make
the average true. **Stage 0 is still what confirms it** (`docs/p5-plan.md` §5), and if a real
record comes back at 40 tokens the one-call claim needs re-arguing before stage 3 is built.

**What was confirmed against the real chats**, by length and count alone, no content read
(CLAUDE.md §3.13): a summary is ~3 sentences, median ~544 characters, and names 4 to 5 distinct
people or places, 8 at the most. So four name slots and a 100-character clause are the right
order of size, and `MAX_WHO` matches canon's `MAX_ENTITIES` deliberately — they are the same
people.

**Reopens if:** stage 0's labelling pass shows a real record needs a fifth slot or a longer
`what`, which is a store version and a migration, not a tweak.

## D-0073 — The lorebook cap is a Cairn setting that writes ST's, and it persists

**2026-09-22.** P5 stage 1, item 3. Scopes D-0069 rather than superseding it: the cap, the
ordering and the trim are still ST's, and Cairn still only decides the _when_. What changed is
what "Cairn sets it" costs.

**What we found.** `world_info_budget_cap` is an `export let` inside `world-info.js`
(`public/scripts/world-info.js:81`) and is not on `getContext()`, so it cannot be assigned from
outside the module the way `power_user.strip_examples` can. Both routes that do set it persist:
`updateWorldInfoSettings` ends in `saveSettingsDebounced()` (`:819`, `:852`), and the field's own
handler calls `saveSettings()` (`:6297`). It is also global rather than per-chat. **So there is
no version of this write that lasts only for the session** — which is exactly the escape D-0068
used to make the examples latch safe, and it is not available here.

**The decision.** It becomes a Cairn setting — `loreCap`, default 3,500 tokens — written into
ST's `world_info_budget_cap` at load and whenever it changes (`src/prompt/lore-cap.js`). `0`
means what ST means by it: no cap. A number the user can see, raise, lower or switch off is the
honest form for something that changes every chat they have, and it is one knob with one
sentence (CLAUDE.md §4.15).

**Why not a cap Cairn keeps to itself.** Two independent reasons, and each alone is fatal:

- `loreReserve` is bounded by `loreBudget`, which reads `world_info_budget` and
  `world_info_budget_cap` as live exports (D-0016). A private cap would trim the held set while
  the reserve still counted ST's larger budget, and the whole reclaim would disappear into the
  margin with nothing to see — the card-and-examples disagreement of D-0068, exactly.
- ST's scan obeys its own budget and nothing else (`:5061`). Entries that activate by keyword
  are added up to _that_ number regardless of what Cairn holds, so a private cap would leave the
  reserve claiming 3,500 against a prompt that can carry 4,982. A reserve that is not an upper
  bound is what `prompt/reserves.js` exists not to be.

**Where 3,500 comes from.** The P4 run's book weighed 4,982 tokens of a 23,040-token prompt
against a 25% (5,760) budget that had never bound. 3,500 hands ~1,480 back to the memory block
and still leaves the lorebook more room than the character card has. It is a default, not a
derivation, because the right number depends on a book we cannot see from here.

**A discovery worth the entry** (CLAUDE.md §6.27). `Number(null)`, `Number('')` and
`Number(false)` are all `0`, and `0` here means _uncap the lorebook_. A missing setting or a
blanked input would therefore have silently removed the cap while looking like a no-op. Caught
by a test that asserted the refusal, not by reading the code.

**Reopens if:** a released ST puts the setting on `getContext()` or offers a non-persisting
write, in which case the knob can go back to being derived.

## D-0072 — Scene segmentation is explored and set aside; P5's shape is unchanged

**2026-09-19.** A day-after re-examination of D-0070 and D-0071. It changed nothing in
`docs/p5-plan.md`, and this entry exists so the next session does not re-derive it
(CLAUDE.md §6.27).

**What prompted it.** A single message can be unjudgeable at write time and pivotal later: a
passing remark that someone has always wanted to run a studio is filler until her parents
disapprove and her partner backs her, three messages on. That is the general case, not an edge
case, and it says the write-time kind field (D-0070) is a _judgment_ wearing an extraction's
clothes.

**The frame that survives, and it is the useful part.** Split the work by what each scope can
actually know:

|             | scope                      | knows                                                 | cannot know               |
| ----------- | -------------------------- | ----------------------------------------------------- | ------------------------- |
| **extract** | one summary, at write time | what was said and done; facts stated outright         | whether any of it matters |
| **judge**   | the whole index, at a lag  | what a record amounts to once its consequences landed | —                         |

Only judgment needs context, so only judgment pays for context. Extraction stays one-shot,
local and written once, or re-extraction on every new neighbour puts us in N² calls with nothing
ever final. **Extraction must therefore be generous, not selective** — an extract prompt that
decides what is worth recording throws away the raw material the later pass needs, and no
amount of downstream context recovers it. That is the same pressure that lengthened the summary
prompt (D-0039), one layer down.

**Why the plan did not change.** D-0070 already places the kind as "a sort key, not a gate", has
the ranker read all 159 records, and lets it overrule the label. The slots are extraction and
are safe to write once. The gap is narrower than a rewrite: the doc does not say in as many
words that the write-time kind is a _noisy prior_, and this entry says it.

**Two mechanisms were proposed and neither is built.**

- **Accumulated strength from forced-choice re-evaluation.** Re-assessing on a clock is not a
  second sample — asking the same question over the same context is one verdict counted three
  times, and the score would measure our own repetition. A trigger of _materially changed
  context_ fixes that, and strength would have to be wins-minus-losses so it can fall, or it is
  a ratchet that rebuilds qvink's long-term pile. Real, but unbuilt: nothing has shown the
  verdict actually flips.
- **Scene segmentation as the selection unit** — "which scene does this belong to" instead of
  "is this important", canon as a pick over scenes. Appealing because a boundary is locally
  decidable _and_ stops changing once a scene closes, which is precisely the property importance
  lacks; it would also have replaced retirement-after-K-passes with a fact about the story's
  structure, and Tier 1's location and present-cast changes (D-0043) are a free grounding signal.
  **Set aside** because summaries → scene summaries → canon is structurally the recursive rollup
  `DESIGN.md` §1–2 was founded not to steal; the survival argument (non-destructive, one level,
  selection before compression) has to be actively held and guarded with an invariant, which is
  machinery in itself. Scenes are also episodes under another name, and P5 cut episodes as
  answering _capacity_ (D-0064). Granularity in roleplay is genuinely ambiguous — twenty
  messages of two people talking is one scene or four — and a segmenter forced to emit
  boundaries emits arbitrary ones.

**The prior art is a recollection, not a citation.** A manual SillyTavern extension where the
user tags a scene's start and end and it writes a keyword-triggered lorebook entry. The local
extensions directory holds only qvink's `SillyTavern-MessageSummarize` and Cairn, so it is
uninstalled or misremembered by name. Its four failure modes are first-hand and worth keeping:
manual tagging, fed raw messages rather than summaries, no sense of where the scene sat in the
story, and an isolated keyword-scanned entry.

**Reopens if** either measurement comes back positive, and both are zero-generation checks
against the step-0 labelling fixture: (a) segment the 85 real summaries at two different lags —
are derived boundaries measurably more stable than importance verdicts, and do they line up with
Tier 1 state changes more often than chance; (b) run the judgment at two different lags — does
the verdict flip at all. If it never flips, the dynamic half is machinery for a phenomenon that
does not occur. A third, cheaper one sits beside them: **does the kind field help the ranker at
all, versus ranking on slots alone?**

**The pattern worth naming.** Three structures that felt like progress — episodes, retrieval,
scenes — each lost to "the fix is a better question over a better-filtered input", which looks
much smaller than a phase. That pull was flagged at the planning session's start and resisting
it kept being right.

---

## D-0071 — Canon is a fixed number of derived slots, not an append-only bag

**2026-09-18.** P5's shape (`docs/p5-plan.md` decisions 7 to 9). Supersedes D-0055's
append-only bag and the per-pass `room` arithmetic in `src/memory/canon.js`.

**The decision.** The durable artefacts are the per-message index records (D-0070). Canon is a
**pick** over them — a forced budget, "fill exactly N slots" — re-derived on a rebuild turn
(D-0067) and folded fresh every turn the way the state and the canon batches already are
(D-0045). The bag of independent one-liners, deduped on normalised text, goes.

**Why a forced budget rather than a score.** "Pick exactly N of these" is calibration by
construction. Absolute importance scoring makes a small model say yes to everything, which is
what P4's open-ended "what here became permanently true" did. This is the mechanism, not the
model: the lever is the question and its input (D-0064).

**Three things fall out, all of them simplifications.**

- **A wrong fact stops being permanent.** It is removed by fixing the record it came from.
  That is the lever D-0055 could not offer and the risk D-0063 was written about.
- **The size is a slot count, not a token cap.** Kinds 1 and 2 are necessarily rare, so the
  spine does not grow linearly with chat length — a 300-message chat wants 8 to 12 lines, not 30. One knob, explainable in one sentence (CLAUDE.md §4.15). Leftover tokens fall back to
  summaries rather than being held.
- **The eviction trigger is deleted.** `pendingCompaction`'s pressure test, evict-set
  simulation and `covers` once-per-cycle test all go — they are the cleverest code in P4 and
  they are the mechanism that caused its failure (D-0062). Work is due when a summary has no
  record, which is the pattern `pendingScenes` already uses.

**A small fixed allocation is not the budget reorder D-0065 forbade.** The forbidden move was
letting the guard sacrifice _summaries_ to protect canon under pressure, risking hundreds of
tokens of real memory to defend facts that may be bad. A floor of ~150 tokens risks 0.6% of the
prompt. Different magnitude, different decision. `budgeter.js`'s priority is still not
re-derived here.

**No tone or register field.** A factually-accurate canon line can read far lighter than the
truth, and the laundering risk is real. But `DESIGN.md` §5 excludes mood from Tier 1 on purpose
— tracking it gridlocks the roleplay model into a dictated lane (D-0043) — and a _permanent_
register field one tier up is the same hazard, worse. The position taken is that the laundering
is a missing `because`, not a missing adjective: a line reads light in isolation and does not
read light inside its causal chain. **Genre is the verifier, not a field** — one cheap call
asking what kind of story this is, reading only the canon, against the same question over real
text. It needs no per-fact ground truth and it is the signal that actually caught P4's failure.

**D-0039 stands.** The shipped summary prompt is a deliberate divergence from qvink's "a single
concise statement of fact", made because over-condensation at several hundred tokens a message
left individual summaries too terse to read an _arc_ across — a problem qvink's author
acknowledged without a fix. The index relieves that pressure rather than reversing it, so the
prompt does not change.

**Reopens if:** the genre verifier still reads light over a correctly-selected, chained canon —
in which case the register field earns its place after all.

---

## D-0070 — Every summary carries an index record, and the kind is a sort key

**2026-09-18.** P5's selection mechanism (`docs/p5-plan.md` decisions 5 and 6).
Answers D-0065's "where does selection run".

**The decision.** One compact record per summary, written per-message beside the scene so it
branches for free. It holds the four-way kind (D-0064) and the slots: who, what, what lastingly
changed, and **because**. Bounded by construction at ~20 tokens. It rides the summarisation
queue for new messages; a chat Cairn has not indexed gets a batched backfill at 10–15 with a
little overlap, which is the selection primitive that already worked in the qvink era.

**Why slots rather than shorter prose.** Prose-to-prose compression is unconstrained: asked for
something shorter under a token budget, a model drops _specifics_ and keeps _connective tissue_
— "they endured hardship and grew closer", true, shorter, worthless. Slots bound length by
construction, demand specifics, and the `because` slot makes causal chains representable, which
is the fix for canon's bag-shaped problem (D-0064).

**The kind is a sort key, not a gate.** A local four-way label is not stable under hindsight: a
purchase is filler until it turns out to be where they settled. If the label _filters_ what the
derive pass can see, D-0062's third gap returns at a smaller scale. So the pass reads the whole
index — 159 records at ~20 tokens is ~3,200, one call — and ranks it, with the kind as a strong
prior it may overrule.

**This is what answers P5's framing question.** The model does not need to ingest the whole
story; it needs to ingest the whole _index_, which is the story at a fifth of the tokens with
the structure made explicit. "A model that cannot ingest the whole story" was a constraint on
the input, not on the model.

**A summary has two consumers and has only ever had one prompt.** The roleplay model wants a
readable narrative bridge for recent history. A canon deriver wants comparable structure across
159 items. Prose carries structure only implicitly and short prose has nowhere to put it, which
is exactly why condensing broke arcs (D-0071). The index lets the two diverge without writing
two summaries.

**Costs `STORE_VERSION` 4**, a migration from 3, and a v3 fixture kept (CLAUDE.md §8.32).

**Reopens if:** a record cannot be written reliably at ~20 tokens, or ranking over 159 records
in one call degrades against ranking within thirds and then ranking the winners. Both are
checkable offline against the corpus at zero generations (D-0061).

---

## D-0069 — World Info is capped, add-only between rebuilds, reprioritised at them

**2026-09-18.** P5 (`docs/p5-plan.md` decision 3). Scopes D-0023's add-only holder rather
than superseding it.

**The decision.** Cap the lorebook with ST's own `world_info_budget_cap`, and reconcile the cap
with the add-only holder by _when_: the holder stays add-only between rebuilds, and at a
rebuild the held set is re-evaluated as **union of currently-activated and currently-held, then
trimmed to budget by `order`**.

**Why a union and not a recompute.** D-0023 made the block add-only so a keyword-scan miss
cannot evict an entry. A recompute from scratch at the rebuild would let a miss that happens to
land on a rebuild turn drop one — the same failure, rarer and therefore harder to catch. The
union keeps a held entry that did not activate that turn; only budget pressure removes one, and
it removes the lowest `order` first.

**Cairn sets rather than implements.** The cap, the ordering and the trim are all ST's
(`public/scripts/world-info.js:73,81` for the settings, `:4736-4741` for the budget, `:5061-5070`
for the stop, `:5587` for `order`, `:5002` for the index tiebreak, `:5669` for `ignoreBudget`).
`loreBudget` in `src/prompt/reserves.js` already reads both settings as live exports (D-0016),
so the reserve tracks a cap change with no code at all.

**The measurement that prompted it.** On the P4 run the lorebook was 4,982 tokens — 21.6% of a
23,040-token prompt, against a 25% default — so ST's budget has never bound. It is the second
largest reserve after the raw window and larger than the card.

**Reopens if:** trimming at a rebuild visibly drops an entry the story needed, which would mean
`order` is not a good enough proxy for importance on real cards and the trim needs Cairn's own
ranking rather than the author's.

---

## D-0068 — The prompt's tokens are reclaimable, and the raw window is where they are

**2026-09-18.** P5 (`docs/p5-plan.md` decisions 2 and 4). Supersedes D-0060's framing of the
run's chat as inherently `starved`.

**The measurement.** Thirty generations, `~/workspaces/cairn-corpus/p4-run-part1.jsonl`,
`max_prompt` 23,040: card 4,414 (19.2%), lorebook 4,982 (21.6%), **raw window 9,613 (41.7%)**,
state 439, margin 1,152 — leaving **2,440 (10.6%) for the whole memory block, of which canon got
72 (0.3%)**. The raw window costs 3.9× the entire memory block. The 35% share has never bound.

**Example dialogue is half the card.** Measured on the run's card: description ~2,520 tokens,
**example dialogue ~2,176**, first message ~1,528, everything else zero. `CARD_FIELDS`
(`src/prompt/reserves.js:52-54`) includes `mesExamples`, so examples are 49% of the card reserve
and 9.4% of the whole prompt.

**Why examples can go.** Raw messages carry tone, style, pacing and dialogue — how characters
actually speak. Example dialogue carries the same thing, worse: how a character _would_ speak in
a situation that never happened, frozen at turn zero. Thirty turns of a character growing into
confidence are contradicted by examples that still show them meek. Before real messages exist
they anchor a character profoundly; after, they are strictly dominated. The crossover is not a
tuning problem.

**The decision on examples.** Cairn sets `power_user.strip_examples`
(`public/scripts/power-user.js:122`, default false; applied at `public/script.js:4738-4740`) once
the chat is past the point where summaries stand in for messages. The trigger is **derived,
never stored**: _does any message behind the raw window carry a summary_. Monotonic within a
branch, rolls back on a branch or swipe, survives a reload, needs no bookkeeping — the shape
D-0045 established.

An instantaneous test ("are we injecting summaries right now") is wrong: a summarisation failure
could empty the block for a turn and un-flip it, and flipping examples back and forth destroys
the prefix every time. Latched, it costs one cache miss, once per chat.

**The trap, stated because it would be invisible.** `cardReserve` must read the same latch. A
flip `reserves.js` does not know about reserves 2,176 tokens for text that is no longer in the
prompt, the cap does not move, and **the whole reclaim disappears into the margin with nothing
to see.** This is the most likely way for P5 to look like it did nothing.

**The decision on the window.** `RAW_WINDOW` and `STEP` to 8, so the window swings between 8 and
15 messages. The reserve is sized by the maximum (`RUN_LENGTH = RAW_WINDOW + STEP − 1`), so both
terms must fall for it to move. Measured heaviest runs on the run's chat: 19 messages 11,008
tokens, 15 messages 8,881 (0.807×), 11 messages 6,663 (0.605×). The opening message, at 1,551
tokens, does **not** pin `heaviestRun` — heaviest-19 is identical with and without it, so
excluding the greeting reclaims nothing. Checked and dropped.

**The evidence for eight is play, not measurement**, and this repo has already decided how to
weigh that: D-0039 kept a summary prompt measured in play over one written to `DESIGN.md` §12's
rules. Hundreds of characters played at a fixed six-to-ten message lag, with summaries behind,
read and play correctly.

**What the three together buy** (`strip_examples`, `world_info_budget_cap` 3,500, 8/8): the
block cap goes 2,440 → ~7,953 and `budget_limited_by` reads `share` for the first time.
**`canonCap` goes 72 → ~1,591, up 22×**, against a yardstick needing ~100. The recoupling guard
stops binding, so `CANON_FRACTION` becomes a real number — D-0060's stated reopen condition,
met by configuration. `sceneCap − floor` against `stepTokens` goes from 1.007× to ~3.4×, and
rebuilds get _less_ frequent per message, ~10 → ~27, because the cap rises faster than `STEP`
falls.

**8/8 rather than 6/6 deliberately.** It lands the cap ~110 tokens under the 35% share without
exceeding it. 6/6 would overshoot and drag D-0038's share into a re-derivation P5 is committed
to not doing.

**Reopens if:** prose visibly degrades at an eight-message floor. That reverts on its own —
`RAW_WINDOW` and `STEP` are two numbers — and it is the one part of P5 that the deferred
summary-quality read (D-0041) genuinely bears on.

---

## D-0067 — Discontinuous work batches to the rebuild turn

**2026-09-18.** A structural rule, discovered while planning P5 and logged separately because
it outlives the phase. `docs/p5-plan.md` decision 1.

**The rule.** A rebuild already breaks the prefix at the block's head and is already the
expensive turn. **Everything that changes the stable part of the prompt happens there and
nowhere else.**

It was already governing five things independently, each justified locally:

1. Block eviction — the see-saw's whole design (D-0026).
2. Canon admission frozen to the cap in force at the last rebuild (D-0059).
3. Canon re-derivation (D-0071).
4. World Info reprioritisation and trimming (D-0069).
5. The examples latch, which fires on the first step — itself a head-change (D-0068).

Named once, those stop being five arguments and become one, and the rule answers "when does
this happen" for anything added later without re-deriving the reasoning each time.

**Why it is safe to concentrate cost.** The marginal cost of a second change on a turn that is
already rebuilding is that change's own tokens, not a fresh cache miss. The memory block sits
at `offset_percent` 44 on the run's prompt — the card, persona and lorebook above it are
untouched by anything Cairn does — so a canon re-derivation moves a boundary that is already
moving.

**The failure it prevents.** Any of these fired on an arbitrary turn is a second prefix break
per cycle, and the block would look entirely correct the whole time. That is the same shape as
the WTrackerLite regression Cairn was built after (`DESIGN.md` §2), and it is invisible without
the stability meter (§10).

**Reopens if:** a piece of work genuinely cannot wait for a rebuild — in which case it needs its
own argument for why a second break per cycle is worth it, measured and not assumed.

---

## D-0066 — SillyTavern ships the levers switched off, and Cairn's contribution is the timing

**2026-09-18.** Sharpens `DESIGN.md` §2 and upgrades CLAUDE.md §2.5. Prompted by three
independent findings in one planning session.

**The finding.** Every token-reclaim idea P5 needed turned out to be a SillyTavern feature that
already exists and ships disabled:

| want                    | ST already has                                                  | default                      |
| ----------------------- | --------------------------------------------------------------- | ---------------------------- |
| stable lore placement   | `world_info_position.outlet` (`public/script.js:4676`)          | unused by card authors       |
| drop example dialogue   | `power_user.strip_examples` (`power-user.js:122`)               | `false`                      |
| cap the lorebook        | `world_info_budget_cap` (`world-info.js:81`)                    | `0`, i.e. off                |
| trim lore by importance | `order` + sorted stop at budget (`world-info.js:5587`, `:5061`) | works, but needs `order` set |

**What this says about the project.** `DESIGN.md` §2 is framed as "why build rather than
extend", which implies Cairn adds capability. On this evidence it mostly does not. ST provides
the tools to recapture tokens and keep the prompt stable; they are off, or static, or require
per-card configuration that authors never do. **Cairn's contribution is the _when_: pulling
levers ST already has, at the moments that matter, in a chat where nobody configured anything.**

That is also the honest account of what it does elsewhere — deciding how many messages to keep,
when a summary stands in for a message, and what happens to a summary when the room runs out.

**The rule this changes.** CLAUDE.md §2.5 said: check whether ST already has the mechanism. It
now says: check whether ST has the **lever** — and if it does, the work is the timing, not the
mechanism. `world_info_position.outlet` was the cautionary tale; it is now one of four.

**Reopens if:** a lever turns out to be unsafe to drive from an extension — a setting ST expects
only a human to change, where writing it from code fights the UI or the settings save. Each one
is checked against the pinned checkout before it is driven (CLAUDE.md §2.6, §2.7).

---

## D-0065 — Canon is the highest-value content in the prompt, and P5 is how to earn it

**2026-09-18.** Redefines P5. Supersedes `DESIGN.md` §13's "P5 — Episodes + entity
retrieval" as the phase's stated goal.

**P5 is:** _how to derive strong, reliable canon with a model that cannot ingest the whole
story._ Episodes and entity retrieval are candidate mechanisms, not the goal, and both are
answers to capacity — which D-0064 shows is not the binding constraint.

**The value asymmetry, measured.** One canon line covering a fourteen-summary sequence is
~20 tokens against ~1,500 of summary — about **75:1**. A scene summary is ~106 tokens for
one message, about **3.7:1**. Canon carries roughly **20× the story per token**. Against the
whole prompt it is starker: on the P6 reserves the raw window takes 37% to carry 19 messages
while on the P4 run canon got **0.3% to carry the entire story**.

**72 was never the 20% share.** `canonCap = min(0.20 × cap, cap − 2 × stepTokens)`. On the
P4 run that is `min(460, 72)`. The share would have given 460 — ample. **The guard gave 72.**
So raising `CANON_FRACTION` changes nothing; the guard is the lever, and the guard is a
see-saw stability device that was never a judgement about canon's worth.

**The priority order in `budgeter.js` is written backwards.** Its own comment reads: _"the
summaries are the memory, and canon is what is left of the ones already dropped."_ That is
why the guard sacrifices canon first, and it was reasoned before anyone had seen what canon
could carry. On this evidence it inverts.

**And the two moves reinforce.** Today summaries carry both the recent scene _and_ all
long-term memory, which is why the block strains to hold as many as possible. If the spine
is in canon, summaries only need to cover the current arc — a smaller job, so a smaller
`sceneCap` is not a loss. The guard may be protecting a quantity that no longer needs
protecting, which makes it a candidate for deletion rather than tuning.

**The sequencing constraint, which is the operative part of this entry.** All of the above is
contingent on canon being good, and today it is not (D-0062). **Reordering the sacrifice
before selection is fixed would protect bad canon and evict real summaries**, and it would do
it invisibly, because the block would look correct throughout — the failure mode D-0038's
simulation was built to catch. So:

1. Fix selection (D-0062, D-0064). Demonstrate canon that reads as the story's spine.
2. _Then_ re-derive the budget priority with canon's measured value as the input.

Doing it in that order also gives the re-derivation real evidence, instead of another number
reasoned in advance — which is exactly how `CANON_FRACTION` 0.20 was set, and the plan
flagged it as provisional pending the run.

**Corrected arithmetic.** An earlier estimate in this session put the right canon for the run's
chat at ~63 tokens, inside the 72 available. Doing the extraction properly gives **~100 tokens
for five lines**. Selection fixes the genre problem completely but **does not on its own fit
the starved room** — it is short by about 1.4×. D-0060's starvation question survives.

**An alignment worth recording.** This is close to how people remember stories: a few
load-bearing events, the texture around them discarded, the causal chain preserved. That the
same decomposition works for a language model is suggestive, and a good harness here would
likely generalise past this project. Noted, not pursued — and it cuts both ways: **at
sufficient length any model degrades at this, however capable**, which is the argument for a
harness rather than a bigger model.

**Reopens if:** selection is fixed and canon's measured value per token turns out lower than
75:1 on a chat that is not this one — in which case the asymmetry is a property of this
story's shape rather than of canon.

---

## D-0064 — What a story is made of, and why recency cannot select it

**2026-09-18.** P5's framing. Sharpens D-0062 from an observation into a mechanism.
Prior art from the qvink era, recorded here because we paid for it once (CLAUDE.md §6.27).

**The taxonomy.** Roleplay prose is four kinds of thing, and they are not equally worth
keeping:

1. **Introductions and departures.** Someone entered the story, or permanently left it.
   Establishes who exists.
2. **Major occurrences.** An escape, a rescue, something large accomplished or lost.
   **Necessarily rare** — a story cannot be all of these or every line would matter, and
   we know that is not true of any real chat.
3. **Description.** Surroundings, journey, what was seen. Carries the tone, the ambience
   and the writing style. **Rarely carries a durable fact.**
4. **Filler.** Small conversations, trivial errands, the glue between arcs. Occasionally
   worth remembering; mostly it is connective tissue.

**Kinds 1 and 2 keep the story on the rails. Kinds 3 and 4 are most of the volume.**

**Why this makes D-0062 structural rather than unlucky.** Description and filler flow
continuously, around and between the major arcs, and they dominate by volume. So _any_
window selected by recency is almost entirely kinds 3 and 4. A mechanism keyed to
eviction pressure cannot select kinds 1 and 2 except by accident. This is not a tuning
problem and no run length fixes it.

**The evidence, stated without chat content.** Read back, P4's promoted set implies a
markedly lighter genre than the chat actually has. It is not that details were lost — the
_nature of the story_ was lost, and a memory block that misrepresents the genre steers the
next generation wrong. That is the objective Cairn exists for: only the next message counts.

**What was tried before, and what actually worked.** In the qvink era: pass batches of
10–15 summaries with a little overlap at each end, indexed, and ask the model which indexes
are critical; then ask whether the story still reads as cohesive with everything around them
dropped. **The selection half worked** — batched and indexed, the model identified the
critical points reliably. **The compression half never did.** So the open problem is not
finding what matters.

**The arithmetic that reframes the compression problem.** On the P4 run's chat: 159 summaries
at ~106 tokens is ~17,000. Kinds 1 and 2 are perhaps 8–15 of them, ~1,000–1,600 tokens.
Written as one-liners that is **~60–120 tokens, against canon's measured room of 72**
(D-0060). So the ratio that matters is **about 7:1 over an already-selected set**, not 159:1
over everything. **Capacity is not the binding constraint.** It only looked like one because
the selection was wrong.

**A consequence for canon's shape.** P4 stores canon as a bag: independent one-liners,
append-only, deduped on normalised text (D-0055). A bag holds a purchase perfectly and
cannot hold a causal chain — _this was done because of that_. The facts P4 got right are
exactly the ones that survive without context; the ones that matter are chains, and stored
as isolated lines they read as trivia. **Whether canon stays a bag is a P5 decision, not a
settled one.**

**This does not need a frontier model.** Classifying a summary into four kinds, given
examples, is a far cheaper question than the open-ended "what here became permanently true"
that P4 asks. The lever is the question and its input, not the model.

**Reopens if:** a classification pass over a real chat cannot separate kinds 1 and 2 from
3 and 4 reliably enough to act on — in which case the taxonomy is ours and not the model's,
and the selection has to come from somewhere else.

---

## D-0063 — Cairn adopts qvink's summaries rather than reading them in place

**2026-09-18.** Proposed for P5, on the P4 run's evidence. Supersedes the two-source
arrangement in `src/memory/scenes.js` (D-0037's "read and never rewritten").

**The decision.** When a chat opens and Cairn does not own a summary that qvink wrote,
convert it: `extra.qvink_memory.memory` becomes an `extra.cairn.scene`, hashed against the
message as it stands, and Cairn owns the whole tier from then on. qvink's copy is left
untouched.

**Why it is not just tidiness.** Cairn already reads both sources into one shape, and the
assembler "does not care which wrote it" (`src/memory/scenes.js`), so adoption changes
nothing about what reaches the prompt. The real reason is narrower and stronger:

- **A qvink scene is checked against nothing.** A Cairn scene is valid only while
  `hashString(message.mes)` matches what it was written from (D-0037). Edit a message qvink
  summarised and its summary silently keeps describing text that no longer exists.
- **P5 will mint permanent facts from these summaries.** A canon fact is never hashed and no
  edit unmakes it (D-0055), and P4 ships no lever to remove a wrong one. Promoting permanent,
  unremovable facts out of unverified summaries compounds exactly the risk §5's quality read
  exists for.
- On the P4 run's chat the split is clean and the stakes are concrete: **qvink owns messages
  1–85, Cairn owns 86–162, with no overlap** — and the earlier span is where the chat's
  defining events are (D-0062).

**The cost, stated plainly.** Adoption hashes each summary against the text _as it is now_,
which **blesses whatever drift already happened**. A summary that went stale before adoption
becomes permanently valid. This is a deliberate choice — the alternative is to adopt nothing
and keep an unverifiable tier — and it is why adoption happens once, on a chat Cairn has not
adopted before, rather than continuously.

**What is given up.** qvink's `exclude` and `remember` flags currently gate eligibility
(`scenes.js`). Adoption freezes those decisions at their current values rather than carrying
the flags forward; Cairn has one notion of eligibility and does not want two.

**What is kept.** The gate (D-0020, D-0027): nothing is adopted while qvink is still writing.
Adoption is a store write, so it bumps nothing — a v3 store already holds `scene` — but it is
the first write Cairn makes to messages it did not summarise, and it must be reversible by
leaving qvink's own copy in place.

**Reopens if:** the blessing of drift turns out to matter in practice — a chat where adopted
summaries are visibly wrong against their messages — in which case adoption needs a staleness
check it cannot currently make.

---

## D-0062 — Compaction promotes from the wrong end of the chat

**2026-09-18.** P4's §5 quality read, done after D-0060 closed the mechanics.
Supersedes nothing; it names a limit the plan did not anticipate.

**The read.** Seven facts, two batches, on the P4 run's branch. **None is wrong**, which
was the risk the gate existed for — a promoted fact is permanent and P4 ships no lever to
remove one. But only three are what canon is for: a transaction naming a third party, a
kinship, and one piece of backstory. Of the other four:

- **One is an intention, not a fact** — a plan to do something, which the prompt explicitly
  excludes as plot the roleplay model should steer (D-0043's reasoning). It was false within
  a few messages and is permanent anyway.
- **One is a near-duplicate of another**, the same fact in different words. Dedup is on
  normalised _text_, so it catches restatements and not rephrasings.
- **One duplicates a Tier 1 field** the world state already carries, which the prompt also
  tells the model to leave.
- **One is low-value** — a possession that stops being true as it is used.

**The finding that matters more than the ratio.** Asked for the chat's real canon, the user
named about eight events that define it. **The promoted set captures one, partially.** Every
one of those events is in the chat's first third. What canon holds instead is domestic detail
from the last thirteen summaries before the run started.

**Why, mechanically.** Three compounding gaps:

1. **A rebuild with no pressure step promotes nothing.** A pass fires one see-saw step _before_
   the rebuild that drops its summaries (D-0057). The first turn of a session is a rebuild with
   no such step, so it evicts with no pass at all. On this run generation 1 dropped **108
   summaries** unpromoted — the chat's whole first two-thirds, and where its defining events
   live. Every reload does this (D-0033: the first turn of a session rebuilds to the floor).
2. **Passes overlap at the oldest end.** Both batches begin at the same summary. The
   once-per-cycle test only checks that the evict-set's _newest_ index advanced past the newest
   `covers[1]`; nothing requires the oldest to move. On a starved chat rebuilding to the same
   floor every step, each pass re-reads nearly all of the previous pass's input — which is how
   the near-duplicate arose, from the same input worded differently.
3. **A local window cannot rank global importance.** A pass sees the summaries about to be
   dropped and is asked what in them became permanently true. Within a window of quiet domestic
   scenes, buying a cart _is_ the most permanent thing that happened. Nothing in the input tells
   the model that this window is the least consequential stretch of the chat. **Promotion keyed
   to eviction pressure systematically selects the most recent material, and on a long chat the
   most recent material is the least consequential.**

**What this costs P4's thesis.** §1 says P4 fixes symptom B — memory that grows without bound
and still develops holes. It fills the holes it can see. It cannot see the ones that opened
before it was watching, and it has no way to prefer an important dropped summary over a recent
one.

**What P5 inherits, restated.** Not "what to do when canon is full", and not only "what a
starved chat should sacrifice" (D-0060). The live question is **how anything reaches canon from
outside the eviction window** — a backfill pass over already-dropped summaries, importance that
is ranked rather than assumed from recency, or an off-prompt tier that makes the question moot.

**Reopens if:** a backfill changes the picture. Re-run this read against a chat whose oldest
summaries were offered to a pass, and compare what is promoted against the same
eight-event yardstick.

**No chat content in this entry, or in the repo** (CLAUDE.md §3.13). The facts and the
yardstick were read in session from the local chat file and stay there.

---

## D-0061 — A run is sized by making the cycle cheap, not by playing longer

**2026-09-18.** A method decision, prompted by P4's close. CLAUDE.md §7.29, §9.35.

**The decision.** Before proposing a measurement run, in this order:

1. **Split the plan's §5 checklist.** Invariants over pure modules (`compactor.js`,
   `budgeter.js`, `assembler.js` — no ST, no DOM, no network) are tests, not turns,
   and they are what inflates a turn count. Only prefix stability against a real
   cache and the quality of real model output need play at all.
2. **Price a cycle, then shrink it.** Rebuild spacing is
   `(sceneCap − floor) / stepTokens` and every term is ours: ST's context size,
   `STEP` and `RAW_WINDOW` (`src/pipeline/scheduler.js`, and `createSeeSaw` already
   takes both as options). Hold the ratio `stepTokens / cap` — about 0.48 on Esin —
   and a two-cycle run fits in 8 to 10 generations instead of 70.
3. **Name what cannot be scaled down.** Prefix-stability percentages are not
   comparable across prompt sizes, so the headline number needs a production-scale
   run — but that needs about three rebuilds, not thirty-five turns. Quality is
   counted in facts or summaries read, never in turns.
4. **Then** give the turn count from the branch's current position (D-0049's lesson).

**The trap in step 2, stated because it is not obvious.** Lowering ST's context alone
does _not_ preserve the ratio. The card, lorebook and raw window do not shrink with
the slider, so the chat falls into `starved`, `stepTokens` stays where it was, and the
see-saw recouples — measuring a degenerate regime that is not Cairn. `STEP` and
`RAW_WINDOW` have to come down with it, and `compactor.js`'s "at least 3 summaries in
the evict-set" floor binds at small `STEP`.

**What it cost to learn.** P4's §5 asked for 30–40 turns; a 70-generation follow-up was
proposed before this entry and dropped. At the two runs' measured rates — P6 at 4.6
minutes a generation hand-played, P4 at 1.8 under autoplay — that is 2 to 5.5 hours.
Generations 21 to 30 of P4's run were byte-identical in every memory field, and the
fill-rate question the longer run existed to answer was unreachable by construction
(D-0060). **A plan whose answer is three and a half hours of play is a signal to
redesign the test, not to schedule the evening.**

**Simulation is precedent, not a new idea.** D-0038's cadence argument was settled by a
170-turn simulation over plain data, with no ST and no model, and it caught a recoupling
case a live run would have shown as "the block looks entirely correct".

**Reopens if:** a scaled-down run and a production-scale one disagree about something
other than stability percentages — which would mean the ratio does not capture the
regime after all, and the shape has a term we have not named.

---

## D-0060 — P4 is closed, and the run found the chat starved

**2026-09-18.** P4's gate (`docs/p4-plan.md` §5). Closes D-0055 to D-0058.

**The decision.** P4 closes on mechanics, as P2 and P3 did. Evidence is
`~/workspaces/cairn-corpus/p4-run-part1.jsonl` — 30 generations on the Esin P3 branch,
54.6 minutes under autoplay, at 0.10.0 with `make check` green (900 tests, 159 ST
citations).

**What passed.** One compaction pass per cycle. The evict-set simulation matched the set
the next rebuild really dropped. No failures, no refusals, no fields dropped over their
cap. Store v3 migrated with no orphans. Held-turn stability 94.8% mean against D-0049's
95.9% — the difference inside the run's own spread.

**What failed, and was fixed inside the run.** Canon moved on four generations and only
one of them was a rebuild. That is D-0059: a falling cap re-trimming the block's head
mid-cycle. Admission is now frozen to the cap in force at the last rebuild.

**What the run found that the plan did not model.** On a 24k context, Esin is **starved**:

- `budget_limited_by` read `starved` on 11 of 30 generations and on every one of the last
  ten. The cap, 2,304, is exactly `MIN_CAP_FRACTION` × 23,040. The card and lorebook cost
  about 9,400 tokens before a single message.
- `sceneCap − floor` was 1,122 against a `stepTokens` of 1,116. **`recoupled` reports false
  by six tokens** — half a percent of the cap — and `canonCap`'s guard went negative at
  generations 19 and 20, which is the same statement arrived at from the other side.
  Rebuilds came every step, not every 1.4 as predicted.
- Canon's room fell 613 → 72 → 0, **guard**-bound from the seventh generation on. The 20%
  share never applied once. The plan's table gave 720 tokens and room for 45 facts; the run
  gave 5. `canon_full` was true from generation 12 holding 7 facts — because the room
  shrank, not because the facts piled up.
- 159 summaries existed and 19 were in the block. Canon carries 5 one-liners forward against
  about 140 dropped summaries. That ratio is the honest size of what P4 fixes.

**Why more play would not have helped.** `canonCap`'s guard is `cap − 2 × stepTokens`, and
`stepTokens` grows as summaries lengthen — so canon's room _shrinks_ as a chat runs. The
fill-rate measurement P4 deferred to a longer run is unreachable by construction. Generations
21 to 30 were byte-identical in every memory field. See D-0061 for what to do instead.

**What P5 inherits.** Not "what to do when canon is full" — merging canon lines does nothing
when the room is 72 tokens. The live question is **what a starved chat should sacrifice**:
summaries, canon, or the raw window. `CANON_FRACTION` 0.20 is untested, because the share
never bound.

**Still open from §5.** The narrow quality read. Seven promoted facts sit on the branch
unread: are they durable facts, or plot and mood? It needs a reading, not more turns, and it
is separate from the deferred summary-quality test (D-0041, D-0049).

**One number that is not ours.** Generation 6 fell to 20.5%, with `divergence_in` null and
the break at char 17,248 — above the block entirely. World Info went from 29 entries to 30.
That is symptom A's territory (D-0022), not Cairn's.

**Reopens if:** a chat that is _not_ starved shows canon bound by its 20% share rather than
the guard, which would make `CANON_FRACTION` a real number to tune rather than a ceiling
that never applied.

---

## D-0059 — Canon's cap is frozen at each rebuild, not applied live

**2026-09-18.** P4's first run. Supersedes the unconditional trim added in P4's build.

**The decision.** `canonCap` is still computed every turn and still reported, but the
admitted set is fitted to the cap that was in force at the **last rebuild**
(`prompt/assembler.js`, `admittedCap`). Between rebuilds nothing about canon moves.
The live cap is applied on rebuild turns only, where the block's head changes anyway.

**What broke.** P4's build trimmed canon to the live cap on every turn, so a falling
cap could re-trim the block's head mid-cycle. `canonCap`'s guard is
`cap - 2 * stepTokens` and `stepTokens` moves every turn as summaries lengthen, so
the cap moves every turn. The run at
`~/workspaces/cairn-corpus/p4-run-part1.jsonl` broke decision 3 on three of the four
turns where the admitted set changed — 7→4 and 4→0 on `held` turns, 0→5 on a step
with no eviction — at 44.1%, 35.8% and 43.0% prefix stability against a 94.2% median.
Canon sits at the block's head, so each move invalidated everything below it.

**What it costs.** Canon may sit above its live share between rebuilds, bounded by
the tokens it held at its rebuild. The block's own cap is still absolute. Decision
5's guard is re-checked at every rebuild rather than every turn, which is the trade
taken deliberately: a prefix that cannot move between rebuilds is the thesis
(D-0019), and the overshoot is ~3.5% of the cap on the observed run.

**Why it was not caught.** The invariant _had_ a test — "admits a new batch only on a
turn that was rebuilding anyway" — but its fixture used uniform summaries and a fixed
cap, so `stepTokens` never moved and the cap never fell. A test whose fixture cannot
reach the failing condition passes for the wrong reason (CLAUDE.md §3.10, §9.35). The
new case lengthens summaries as the chat runs and fails against the old code.

**Also from this run.** `memory_step_tokens` and `memory_canon_cap_applied` are now
logged: `stepTokens` drives the cap and was invisible, recoverable only by inverting
the guard, and only when `limitedBy` happened to be `guard`.

**Reopens if:** the overshoot is ever observed large enough to recouple the see-saw on
its own — which the run's own numbers would show as `recoupled` true with
`canon_cap_applied` above `canon_cap`.

---

## D-0058 — The summarizer's three job kinds move into their own files

**2026-09-18.** P4's build. CLAUDE.md §1.2.

**The decision.** `pipeline/summarizer.js` keeps the queue, the transport and the
failure policy; `pipeline/state-job.js` and `pipeline/canon-job.js` each own the
shape of one job of their kind. The summary job stays inline because it _is_ the
queue's unit of work — the queue walks summaries, and the other two are one job at
a time either side of that walk.

**Why now.** The file was 473 lines before P4 and the compaction job added about 90
more. §1.2's ceiling is a signal to split, not a rule to route around, and the
responsibility line was already written in the file's own header: "the queue, the
transport, and what a failure does" against what each kind of work _is_. Splitting
along a line the file already claimed cost no new concept.

**What did not move.** `send`, the tallies' shape, the toast-once-per-streak policy,
the order of the three kinds, and every behaviour the 667 lines of summarizer tests
cover. The split is a move, not a rewrite.

**Reopens if:** a fourth kind arrives and the queue itself, rather than the jobs,
becomes the thing that is too long.

---

## D-0057 — A compaction pass is due under budget pressure, once per cycle, and fails to nothing

**2026-09-18.** P4's plan decisions 6 to 9. Not yet measured — the run is the gate.

**The decision.** Nothing is stored about what has run. Both halves are derived:

- **Pressure** is `sceneTokens + stepTokens > sceneCap` — one step _before_ the
  overflow, so the pass has a whole see-saw step of wall-clock and lands its batch
  on the turn the rebuild is already changing the block's head (D-0056).
- **Its input** is the budgeter's own drop-to-floor loop, run one step early against
  `floor − stepTokens`, so the set a pass reads is the set the rebuild really drops
  rather than a similar one. At least 3 summaries, or the call is not worth making.
- **Once per cycle, without a flag:** a pass is due only when the evict-set's newest
  summary is past the newest any batch in the chat has already read. Pressure holds
  for ten turns and yields one pass.
- **No room, no call.** At the cap the pass does not run, the log says `canon-full`,
  and the block keeps what it has. Making room — merging canon lines, or moving the
  oldest to episodes — is P5's, with this run's fill rate as its evidence.

**The budget lives in one place.** The assembler works the pass out during `plan()`,
because every number it needs is that turn's budget, and the summarizer reads it
through a getter. It carries the chat's own words, so it goes to the job and never
to the log — the same split `latest` already keeps.

**Lowest priority of the three kinds.** The state first because the next prompt
carries it (D-0044), then summaries because a missing one holds the step (D-0037),
then the pass, which has a step of slack. **No pass while the handover gate is
shut**: while qvink is injecting, Cairn is measuring and nothing more (D-0020,
D-0027).

**A failed pass changes nothing.** No batch, eviction exactly as today, one toast per
streak, and the summaries are dropped unpromoted. A well-formed reply promoting
_nothing_ is a success, and writes an empty batch: that records the range as read, so
the same question is not asked again every turn for the rest of the cycle.

**Reopens if:** the run shows passes on turns with no pressure, more than one per
cycle, or an evict-set that does not match what the next rebuild drops.

---

## D-0056 — Canon enters the block only on a rebuild, and its cap reserves two see-saw steps

**2026-09-18.** P4's plan decisions 3, 4 and 5. Not yet measured — the run is the gate.

**The decision.** Canon renders at the block's **head**, above the summaries, under
its own `[Established facts]:` heading in qvink's template shape. A chat with no
canon renders exactly today's bytes, section and all.

**Admission is D-0019 applied a second time.** A fact at the head means appending one
changes bytes above every summary — the expensive break. But a pass fires one step
_before_ the rebuild that drops its summaries, and a rebuild changes the head anyway.
So the assembler holds a new batch back until the turn eviction fires, and the two
head-changes cost one break instead of two. The admitted mark advances only on a
rebuild turn and only forward, like `budget.oldest`; the first turn of a session is a
rebuild, so a reload admits everything. Between rebuilds the canon text is
byte-identical.

**The cap is derived, not a setting.**

```
canonCap = min(0.20 × cap,  cap − 2 × stepTokens)
sceneCap = cap − canonTokens
floor    = sceneCap / 2
```

`CANON_FRACTION` is 0.20 — on P6's derived cap for Esin that is ~692 tokens, about 45
one-liners against a block holding 34 summaries. Conservative on purpose: the run's
numbers are the evidence for moving it, not an argument made in advance.

**The second term is a guard, and it is the load-bearing half.** Canon takes its room
from the scene budget, so it is the one thing in P4 that could collapse growth and
eviction back into one cadence (`recoupled`, D-0026). Reserving two steps of scene
budget makes that arithmetically impossible: canon is squeezed to nothing first. A
starved chat (D-0052) gets no canon at all, which is the right order of sacrifice —
the summaries are the memory, and canon is only what is left of the ones already gone.

**A falling cap trims from the newest end.** P6's cap moves when a heavier run of
messages is written, so admitted canon can exceed its share after the fact. The block
then keeps the longest run of oldest facts that fits, and only on a rebuild turn:
dropping from the newest end leaves the bytes above untouched, and the oldest facts
are the ones whose summaries are longest gone.

**Reopens if:** the run shows `canon_admitted` moving on a turn where `evicted` is 0
and the step reason is not `first-turn`, or a rebuild turn breaking the prefix
anywhere but the block's head.

---

## D-0055 — Canon is stored per message and never hashed; `chatMetadata` is not used

**2026-09-18.** P4's plan decisions 1 and 2. **Supersedes `DESIGN.md` §9**, which put
canon in `chatMetadata` behind explicit checkpoints keyed to message index — and
called that "the single most likely source of quiet wrongness in the whole system".
It is not built.

**The decision.** A canon batch lives on the newest summary its pass read, in
`message.extra.cairn.canon`, the shape D-0045 proved for the world state:

```
{ facts: [{ text, entities }], covers: [i, j], prompt: "<hash>", at: "<ISO>" }
```

The canon set is a **scan and a fold**, oldest first, read fresh every turn. Nothing
records which batch is current, so branches, swipes and deletions roll back by taking
the messages with them — no checkpoint, no rollback code, no event wiring, and
`index.js` gains nothing (CLAUDE.md §1.1). The one thing §9's shape bought — surviving
a swipe on the batch's own message — cannot arise: the batch lands behind the raw
window by construction, where swipes never reach. A rollback past that message
correctly unmakes facts about events that had not happened.

**A fact is not hashed against anything.** A summary and a state are caches of text
and go stale when it is edited. A fact is a statement that something _happened_, and
editing the message afterwards does not unmake it. So a batch counts while it is
present and well-formed, and no edit invalidates it.

**The cost, stated plainly.** A wrong fact is permanent for that branch, and P4 ships
no lever to remove one — the same lever the world state has, which is none. That is
why the prompt errs towards keeping fewer, why the parser drops a fact over its cap
rather than shortening it, and why every promotion is shown in the chat under the
message it was written on. It is also why §5's quality read reads the promoted facts
rather than only counting them.

**`entities` is stored and never read.** `store/entity-index.js` is a named §11
boundary, the model gives the tags free in the same reply, and adding the field in P5
would cost a store version, a migration and a back-history of untagged facts. The
cost accepted: a field no code reads, which the run cannot tell us is any good.

**Store v3**, with a migration from v2 (`canon` absent, so a v2 store is already a v3
one), a v2 fixture kept as the old shape and a v3 fixture added (CLAUDE.md §8.32). The
canon batch's shape is invented in that fixture — no run has written one — so the
first P4 log is what confirms it.

**Reopens if:** a case turns up where a batch must survive its own message, or the run
shows facts surviving a branch that unmade them.

---

## D-0054 — P6 is measured and closed: the cap holds still

**2026-09-18.** Closes P6 (`DESIGN.md` §13). The plan's decision is D-0052 and the
plan page is deleted. The run is two files, split by the mid-run reload:
`~/workspaces/cairn-corpus/p6-run-part1.jsonl` (32 generations) and
`p6-run-part2.jsonl` (4).

**The run.** Esin branch #2, text completion, 36 generations from message 97 to
131, user messages written with ST's Impersonate at about 2,000 characters each.
The branch's reserves held all run: card 4,414, lore 4,982 (bound by the books,
not the budget), raw window 8,590, state 439, margin 1,152. Against an 8,063
share that gives a cap of 3,463, and `limitedBy` read `room` on every generation —
the case P6 exists for.

**The gate is met.** `memory_cap` moved seven times in 36 generations, and every
move was the plan's §8 row 2 — a heavier 19-message run written, nothing else:

|                             | cap           | `budget_window` | cost                                      |
| --------------------------- | ------------- | --------------- | ----------------------------------------- |
| the first seven generations | 3,693 → 3,463 | 8,360 → 8,590   | `memory_evicted: 0` each                  |
| then 28 generations         | **3,463**     | 8,590           | none                                      |
| one more                    | 3,418         | 8,635           | `memory_evicted: 0`, block byte-identical |

Those 28 held generations span three steps, one eviction and the reload. The last
change is the row at its cleanest: the cap fell while the block sat well under it,
so nothing rebuilt. No move happened on any turn §8 does not name. The 200-message
simulation in `test/assembler.test.js` guards the same property where a run
cannot reach.

**The reload costs nothing.** The cap read 3,463 on the generation before it and
3,463 on the generation after — the point of working every reserve out from the
chat (D-0033). The first turn back rebuilt to the floor and dropped 100 summaries,
the same shape as the run's opening rebuild, which dropped 67.

**Rebuilds came every two steps**, as D-0052 predicted. From the opening rebuild:
a step at 2,776 tokens under a 3,463 cap, then a step that planned ~3,760, went
over, and evicted 22 to land at 1,609 against a 1,731 floor. The step after that
reached 2,555 and did not evict — `recoupled` stayed false on every generation,
with about 1,730 of slack against a step worth about 990.

**No overflow.** `prompt_near_limit` never fired. The turn before each step read
81.2%, 82.7% and 79.4% of the max prompt; the run's peak was **82.7%**, against
the 95% line D-0049 hit under the fixed cap.

**The margin was never squeezed.** The §3 check — `prompt_tokens − memory_tokens
− state_tokens` against `budget_card + budget_lore + budget_window_now` — came to
−18, −17 and −13 at the three peaks, so the reserves were accurate to about a
tenth of a percent and conservative on all 36 generations. **This is not yet a
case for lowering the 5% margin.** No peak replayed the chat's heaviest run:
`budget_window_now` reached 8,307 of the 8,590 reserved, so a true worst case
lands nearer 86.5%, and the run never tested what the margin is for.

**Stability**, in D-0049's shape:

```
                                       n   stability    break
held, the state didn't move           17   96.3–97.9    just after cairn_state
held, the state moved forward         14   90.4–95.7    where the state used to be
step                                   2   54.7, 52.5   the old block's tail
step that also evicted                 1   46.9         the block's head
reload                                 2   —            rebuilt from the store
```

Held generations averaged 95.5% against D-0049's 95.9% — P6 does not touch the
turns between events, which is what it promised.

**Every expensive generation was an impersonate.** Classifying all 36 by whether
the log entry coincides with an assistant `gen_started` in the chat file: the
three steps, the eviction and both reloads were **impersonate** generations, and
no story generation in the run paid one. Story generations ran 90.4–97.9%, mean
95.3% (n=18). This is structural rather than luck: `STEP` is 10 and a turn adds
two messages, so once a step lands on an odd chat length every later step does
too, and with Impersonate writing the user's side that slot is always the
impersonate. It holds only while the user impersonates every turn — type a
message by hand and the step falls on the story generation instead. It is also
the answer to "does P6 feel slower": for an Impersonate user, no, because the
re-read happens on the generation before the one they are waiting on.

**Found in the run.**

- **Step turns cost more under P6 than under P3.** 54.7% and 52.5%, against
  D-0049's 58.6% and 65.1%. Held turns are unchanged, so the cost is isolated to
  steps, and the likely mechanism is P6's own: a smaller cap means a smaller
  block, the break at the old block's tail therefore lands earlier in the prompt,
  and less of the prompt is cached. **Stated as the hypothesis it is** — the two
  runs had different prompt sizes and the character offsets have not been
  reconciled. It is the first cost P6 has shown that D-0052 did not anticipate,
  and P4's compaction is what would repay it. In play it went unfelt, for the
  reason above.
- **A reload destroys the inspector log.** `createDiskLog` holds its entries in a
  closure array and rewrites the whole file on each flush (`src/util/disk-log.js`),
  so the first write after a reload replaces the file with post-reload turns only.
  The log has to be copied aside before any reload or half the run is unreadable.
  This is why the evidence is two files.
- **The state's first run under D-0053** came through clean: 16 calls, 16 written,
  0 failures, 3 dropped fields, 45–82 tokens with a median of 71 against a 439
  bound. 32 summary calls, 32 written, 0 failures. One writer on every generation,
  world-info ordering stable with no ties throughout.

**Reopens if:** a chat shows the cap moving on a turn §8 of the plan did not name,
or `prompt_near_limit` fires — the latter now means a reserve missed something,
not that the cap was optimistic. Lowering the margin or a reserve wants a run
whose peak actually replays the chat's heaviest window.

---

## D-0053 — The model sends the whole world state back, and nothing is ever cleared

**2026-09-18.** Supersedes D-0044's "why a patch", and folds in D-0048, whose
first-build branch this removes.

**The objective this is judged against.** Cairn's only goal is _the next message in
the story, written as well as possible_. Producing a perfect delta, a perfect
summary or a perfect world state are not goals — each only looks like one when
taken in isolation. The roleplay model already has the card, the world info, the
summaries, the recent messages **and** the state, and writes from all of them
together. So the state's job is narrow: flag the few hard facts the card or the
summaries fix that the story has since contradicted. A _filled_ field is the
nudge. A **missing** field is the real loss, because the card's stale value then
wins uncontested. A character who lingers a turn too long costs nothing, because
the recent messages say where everyone is. This is the same asymmetry D-0023
settled for lorebook entries, and it applies here for the same reason.

**What went wrong.** Under D-0044 the model was asked for a JSON merge patch of
what changed. A field that was never set was never a change, so it was never asked
for again — the record could only be repaired by the story happening to mention the
fact. D-0048 patched the fully-empty case, but the moment one field landed, every
remaining hole became permanent. In the 18 September run on Esin branch #2, the
baseline state at message 84 had been written before D-0048 shipped and held a
location and two bare characters. The next four updates re-established weather and
outfit, then hair, over four turns, and one of them removed a character. Hair had
been missing for a day of play.

**The decision.**

1. **The reply is the whole record, every turn.** "Here is the record, here are the
   messages, return the record as it stands now." One prompt with no branches, so
   one prompt hash covers every state.
2. **Nothing is ever cleared.** Nothing in this schema can legitimately become
   unknown: `weather` already covers indoor conditions, and a character always has
   hair and is either wearing something or isn't. A `null`, a blank or a value over
   its cap is dropped and the stored value kept. The prompt no longer mentions
   `null` at all, which is what used to invite it.
3. **Fields merge, the cast replaces.** A field the reply leaves out keeps its
   stored bytes, so a reply that forgets hair loses nothing. The characters the
   reply lists are the characters present, so leaving someone out is how they
   leave — except that a reply emptying the cast is refused, since an empty
   `Present:` line nudges nothing.

**Why the cast replaces, and it is not about departures.** Departures do not matter
much on their own. `MAX_CHARACTERS` is 5, and under never-remove, five departed
characters hold every slot and the character who actually walks into the scene is
rejected as `too-many`. That is a hole in a field that matters. Replacement makes
the slots self-clearing.

**Why not a `charactersPresent` roster**, as WTrackerLite has (`src/config.ts:52-60`).
It is a schema change, a store bump and a migration (CLAUDE.md §8.32) to fix a
problem the objective above says is not one.

**Why the tokens don't argue for the patch.** From the same run, output tokens per
call were 1, 76, 104 and 63, against a rendered state of 47–65 tokens and a full
JSON record of about 80. The turn that changed four field groups cost _more_ as a
patch than sending everything would have. Against ~1,450 input tokens a request,
the difference either way is noise.

**Why D-0044's rewording argument no longer holds.** It kept the patch so that
untouched fields kept their bytes. But D-0042 put the state at depth 1, and its own
reasoning is that the depth matters more than the change rate: two messages go in
below it every turn, so its position no longer matches _even when the text didn't
change_. The prefix is re-read either way. The prompt still asks the model to copy
an unchanged value across exactly, which is the cheap half of the protection.

**What we keep.** The merge, the caps, falling back to the stored value when one is
over its cap, and computing `changed` by comparing before and after rather than
believing the model (CLAUDE.md §4.18).

**Costs we accept.**

- `state_change_kinds` gets noisier: rewording now registers as a real change, so
  the change rate stops being a clean signal that the scene moved.
- A no-change turn costs ~80 output tokens rather than 1.
- A character who leaves and returns comes back with empty fields, so one turn may
  show them present with no hair or outfit. The next reply refills it.

**What this does not fix.** A state built under the old prompt keeps its holes: the
merge repairs a field once the model writes it, but there is no way to clear a
state and force a fresh build. Naming it here rather than building it.

**Reopens if:** replies start arriving sparse often enough that the cast churns in
play, or a run shows fields still missing after the model has been asked for them
outright.

---

## D-0052 — The memory cap is the smaller of 35% and what the chat leaves

**2026-09-17.** P6's plan decision; the plan page is deleted and the run closed it
(D-0054). Supersedes the fixed share in D-0038, which stands as the ceiling and as
the fallback.

**The decision.** `cap = min(35% of the max prompt, the room)`, never below 10%.

```
room = max prompt − card − lore − raw window − world state − margin
```

Each reserve is worked out from the chat and the settings, and each is an _upper
bound_:

| Reserve     | Worked out from                                                          | Esin   |
| ----------- | ------------------------------------------------------------------------ | ------ |
| Card        | The card fields in the story string, plus the system prompt ST would use | 4,500  |
| Lore        | ST's World Info budget, or every enabled entry if they come to less      | ~5,000 |
| Raw window  | The heaviest 19 consecutive visible messages the chat has had            | 7,968  |
| World state | Its schema bound, 0 while the state is off or a WTracker is loaded       | 439    |
| Margin      | 5% of the max prompt                                                     | 1,152  |

On Esin that is a cap of about 4,000 against a share of 8,063, so the block holds
33–38 summaries and rebuilds about every two steps instead of four.

**Why nothing is measured.** D-0028 and D-0030–D-0032 measured the rest of the
prompt and fed it into the next plan; each piece had its own cold start, errors
fed forward, and a reload took until turn 4 to settle. D-0033 removed all of it.
Working each reserve out from the chat gives the same numbers with no cold start,
nothing stored and no schema change — and the cap stays a function of the chat,
so the same chat always gets the same block.

**19 is `RAW_WINDOW + STEP − 1`**, the widest the window gets before a step. Taking
the heaviest such run in the whole chat needs no guess about message length, and
over a growing chat it can only rise — so the cap moves on the turn a heavier run
is written and on no other turn. A deletion or a branch can lower it, which raises
the cap, and a rise costs nothing.

**The margin turns `prompt_near_limit` into a check.** 5% is the complement of
`NEAR_LIMIT_FRACTION`. Every other reserve is an upper bound, so a prompt at its
fullest should land under that line; the warning firing now means a reserve
missed something rather than that the cap was optimistic.

**What it cannot see:** other extensions' injections, the story string's own
wording, and the instruct wrappers (about 10 tokens a message). The margin covers
them, and `budget_window_now` in the log says what it actually had to cover.

**Degrading.** A failed world-info import or a card that will not read gives
`limitedBy: 'unknown'` and D-0038's fixed share, with one console warning. A
reserve of zero would be the dangerous guess, not the safe one.

**What this replaces.** `DESIGN.md` §13's P6 reserved lore by _watching_ it and
re-ran the budget when a check showed an overflow. Both depended on what had been
seen; neither is needed.

**The cost, stated plainly.** On a 24k context with a 9k card and lorebook the
block gets about 4,000 tokens. Today the same space is taken silently from the
card's example messages and the oldest raw messages (`script.js:4920`, `:4959`).
P4's compaction is what gives the dropped summaries somewhere to go.

**Reopens if:** the run shows the cap moving on turns §8 of the plan does not
name — then D-0038's fixed share stands and P6 is abandoned. Raising the ceiling
above 35% is a separate decision, for when P4 and P5 have something to fill it
with.

---

## D-0051 — P6 comes before P4: the fixed cap is bigger than the room

**2026-09-17.** Reorders `DESIGN.md` §13. P6's plan became D-0052 and closed as D-0054.

**The evidence.** The P3 branch's log, with real-length user messages at a 23,040
max prompt. On the turn before the second step the prompt was 21,964 with a
4,945-token block, so the rest came to 17,019: card and lore about 9,080, and a
19-message raw window about 7,860. That leaves about 6,000 for the block at its
fullest, against D-0038's cap of 8,063. The block is 6,017, and a step adds about
1,050, so the cycle after the next step overflows by about 1,000. Text completion
then drops unpinned examples and the oldest raw messages without telling Cairn
(`script.js:4920`, `:4960`). The cap was never reached by growth: only the first
turn after a reload evicted (33 summaries).

**Why P6 first.** P4 compacts under budget pressure, and on this chat the cap never
feels pressure before ST trims the prompt. Compaction would fire only on reloads,
and canon added to the block would make the overflow worse.

**Scope, from Matt.** Keep things as static as possible and assume as little as
possible: improve on the fixed 35%, don't build a dynamic estimate. The see-saw's
`RAW_WINDOW` and `STEP` stay as D-0034 measured them. P4 and P5 follow P6.

**Reopens if:** P6's run shows the cap can't hold still between events (§13's own
gate), which would leave D-0038 standing and send P4 ahead on the fixed share.

---

## D-0050 — Any message can be summarised on request, and the chat shows what the prompt reads

**2026-09-17.** Quality-of-life changes before P4.

**The decision.**

- **Summarise with Cairn** in a message's actions menu sends it again, whatever the
  queue would do with it. It replaces a summary (Cairn's or Qvink's) only on success,
  and it resets the failure count on a message the queue gave up on. It works on
  the last message and on messages older than Qvink's newest summary, which the queue
  skips (D-0037). It sends the same request, goes ahead of the queue, and waits
  on the same gates.
- **Qvink's summaries are shown** as `Qvink:` while Qvink isn't loaded or has
  `display_memories` off, so a summary is never drawn twice. The chat shows what
  `readScenes` gives the block, so a stale Cairn summary hides the Qvink one too.
- **Every message with a usable state** shows it in a collapsed **World state**
  section, rendered by `renderState`, so what you see matches the prompt text.
  Hidden while the switch is off or a WTracker is loaded. No setting.

**Why the queue's limits don't apply.** The queue skips the last message because
it may still change, and messages before Qvink's newest summary so it never adds
scenes into the middle of the block. Both rules keep automatic work from being
wasted or moving the cache without being asked. A click is asked. A summary of
the last message goes stale by its hash if a swipe or edit changes the text.

**Costs we accept.** Replacing a summary already in the block changes the block
from that summary on, so the next prompt misses the cache from there, as an edit
would. A summary added before Qvink's newest one adds a scene mid-block. A failed
request toasts every time, since you asked for it, but doesn't end the run.

**Reopens if:** a regenerate button for the state is wanted. It only makes sense
on the newest state, because each state patches the one before it.

---

## D-0049 — P3 is measured and closed: Cairn keeps the world state

**2026-09-17.** Closes P3 (`DESIGN.md` §13). The plan's decisions are D-0042 to
D-0046, the run added D-0047 and D-0048, and the plan page is deleted.

**The run.** A branch of Esin forked at message 84, on text completion. 25
generations: 20 with the state on, then 5 with it off as the control. The user
messages were written with ST's **Impersonate**, about 2,000 characters each, with
a few 8-character "continue" messages among them. So unlike D-0041's runs, the
raw window held real-length user messages. Stability is the share of each prompt
already cached.

```
state on                               n   stability    break
the state didn't move                  9   96.9–97.7    just after cairn_state
the state moved forward a reply        7   92.1–95.7    where the state used to be
step                                   2   58.6, 65.1   the old block's tail
swipe                                  1   100          none

state off (the control)
normal turns and one impersonate       4   97.3–97.7    the newest message
```

- **The state costs about 1.6 points.** Held generations averaged 95.9% with the
  state on and 97.5% with it off. D-0042 predicted about 2.2 points (≈95%) from
  corpus sizes. The plan's "about 0.5 points on Esin" assumed its 2-token
  "continue" messages, which this run didn't use.
- **The cost lands on whichever generation first carries the moved state.** With
  Impersonate, that's usually the impersonate: it re-reads from the state's old
  position, and the next normal turn breaks just after the state. Without it, the
  normal turn pays.
- **A step still breaks at the block's tail.** Both steps broke at the end of the
  old block (20,031 and 25,054 characters). The two figures differ by how big the
  block was, not by the state.
- **Depth** was 1 on every normal turn, 0 or 2 on impersonates, and 3 when a turn
  went out within seconds of a reply, before its update was written. The state
  stayed after the messages it had read every time.
- **Updates:** 13 written, plus the cold start before the log began, 0 failures, 0
  dropped fields. About 1,300 tokens in and 59 out each, 2.5–15.2 s, 6.9 s on
  average. The state was 50–77 tokens, median 57, against a bound of about 330.
- **Summaries:** 23 requests, 22 written, and 1 error, retried and written.
- **Overlap:** a state request was out during 3 of 25 generations, all sent within
  seconds of a reply. A summary request was out during 6.
- **One writer** on every generation.

**Rollback held.**

- **Swipe.** The swipe generation matched the original's prompt byte for byte, with
  the previous state at depth 1, and the new swipe got its own state 6 s later.
  ST's copy of the new swipe's `extra` still holds the old swipe's state until the
  next swipe away overwrites it (`script.js:10338-10340` → `:6939`), and a state is
  only used if it matches its message.
- **Edit.** After an edit to the newest reply, the next generation used the state
  before it (depth 2), a second update rewrote it 42 s after the reply, and the
  turn after that used the new state at depth 1.
- **The control.** Switching the state off stopped its requests, and the prompt
  broke once where the state had been (95.1%).

**Found in the run.**

- **The first build left out hair and weather** (D-0048).
- **The prompt reached 95% of its limit** once: 21,964 of 23,040 tokens, the turn
  before the second step, which brought it down to 18,737. With real-length user
  messages the raw window is widest just before a step. Nothing overflowed. It is
  input for P6.
- **The log doesn't say what kind of generation it was.** Impersonates, continues
  and swipes were told apart from the chat file's timestamps.

**What this run cannot show.** Whether the state helps the story. Quality is
deferred with the summaries' (D-0041).

---

## D-0048 — A first build records everything the messages establish

**2026-09-17.** Found in the P3 run. Amends D-0044's prompt.

**What went wrong.** The run's first build read 6 messages into an empty record and
wrote a location and two outfits. It left out hair and weather, which
WTrackerLite's tracker on the same message had for all three characters. Nothing
was dropped: the model never wrote them. The prompt only asks for changes
("Include only what the messages change", "When unsure whether something changed,
leave it out"), and from an empty record, a hairstyle set earlier and mentioned
once in passing doesn't read as a change.

**The decision.** When the state renders to nothing, the prompt swaps those two
lines for a first-build pair: fill in every field the messages and earlier events
establish, including hair and outfit for each character present, and leave out
what's unsure to still hold at the end. Once the record holds anything, updates
keep the changes-only wording. One template with two `{{#if}}` branches, so a
state still stores one prompt hash.

**Why it matters more than one turn.** The tier exists to carry a hairstyle
forward after the story changed it. A first build that skips it waits for the
story to mention hair again. In the run, hair arrived three replies later.

**Cost we accept.** A change made before the 6-message window is still missed.
Reading further back on a first build would fix that, at the cost of a bigger
request.

**Reopens if:** first builds still miss fields the messages state, or updates start
rewording fields they shouldn't touch.

---

## D-0047 — The state doesn't follow the handover gate

**2026-09-17.** Asked during the P3 run.

**The decision.** Whether the state goes into the prompt depends only on **Keep the
world state** and the WTracker check (D-0046), not on whether the handover gate
lets Cairn write the memory block (D-0027). When the gate is shut, the state is
still placed, and a state is still left out when it's older than the step Cairn
has planned.

**Why.** Each setting controls one thing, which is what the settings text already
says. The gate is shut in two cases. With qvink still writing its block, its
summaries and Cairn's state don't overlap, because qvink keeps no state. With
**Write the memory block** off, tying the state to it would switch off two things
at once, and that setting exists so the block can be measured on its own.

**Reopens if:** a summarising extension that also keeps state, so the gate's "who
writes" question covers the state too.

---

## D-0046 — Cairn reads nothing from WTracker, and waits while one is loaded

**2026-09-16.** P3 plan decision 8.

**The decision.** No migration from `extra.WTrackerLite` or `extra.WTracker`. While
either extension is loaded, under `third-party/SillyTavern-WTrackerLite` or
`third-party/SillyTavern-WTracker`, Cairn neither updates nor places the state, and
the panel names the one it's waiting on.

**Why not migrate.** Only Esin had the data, its newest tracker was message 84, and
the live chat was about 60 messages past it. A state that old is the wrong seed,
and the schema differs. A cold start from recent messages costs one request.

**Why ask whether it's loaded.** Two state writers in one prompt is the problem this
project exists to end. The check reads what's loaded, not the extension's
settings, because settings outlive a disabled extension (D-0040).

**Reopens if:** someone needs to keep a long WTracker history, or a tracker installs
under another folder name.

---

## D-0045 — Each state stands alone and hashes what it read; the newest valid one wins

**2026-09-16.** P3 plan decision 7 and §1, §5.

**The decision.** A full state snapshot is stored on the newest message the update
read, as `extra.cairn.state`: `value`, `read` (how many messages it read, ending at
its own, hidden ones skipped), `hash` (those messages as `name: mes`), `changed`
(kinds, never content), `prompt` and `at`. A state counts only while its range still
hashes the same. The reader walks back from the newest message in the prompt to the
first valid state. Store version 2; the migration from v1 is a no-op, since v1 has
no state.

**Why a snapshot, not a chain of patches.** A deletion, a branch
(`bookmarks.js:173`) or a stale state in the middle never breaks the ones around
it. It costs about 1 KB per reply in the chat file.

**Why `read`, not an index.** Deleting an earlier message shifts indexes, but not a
count that ends at the state's own message.

**Rollback needs no code.** Editing, hiding, unhiding or deleting a message in range,
or swiping the state's own message, makes it stale, and the one before it is used
until the queue catches up. Swiping back restores the old swipe's `extra`
(`script.js:7015`), state included.

**No cascade.** An edit to an older message invalidates only the state that read it.
Later states were built on the old text and stay valid. The most common edit is to
the newest reply, and a cascade would redo every later state over a story that has
usually overwritten that fact since. _Cost:_ a fact from an edited old message stays
wrong until the story touches that field again.

**Failure writes nothing** (CLAUDE.md §4.17). The previous valid state stays in the
prompt. After 3 failures on the same read range, the state gives up on it for the
session; a new message or an edit changes the range. Each kind keeps its own streak
(`pipeline/tally.js`), so a failing state prompt never starves the summaries.

**Consequence.** An older Cairn reads a v2 store as `future` and stops reading its
own summaries until upgraded.

**Reopens if:** stale states from old edits turn up in play often enough to want the
cascade.

---

## D-0044 — One state update per reply: a JSON merge patch from a built-in prompt

**2026-09-16.** P3 plan decisions 2, 3, 5 and 6, §2 and §3.

**The decision.** After each reply, and as soon as a message is edited, the queue
brings the state up to date through the newest message, the latest reply included.
The state job runs first in the run, then the summaries, one request at a time. It
reads every message since the last valid state, at most the newest 6; a cold start
or catch-up with more also gets the 5 scenes before them as background. The model
replies with a JSON Merge Patch (RFC 7386) against the current state. The prompt is
built in, and there's one setting, **Keep the world state**, on by default and
inert until a memory profile is chosen.

**Why include the latest reply.** The tier exists to be current, and the reply the
user answers is where the scene moved. It also keeps the state at depth 1
(D-0042). _Cost:_ a swipe, continue or edit of the reply wastes one request, which
the hash catches (D-0045).

**Why every reply.** Under D-0042, the placement costs the same every turn whatever
the cadence, so updating every N replies only saves requests that cost almost
nothing, and leaves the state up to N replies behind.

**Why a patch.** Fields the patch leaves out keep their bytes, so rewording can't
creep in: Elizabeth's regenerate-everything tracker reworded weather in 7 of its 10
changes. `{}` means no change, which the log needs, and a model that sends the whole
state anyway still merges correctly.

**Why JSON, unlike D-0037.** ST returns no finish reason (`custom-request.js:60`),
and cut-off JSON fails to parse. The parser strips `<think>` blocks and fences
(shared with summaries, `memory/model-reply.js`), takes the first bracketed span
that parses, and rejects a reply that is empty, a refusal, not JSON or not an
object. A field that breaks the schema (unknown key, wrong type, over its cap, a
6th character) is dropped and counted, never clamped. What changed is worked out by
comparing before and after the merge, not taken from the model (CLAUDE.md §4.18).

**Why not editable.** The prompt is tied to the schema and the parser, so an edit can
only break them. D-0039's reasons for the summary prompt, a prompt proven in play and
pasting in qvink's, don't apply.

**Reopens if:** updates fail or drop fields often in play, or the per-reply cost stops
being negligible.

---

## D-0043 — The world state is WTrackerLite's fields, and nothing else

**2026-09-16.** P3 plan decision 4. Revised before release: the first draft also had
`time`, per-character `appearance`, `condition`, `mood` and `intent`, and `threads`.

**The decision.**

```js
{
  location: string,    // ≤ 120 chars, most specific place first
  weather: string,     // ≤ 80, or indoor conditions
  characters: {        // ≤ 5 present characters, keyed by name (≤ 40)
    [name]: { hair: string /* ≤ 80 */, outfit: string /* ≤ 120 */ },
  },
}
```

It renders as labelled lines under `[Current scene]`, in fixed order, with a
`Present:` line so a character with nothing recorded still counts as there. The
widest state renders to about 1,750 characters, about 330 tokens. A typical
two-character state is about 55.

**What the tier is for** (Matt, from hundreds of roleplays). A card's description
fixes facts like "wears a combat uniform". When the story changes them, summaries
tend to leave the change out, and ten messages later the character is wiping sweat
off their combat uniform in the gym. The state carries the latest hair and outfit
forward until they change again. Location and who is present cement that.

**Why nothing more.** Mood, time of day and plot are dynamic, and the card already
gives the roleplay model a range to evolve. Recording them gridlocks it: it
narrates the dictated lane, keeps characters frozen in a recorded mood, and won't
move time forward until the user does. The memory model would be steering the
story. Upstream WTracker tracked all of that, and Matt's WTrackerLite fork cut it
down to these fields.

**Caps from the corpus.** WTrackerLite-shaped trackers peak at hair 60, outfit 109,
location 81 and weather 69 characters, and at 5 characters present. Only Risa's
verbose upstream schema passes a cap. The bound sits outside the block's 35% cap
(D-0038); `prompt_near_limit` still covers the whole prompt.

**Reopens if:** a stuck-hard-fact case from play that these fields can't hold. A
might-help field isn't one.

---

## D-0042 — The world state sits just after the newest message it read

**2026-09-16.** P3 plan decision 1 and §4. Supersedes `DESIGN.md` §6's depth 2.

**The decision.** `setExtensionPrompt('cairn_state', text, IN_CHAT, depth, false,
SYSTEM)` (`script.js:8926`), where depth is the number of prompt messages after the
state's message. In normal play that's depth 1: between the reply the state includes
and the user's new message. The state's message is found in the interceptor's
`coreChat` by `extra` identity, never by index, since `coreChat` drops hidden
messages (`script.js:4496`) and pops the last one on a swipe (`:4498`). A state at
or before the step's `summarisedThrough` is older than the block and isn't placed,
nor is one that renders to nothing.

**Why the depth matters more than the change rate.** ST inserts an `IN_CHAT` prompt
_depth_ messages from the end (`doChatInject`, `script.js:5628`, `:5665-5666`). Next
turn, two messages go in below it, so its old position no longer matches even if the
text didn't change. Every in-chat placement costs a re-read each turn, of the state
and everything below it. Predicted on D-0034's layout, with corpus sizes:

| Placement                   | Extra re-read per turn                               | Held turn |
| --------------------------- | ---------------------------------------------------- | --------- |
| No state                    | —                                                    | ~97%      |
| `IN_PROMPT` after the block | a change re-reads from the block's tail, like a step | ~71–79%   |
| `IN_CHAT` depth 2           | reply + user + state ≈ 700 tokens                    | ~93%      |
| **`IN_CHAT` depth 1**       | user + state ≈ 380 tokens                            | **~95%**  |
| `IN_CHAT` depth 0           | state ≈ 80 tokens                                    | ~96.5%    |

The state changed in 7 of Esin's 8 tracked exchanges, so `IN_PROMPT` would break
the prefix high almost every turn. D-0049 measured depth 1 at about 1.6 points.

**Why not depth 0.** The state would sit below the user's newest message, which it
hasn't read, so a message that moves the scene would be contradicted just before the
reply. Depth 0 is also where per-turn retrieval goes (P5).

**Why "after the message", not a fixed depth.** On a swipe the previous state is
still at depth 1. When the queue falls behind, the state sits deeper and stays in
order. On a continue, ST moves a depth-0 injection up one message (`:5665`).

**Reopens if:** the state's cost in play moves well past the prediction, or P5's
retrieval needs the slot.

---

## D-0041 — P2 is measured and closed: Cairn summarises, and qvink can go

**2026-09-16.** Closes P2 (`DESIGN.md` §13). The plan's four decisions are
D-0037 to D-0040, and the plan page is deleted.

**Two runs on Esin**, text completion on oMLX, memory model GLM-4.7 through
OpenRouter. Stability is the share of each prompt already cached.

```
cutover, qvink enabled with Auto Summarize off (7 turns)
turn     1           2     3     4     5     6     7
reason   first-turn  held  held  held  held  step  held
stab     —           95.0  96.4  97.0  96.8  65.5  96.8

qvink disabled, after D-0040 (7 turns)
turn     1           2     3     4     5     6     7
reason   first-turn  held  held  held  held  step  held
stab     —           96.9  96.7  96.7  97.3  67.3  97.1
```

- **A step still breaks at the block's tail.** On the disabled run's step turn,
  `memory_change_at` was 20,441, exactly the old block's length: 5 summaries were
  appended (38 → 43, 3,978 → 4,560 tokens) and nothing was evicted. The cycle mean
  is (96.9 + 96.7 + 96.7 + 97.3 + 67.3) / 5 ≈ **91%**, the same as P1 (D-0034).
- **Disabling qvink cost nothing extra.** The first turn after the reload was
  `writing` with the summarizer `ready`, and its rebuild is the one every reload
  pays (D-0033). Before D-0040 that turn would have stayed `unproven`.
- **Uninstalling was not run separately.** To Cairn an uninstalled qvink differs
  from a disabled one only in which check says so (no manifest instead of the
  disabled list), and both are unit-tested.
- **Summaries:** 14 written across both runs, 0 failures, no given-up message, and
  `memory_step_waiting` never true. Requests averaged about 1,200 tokens in and 110
  out (the chat model's tokenizer, so estimates), against qvink's 1,012 and 111;
  times ran from 3.6 to 17.7 s.
- **The qvink part of the block stayed byte-identical** through the cutover, and
  `prompt_near_limit` never fired (80% at most).

**One target was missed, and is accepted.** The plan said no summary would overlap
a generation. One turn in seven did in each run, both times when a continue was
sent within seconds of a reply: that reply's arrival starts the queue, and the next
generation starts before it finishes. On a remote memory model beside a local chat
model the two don't compete, and the block only changes on a step, so a summary
landing mid-generation doesn't touch a prompt already sent. It would compete on a
shared backend.

**What these runs cannot show.** Esin's chat had derailed into "continue" messages,
which are too short to summarise. So each turn made one summary call where a real
chat makes two, and the overlap rate here is optimistic. **Summary quality is
deferred** (Matt, 2026-09-16): it is judged after P4 or P5, as a final test in a
real roleplay, and until then phases close on mechanics.

**Reopens if:** a step waits in normal play (`memory_step_waiting` true without
failures), summary calls measurably slow generation on a shared backend, or the
quality test fails.

---

## D-0040 — The qvink mirror is retired

**2026-09-16.** P2 step 6. Supersedes the byte-for-byte gate (D-0020, D-0027) and
placement mirroring (D-0027, D-0029).

**The decision.** Cairn reads nothing from qvink's settings to build the block.
The template, the `\n* ` separator, and `IN_PROMPT` at depth 2 with the system role
are Cairn constants equal to qvink's defaults (`BLOCK_RENDERING`,
`BLOCK_PLACEMENT` in `prompt/assembler.js`). The fidelity check and its proof are
gone. What stays is the read-only reader of `extra.qvink_memory`, and a gate that
qvink is neither placing a block nor, while it runs, excluding messages.

**Why.** The mirror existed so the handover changed only who writes, and the
proof could only be earned while qvink was still the writer. Both had done their
job. What they cost was qvink itself: a disabled qvink parks no block to compare
against, so after a reload Cairn never took the block over.

**Discovery: an extension's settings outlive it.** A disabled or uninstalled qvink
still says Auto Summarize is on in `extension_settings`, so the summarising gate
kept waiting on an extension that wasn't running. The gate now asks whether qvink
is loaded first (`qvinkRunning` in `memory/scenes.js`). ST never loads a disabled
extension (`extensions.js:626`) and disabling one reloads the page (`:490`). An
uninstalled one has no manifest (`:524`). qvink parks both of its injection keys on
every chat refresh (its `index.js:4004-4005`), so a parked key also counts, which
catches an install under another folder name.

**Cost.** Anyone whose qvink template, separator or prefill display wasn't the
default gets one rebuild, as the block's wording changes. Esin's settings were all
defaults, and its position was Macro Only, which Cairn had already stopped
mirroring (D-0029), so its prompt did not change by a byte.

**Reopens if:** the `DESIGN.md` §6 block move, which chooses a placement rather
than keeping qvink's default. Or a qvink install that runs without either sign, so
Cairn summarises alongside it.

---

## D-0039 — The summary prompt is editable, and defaults to the qvink prompt proven in play

**2026-09-16.** P2 plan decision 3. Settles what D-0036 left open.

**The decision.** One setting, **Summary prompt**. Empty means the built-in
default, so an unedited install follows improvements to the default. The default
is Matt's qvink prompt, verbatim. `{{message}}` is the message as `Name: text`,
`{{history}}` is the 5 summaries before it, one per line, and
`{{#if history}}…{{/if}}` uses qvink's syntax, so a qvink prompt pastes in
unchanged. A prompt with no `{{message}}` falls back to the default with one
warning. Each summary stores a hash of the template that wrote it, and editing the
prompt rewrites nothing.

**Why editable now.** It passes CLAUDE.md §4.15's one-sentence test, and adding it
later would mean a settings migration for a knob people already expect.

**Why this default.** A prompt measured in play on the D-0036 model floor beats
one written to rules, so `DESIGN.md` §12's structure is not applied to it.

**How it renders.** ST's macros (`substituteParams`, `st-context.js:163`) are
expanded on the template before the message goes in, so a `{{user}}` typed in chat
reaches the model as typed. Cairn's three macros go through its own small renderer
(`util/template.js`): ST's `{{if}}` exists only behind the experimental macro
engine (`script.js:2997`) with different syntax, and Handlebars, qvink's route, is
deprecated for extensions (`st-context.js:177`).

**Reopens if:** edited prompts routinely break summaries, or a strategy other than
one-per-message needs a prompt of a different shape.

---

## D-0038 — The memory block's cap is a fixed 35% of the max prompt

**2026-09-16.** P2 plan decision 2.

**The decision.** The cap is 35% of what SillyTavern may send (the context window
minus the reserved response, `getMaxPromptTokens`, `script.js:5981`), with no
setting. It replaces qvink's `short_term_context_limit`, which goes away with qvink.

**Why 35%, not 30%.** Esin's qvink limit was 7,500 tokens, 34% of 22,016. 35% gives
7,705 and keeps at least the history it had, where 30% would drop it to 6,605. A
share scales with context size. The move cost one rebuild, on the same turn as the
update's first-turn rebuild.

**What it can't see.** On a small context with a large card and lorebook, text
completion silently drops the oldest raw messages (`script.js:4920`). The log sets
`prompt_near_limit` when a prompt is within 5% of its limit.

**Known behaviour.** The cap follows the response length. Lowering Esin's from
2,048 to 1,024 during the cutover raised the max prompt to 23,040 and the cap to
8,063. Raising it shrinks the cap and costs one rebuild if the block is over the
new cap.

**Reopens if:** P6, a budget worked out from the chat's own parts (`DESIGN.md` §13).

---

## D-0037 — One plain-text summary per message, stored on the message

**2026-09-16.** P2 plan decision 1. Reverses the first draft, which proposed one
JSON delta summary per step.

**The decision.** Each summarisable message gets its own summary, in plain text,
written by one request carrying the message and the 5 summaries before it. It is
stored on the message itself as `extra.cairn.scene`: `text`, a hash of the
message's `mes`, a hash of the prompt, and `at`.

**Why.** The prompt is small, the reply short, and there is nothing to unpack.
Batching risks blending summaries and losing detail, builds a backlog paid off in
one lump each step, and needs a format the model can get wrong. The block grows at
the rate it already did, because qvink wrote one summary per message too, so
D-0034's numbers held and the assembler's input kept its shape.

**Evidence.** Matt's OpenRouter export, 2026-09-12 to 09-16: 105 qvink summary calls
to GLM-4.7. Median 1,012 tokens in and 111 out, p90 2,408 and 161, longest reply
199, no reasoning tokens. A call took 6.9 s at the median and 21.2 s at most; all
105 cost $0.08 and finished with `stop`. Calls ran one at a time, in bursts of 2–3
after each turn, and no burst in 30 outlasted the pause after it.

**How it holds together.**

- **Validity is checked on read.** A scene counts only while its message's hash
  matches, so an edit sends the message back to raw and requeues it. A deletion
  takes its scene with it; a branch copies the messages it keeps, scenes included
  (`bookmarks.js:173`). Only the last message can be swiped (`script.js:9195`),
  and it is never summarised.
- **Summarisable** is a pure rule: not hidden or system, and at least 50 tokens,
  Matt's qvink `message_length_threshold`. Nothing is stored for a skipped message.
- **Migration is a read.** qvink's summaries are read as they are, a Cairn scene
  wins where both exist, and Cairn starts after qvink's newest summary, so it
  never inserts scenes mid-block.
- **Queue.** Starts on `MESSAGE_RECEIVED` and `CHAT_CHANGED`, never on
  `MESSAGE_SENT`, when the chat model starts generating. Oldest first, one request
  at a time, never the last message.
- **A missing summary holds the step.** The threshold never moves past a
  summarisable message without a valid scene, so nothing is blanked without its
  summary.
- **A failure writes nothing.** A throw, refusal, parse failure or abort stores
  nothing, toasts once per streak, and a message that fails 3 times is left alone
  for the session. A reply for a chat, message or text that has changed since the
  request went out is discarded.

**Cost we accept.** ST returns no finish reason (`custom-request.js:60`), and JSON
would have caught a cut-off reply by failing to parse. The parser checks instead:
after stripping `<think>` blocks, fences, a `Summary:` label and list markers, it
rejects a reply that is empty, opens like a refusal, looks like JSON, runs past
1,500 characters, or doesn't end in sentence-ending punctuation. A refusal worded
in a way it misses gets stored; it stays visible, and editing the message
replaces it.

**Reopens if:** truncated or refused summaries get past the parser in play, or
per-message cost stops being negligible on the D-0036 model floor.

---

## D-0036 — The memory model is a strong one, and the prompts may assume it

**2026-09-16.** Closes `DESIGN.md` §14.3.

**The decision.** Default to a strong model: GLM-4.7 class or better, and a
newer GLM or DeepSeek is fine. Memory prompts are written for that floor, not for
flash-class models, so they can carry more nuance than §12 originally allowed.

**Why.** A summary request is small input and small output. Per call, quality
costs little more than cheapness, and a bad summary stays in the chat for good.
Choosing the model is still a connection profile (D-0006), so moving to a newer
model later means switching profiles, with no code change.

**Left open for P2.** Whether the summary prompt is user-editable. "The
instructions sent to the memory model" passes CLAUDE.md §15's one-sentence test,
so it is allowed. Whether it is _wanted_ gets decided when P2 is planned.

**What would reopen it.** Users running flash-class models in practice, or
GLM-4.7-class output failing the parser in play often enough that the prompts
have to assume less.

---

## D-0035 — Lorebook outlets are not needed for P1

**2026-09-16.** Closes `DESIGN.md` §14.2, which D-0021 left open until a
measurement came in. The measurement is D-0034's run.

**The question was never really about outlets.** Outlets were proposed because
lore that changed between turns was breaking the cache. D-0022 found the real
cause, which was entries tied on `order`, and D-0021 had already shown that
outlets control only where lore goes, not what order it is in. With the holder
(D-0023, D-0024) and the tie fix in place, Esin's run held 29 entries with 0 ties
in the same order on every turn, and quiet turns stayed at 96.5–97.2%. Even the
step turn broke at the end of the memory block, well below the lore.

**So outlets buy placement only, and placement waits.** The only reason left to
use them is to keep lore above the memory block if the block ever moves (the
deferred `DESIGN.md` §6 move; D-0019, D-0027). Until then they would mean an
edit to every lorebook entry and change nothing we can measure.

**Discovery: forcing an entry does not skip its probability roll.** The holder
pushes entries in through `WORLDINFO_FORCE_ACTIVATE`. A forced entry is added to
the normal `activatedNow` set (`world-info.js:4886-4888`), which becomes
`newEntries` (`:4997`, `:5005`), and every entry in that list goes through
`verifyProbability` (`:5028-5049`, called at `:5051`). The roll is skipped only
when probability is off or set to 100 (`:5030`), or when the entry is sticky
(`:5035`). So a held entry below 100% is re-rolled every turn, drops out on a
failed roll, and comes back on the next pass. Outlets would not fix this either,
because they use the same scan. Esin's book has 0 such entries out of 31, and
Akane's has 15 out of 110, none of them sticky. Nothing is done about it yet: the
chat we measure is not affected, and changing a user's probabilities from inside
Cairn is not something to do quietly.

**What would reopen it.** The `DESIGN.md` §6 block move. Or a trace on a book
with probability entries (Akane's) where lore churn breaks the prefix, which
makes the probability roll the thing to solve, not outlets.

---

## D-0034 — P1 is measured: a step breaks at the block's tail, and the see-saw is accepted

**2026-09-16.** Restates D-0019's target. The mechanism D-0019 predicted holds,
but its ~90% step-turn figure does not, because that figure came from a
different prompt layout. This closes P1's measurement.

**The run.** Esin, text completion on oMLX, with qvink generating summaries and
Cairn writing the prompt. All seven lines are in `cairn-inspector.jsonl`.

```
turn     1           2     3     4     5     6      7
reason   first-turn  held  held  held  held  step   held
stab     —           96.5  96.5  96.8  97.2  68.2   96.5
```

- **Turn 1** rebuilt the block, as D-0033 designs it to: 69 summaries evicted,
  leaving 36 summaries in 3,694 tokens, under the 3,750 floor.
- **Held turns:** the memory block was 100% identical, 29 lore entries were held
  with 0 ties, and the cache hits were fast. `prompt_tokens` went from 15,666 to
  17,762, against a 22,016-token limit.
- **The step turn** (14:05:22Z) added 5 summaries (36 → 41, summarised through
  125 → 135), evicted none, and grew the block from 3,694 to 4,156 tokens.
  `memory_change_at` is 18,814, which is exactly the old block's length, so the
  new summaries were appended at the tail. The block itself was 88.6% stable.
  The whole prompt diverged at char 50,112, which is the end of the block.

**The mechanism holds.** A break at the head of the block would have landed at
char 31,298 and given 42.6% (31,298 / 73,504). A break at the tail gives 68.2%.
Everything above the new summaries stayed cached: the card, the lore and the
old block.

**The 90% does not.** D-0019 computed it on Elizabeth's prompt, where the block
was 77% and the raw history 10%. Under D-0033 the block opens at the floor, so
the raw history below it is 23,392 chars, about 32% of this prompt, and any
change to the block means re-reading all of it. On this layout, **68.2% is the
most a step turn can get.** The restated target is where the step breaks (the
block's tail), not a fixed percentage.

**The cycle is what matters.** A step comes roughly every 5 turns, so the mean
is about (4 × 96.75 + 68.2) / 5 ≈ **91%**. The same run with a head break would
average about 86%.

**The see-saw is accepted.** Several fast turns, then one slower one. The first
turn of a session is always slow because it rebuilds the block. Matt's call:
this is the best prompt caching has worked for him, and nothing needs to be done
about it. Only three levers could raise the step turn: step cadence, the size of
the raw window (P2 owns both), and placement (the deferred `DESIGN.md` §6 move).
None of them is being pulled.

**Also found.** Every line reported `writers: 2`. The inspector was counting
qvink's parked "Macro Only" block, which ST never places. Fixed in the same
change (`src/prompt/inventory.js`).

**What would reopen it.** A slow step turn that is actually felt in play, for
example on a chat whose raw window is much bigger. Or a P2 cadence that pulls
the cycle mean below this run's.

---

## D-0033 — the plan is a function of the chat

**2026-09-16.** Supersedes D-0028, D-0030, D-0031 and D-0032, and the measured
cap in D-0026. Those entries stay as the record of what we believed.

**What happened.** Four fixes in a row, each found in live play, each adding
state Cairn learned by watching prompts go out: a measured budget, a projection
of its growth, a raw-window allowance, a provisional eviction for the turn before
any measurement, and a store to carry all of it across a reload. Every piece had
its own cold start, and each one's error fed the next turn's plan. On the first
real reload the prefix did not settle until turn 4 (30.5%, 40.8%, then 97.1%);
the build before those four fixes settled on turn 3. The fixes were worse than
the bug.

**The decision.** The plan reads nothing it measured. Everything is derived from
the chat and settings the user already chose:

- **Cap** = qvink's own short-term limit, resolved as qvink resolves it (tokens,
  or percent of `getMaxPromptTokens`, which is qvink's `getMaxContextSize` under
  another name — public/script.js:333). No foreign cost, no projection, no
  headroom, no estimate.
- **Sizes** are counted from this turn's own block. No ratio is carried between
  turns.
- **The see-saw and the eviction mark** still live in memory for the session, and
  start from the chat's current state. Nothing is stored in `chatMetadata`.
- **The first turn of a session rebuilds, and lands at the floor.** That turn
  re-reads the block anyway, so the slack it buys is free. From the second turn
  on, the block is byte-identical until a step appends to its tail.

A reload therefore costs exactly one rebuild, and a fresh session on the same chat
builds the same block as any other. The observer still measures the whole prompt,
for the log only.

**What it gives up.** The block no longer grows into whatever the prompt has
spare, and a session opens with half the limit. If card + lore + raw window +
block overflows the context, ST trims history before sending it, and the log
shows the prompt size. We accept both: a user who drops in for one turn pays one
rebuild either way.

**Discoveries.** On the reload that exposed this, turn 1 carried all 29 held lore
entries with _nothing_ stored — the store D-0032 added for them was never needed.
And the loop itself is the lesson: when the second patch for the same symptom
arrives, stop and simplify instead of writing the third.

**What would reopen it.** A trace where the qvink limit overflows the context in
normal play, or where one rebuild per session is shown to matter.

---

## D-0032 — a reload should cost nothing

**2026-09-16.** Both of Cairn's startup costs have the same shape, and together
they meant every test run burned two messages before it was measuring anything.

Cairn derives two things by watching prompts go out, and a fresh page has
watched none:

1. **The budget split.** `foreignTokens` comes from a measured prompt, so the
   first turn of a session ran on the half-budget estimate, evicted
   provisionally (D-0028), and the second turn took it all back — a different
   prompt, and a second rebuild.
2. **The held World Info set.** The holder is add-only and learns from
   `WORLD_INFO_ACTIVATED` (D-0023, D-0024), so the first prompt after a reload
   went out with zero lore — 29 entries, ~5.5k tokens, absent — and the second
   had them all back. The one turn the holder structurally cannot protect.

Neither is a bug in the derivation. Both are the derivation having nowhere to
live across a reload. So it gets one: `store/chat-store.js`, in `chatMetadata`.

**What is stored is chosen to be cheap to be wrong about.** The foreign count is
an estimate either way and the next measurement corrects it. Lore is stored as
**identity only** — `world` and `uid`, never content — and resolved back through
`getSortedEntries` (world-info.js:4590) at load, so a book edited while the page
was closed cannot come back stale and the chat file never grows a copy of the
lorebook.

**Why `chatMetadata` and not settings.** The set is per chat: another
character's lore is not ours to hold, and one chat's budget says nothing about
another's. It also travels with the chat between devices, which is where the
question came from.

**No version bump.** `STORE_VERSION` is 1 and this is its first use — there is no
earlier shape to migrate from. A stored shape from a version this build does not
know is ignored rather than trusted, so a downgrade costs a rebuild and not
someone's state.

**What would reopen it.** Restored lore that no longer matches what the scan
would have activated — a chat branched elsewhere, say. The holder is add-only
within a session for the same reason; if the restore proves noisier than the
rebuild it saves, store the set per branch or drop it.

---

## D-0031 — the raw window is Cairn's spend, not a cost imposed on it

**2026-09-16.** Found in play, and the cause of the handover's prompt growth.

The cap was `maxPromptTokens - otherTokens`, where `otherTokens` was everything
that was not the memory block — including the un-blanked history. But that
history is Cairn's own choice: the see-saw decides where the blanking boundary
sits. Drawing the line there meant **evicting summaries to pay for prose we
chose to keep raw**, and eviction is permanent because the mark only moves
forward (D-0026).

**What went out.** The prompt grew 14030 -> 21919 tokens across the handover, 58%
to 91% of the window, and oMLX rebuilt its cache every message. The block
explained only ~1,750 of that. The rest was the raw window:

|            | qvink                                                                      | Cairn                       |
| ---------- | -------------------------------------------------------------------------- | --------------------------- |
| boundary   | recomputed every turn (`lagging = i > first_to_inject`, its index.js:3830) | held between steps (D-0019) |
| raw window | always exactly 10 messages                                                 | 10 -> 20, sawtooth          |

Holding the threshold still is what makes the block byte-identical, so the
sawtooth is the price of D-0019 and not a mistake. What was a mistake is who
pays for it.

**The fix.** Split the prompt three ways — the block, the raw window, and
`foreignTokens` (card, persona, lore, note, other injections). The first two come
out of one `deriveAllowance`; only the third is projected against. And when an
eviction is about to happen _while the window is above its target_, the see-saw
is asked to step (`reason: 'budget'`), which snaps the window back and converts
prose into summaries already held. It rests on a summary costing a fraction of
the prose it stands for — ~353 characters against ~1,650 in the corpus.

**Rejected:** capping the raw window at `RAW_WINDOW` outright. It fixes the size
but not the accounting, and it trims mid-prompt on turns that have no budget
problem — a rebuild bought for nothing.

**Side effect worth recording.** `test/mocks/qvink.js` had 35-character messages
against 353-character summaries, inverting the real ratio ~50x. Nothing depended
on message length until now. Fixtures are real in shape (CLAUDE.md §3.13), and
this is what it costs when one is not.

**What would reopen it.** Budget steps firing often. The valve should be rare; if
it is not, `RAW_WINDOW` or `STEP` is wrong for the window size and the cadence
wants retuning rather than the valve doing it every turn.

---

## D-0030 — the cap is drawn against next turn's prompt, and keeps headroom

**2026-09-16.** A second bug found in play, on the first clean handover run.

`deriveCap` was `maxPromptTokens - otherTokens`, and `otherTokens` is what the
observer measured on the prompt that _already went out_. It is spent a turn
later, on a prompt that has since grown by a step of history. So the invariant
the cap exists to hold — block + everything else fits the budget — was never
actually the invariant; it held for last turn's prompt, not this one.

**What went out.** Esin, four consecutive turns, budget 22016:

| turn | other (measured) | cap   | block | prompt    |
| ---- | ---------------- | ----- | ----- | --------- |
| 1    | — (estimated)    | 11008 | 4296  | 15941     |
| 2    | 11645            | 10371 | 9264  | 21421     |
| 3    | 12157            | 9859  | 9264  | **21919** |
| 4    | 12655            | 9361  | 9264  | **21919** |

The block was inside its cap on every turn. The prompt still reached 99.6% of
the budget, because each cap was drawn against a measurement ~500 tokens stale.
Turn 3 was rejected as oversize by the backend; the identical resend went
through, so the rejection was marginal rather than deterministic — which is what
running with no margin looks like.

**Two terms, because two things are approximate.**

1. **Projection.** `projectOther` adds last turn's growth to last turn's
   measurement. Self-correcting: when the prompt stops growing the projection
   collapses onto the measurement and the block gets the room back, so a steady
   chat is not permanently taxed for a step it is not taking.
2. **Headroom.** `HEADROOM_FRACTION` (2%) comes off the top regardless. ST's
   tokenizer is not the model's, and the cap is built out of two numbers that are
   both approximations; spending to the last token makes any disagreement a
   rejected request instead of a slightly smaller block.

**Rejected:** a high-water mark of `otherTokens`. It is monotonic in a growing
chat, so it equals the last measurement and fixes nothing; after a branch it is
stale high and taxes the block for history that no longer exists.

**Known gap.** The first _measured_ turn of a chat has no previous measurement
to project from, so it gets headroom only. It is the turn least likely to need
it — the one before it ran on an estimated cap at half the budget — and the cost
of guessing a growth rate there is a permanently smaller block.

**What would reopen it.** A trace where the projection over-reserves: prompts
sitting well under budget while the block is evicting. That would say growth is
too noisy to project one turn at a time and wants smoothing over several.

---

## D-0029 — `NONE` is not a placement to mirror

**2026-09-15.** A bug, found in play on the first handed-over turn, and the
entry exists because the shape of it is worth keeping (CLAUDE.md §6.27).

D-0027 mirrors qvink's placement so the handover changes only _who_ writes. The
handover also asks the user to set qvink's memory position to **Macro Only** —
`extension_prompt_types.NONE` (`script.js:484`). So the act of opening the gate
rewrote the placement we mirror, Cairn parked its block at `NONE`, and
`getExtensionPrompt` collects by position (`:3312`) and never took it.

**What went out.** Esin, first message after flipping both switches:

```
injections: cairn_memory (parked, match none), qvink_memory_short (parked, match none)
prompt_tokens 7557   (14030 the turn before)   context 31.4%
memory_writing true  memory_blanked 92  memory_tokens 9033 — none of it in the prompt
```

Nine thousand tokens of summaries written to a key nothing reads, 92 messages
held out of the history, and no lore that turn either: the model got the last
handful of raw messages and nothing else. The chat did not break, which is
precisely the problem — it read as a normal turn.

**Two fixes, because two things were wrong.**

1. `resolvePlacement` mirrors a position only when qvink names one ST collects.
   `NONE` — or no setting at all — takes qvink's own default (`IN_PROMPT`, its
   index.js:153) and reports `defaulted`, so the panel says the block is not where
   qvink had it. Depth, role and scan are still theirs.
2. The gate refuses to write at all if the block would not be placed
   (`HANDOVER.UNPLACED`). Unreachable through fix 1, and kept anyway: **writing is
   also blanking**, and that invariant should hold regardless of how a placement
   is arrived at. The assembler test asserts it across every position qvink could
   offer.

**The lesson worth paying for once.** We read another extension's _settings_ to
mirror behaviour, and the handover procedure mutates those settings. Anything
read from a neighbour's configuration has to be read with the handover's own
instructions in mind — the state we copy is the state we are asking the user to
change.

**Reopens if:** we decide the block should sit where DESIGN.md §6 wants it rather
than where qvink had it, which retires the mirroring question entirely; or a user
wants their pre-handover placement remembered across reloads, which means
persisting it rather than re-deriving it.

---

## D-0028 — An estimated cap may shape a turn, not the rest of the chat

**2026-09-15.** Corrects one claim in D-0027. That entry said the first turn's
estimated cap "is replaced by the measurement one turn later". True of the cap;
false of what the cap did, because eviction moves a mark that only ever moves
forward (D-0026).

**The trace.** First message on Esin after loading 0.8.0, gate still shut:

```
memory_cap 11008  memory_cap_estimated true  memory_floor 5504
memory_over_cap true  memory_evicted 46  memory_tokens 4351
memory_scenes 94  memory_blanked 91  memory_included 45   (messages 46-96)
```

`getMaxPromptTokens` was 22016, so the unmeasured turn capped the block at half
of it, 91 covered summaries did not fit, and 46 were dropped to reach the floor.
The next turn's cap is measured and larger — and those 46 stay out anyway,
because `oldest` had already been committed to 46. A guess made one turn cost the
oldest half of the block for the session.

**The rule.** `fit({provisional: true})` when the cap is an estimate: the block is
cut to fit exactly as it would be otherwise, and the mark is not moved. The first
measured turn starts from every candidate again and evicts — or does not — against
a real number.

**Why not simply skip eviction while estimated.** Because the gate can already be
open when a chat is reloaded mid-session, and then an uncut block goes into a real
prompt. ST would drop history to fit, and a block bigger than the whole budget
would overflow the request. Cutting the block is never the wrong thing to do; only
_remembering_ the cut is.

**Why not let the mark rewind whenever the cap grows.** The mark's forward-only
rule is what spaces rebuilds apart — a mark that follows the cap up and down
re-admits summaries on an ordinary turn, which is a rebuild at the block's head,
which is the thing P1 exists to stop (D-0019). The estimate is one exception, at
one known moment, not a new policy. Every measured turn still commits.

Folded into 0.8.0; it never ran outside this machine.

**Reopens if:** a trace shows a provisional turn's block going out oversized —
meaning the cut is not happening where it must — or estimated caps turning out to
be so far from the measurement that the first turn of every chat visibly loses
memory anyway, which would make the estimate itself the thing to fix.

---

## D-0027 — Cairn writes the block, behind a gate the user opens

**2026-09-15.** P1 step 3, the handover D-0020 sequenced. Cairn now parks the
memory block itself (`prompt/injector.js`) and holds the messages it covers out
of the sent history, and the plan that decides both is made in the generate
interceptor — the last hook still ahead of prompt assembly (`script.js:4564`
against `:4635`).

**It is a swap, and both halves have to move together.** Injecting while qvink
injects puts the block in the prompt twice; blanking while qvink blanks means two
extensions writing the same `Symbol.for('ignore')` from different thresholds and
a raw window decided by whichever interceptor ran last. So there is a gate
(`prompt/handover.js`), checked every turn, and it opens only when the setting is
on, qvink is placing neither injection, its
`exclude_messages_after_threshold` is off, and our render of its own selection has
matched its live block byte for byte in this chat. Every closed state names the
switch that would open it, in the inspector and in the log, because a gate that
closes silently looks exactly like a gate that is open and working.

**Cairn does not reach into qvink's settings to open it.** Silencing qvink is the
user's deliberate act: its short- and long-term memory position to _Macro Only_
and _Exclude messages after threshold_ off. An extension that configures another
extension is the "two systems, one prompt" failure this phase exists to end, and
"Macro Only" is `extension_prompt_types.NONE` (`script.js:484`), which keeps the
value parked for the fidelity check while nothing places it (`:3312`).

**The proof is remembered, not re-earned.** It can only be earned while qvink is
still the writer, and the moment the handover happens there is nothing left to
compare against. It is dropped on a chat change, because it was a statement about
this chat's configuration.

**Placement is mirrored, not chosen.** Position, depth, role and scan come from
qvink's live settings, so the handover changes exactly one thing — who writes.
Moving the block to where DESIGN.md §6 wants it is a separate change, made and
measured on its own. One thing does move regardless: `getExtensionPrompt` sorts
by key (`:3310`), so `cairn_memory` sits where `qvink_memory_short` did not among
other injections at the same position. The inspector's `locate.js` is what shows
it.

**Blanking is written in place, through the live chat.** DESIGN.md §9 forbids the
clone qvink uses, and the interceptor's array is not the chat anyway: it is
`coreChat`, filtered of system messages (`:4496`), rebuilt as `{...chatItem,
index}` (`:4525`) — entries that share `extra` by reference, carrying an `index`
that counts the _filtered_ array (`:4527`). Following that index blanks the wrong
messages on any chat containing a system message, and the prompt looks entirely
plausible either way. So indexes are the live chat's, the write goes through the
live chat, and `extra` being shared is what carries it into the generation. Every
message is written every turn, set or cleared: the flag lives on the real message,
so one left behind blanks a message nothing summarises any more. It never reaches
the file — `JSON.stringify` drops Symbol keys, which is the same fact that made
WTrackerLite's `structuredClone` bug silent.

**A message whose summary was evicted stays blanked.** Eviction means the block
can no longer afford that summary; putting the message's prose back would cost
several times what the summary did, on the oldest and least useful part of the
chat.

**The first turn of a chat has nothing to measure.** The cap is
`maxPromptTokens - otherTokens` and `otherTokens` comes from the observer, which
only runs after a prompt has gone out. Until then the block gets half the prompt
budget (`UNMEASURED_CAP_FRACTION`) rather than all of it, and the estimate is
replaced by the measurement one turn later. The inspector says which of the two a
cap is.

**A failure leaves last turn's block and flags exactly as they were** rather than
clearing either. They were coherent with each other; half-clearing them is a
prompt that hides messages it is also not summarising (CLAUDE.md §4.17).

**Reopens if:** a trace shows the gate open while the block is in the prompt
twice — meaning qvink can inject by a route `extensionPrompts` does not show — or
the mirrored placement turns out to be the wrong place to keep the block, which
is DESIGN.md §6's question and gets its own entry and its own measurement.

---

## D-0026 — The assembler splits growth from eviction, and the split is conditional

**2026-09-15.** Builds what D-0019 restated: keep the memory block high, make a
see-saw step change its **tail** rather than its head. Three modules, because the
design's claim is that there are two cadences and the code should say so —
`pipeline/scheduler.js` (growth), `pipeline/budgeter.js` (eviction),
`prompt/assembler.js` (rendering and measurement), reading tier 2 out of
`message.extra` through `memory/scenes.js`.

**The rule.** The threshold advances in steps of 10 messages, so between steps
the included set is _identical_ and the block is byte-identical. When it advances,
summaries append at the tail of an oldest-first render, so the head keeps its
offsets. Eviction is a separate event: it fires only when the block will not fit
the prompt, and then drops to **half the cap** rather than shaving the one summary
that overflowed — so the next rebuild is half a cap of growth away instead of one
summary away.

**The cap is measured, not chosen.** `getMaxPromptTokens` (`script.js:5981`) is
ST's own prompt budget — context window minus the reserved response — and the
observer already measures what the rest of the prompt costs, so the cap is the
difference. Neither term is a setting (CLAUDE.md §4.15). ST does not put
`getMaxPromptTokens` on `getContext()` (`st-context.js:115`), so it is imported
dynamically from `/script.js`; that is the URL ST itself loads
(`index.html:8218`), so it resolves to the same module whatever our install depth
is, and a failed import degrades to a share of `maxContext` rather than stopping
the extension loading.

**Simulated over 170 turns against the regime it replaces**, same summaries, same
chat, same cap — only the cadences differ:

```
                      block rebuilt from its head    eviction turns
qvink's rule                              90                    90
split cadences                             2                     2
```

The control is qvink's own defaults expressed in our code: advance the threshold
every message (its `index.js:138`) and evict exactly enough to fit
(`floorFraction: 1`). It matters that both arms run past the point where the cap
binds — before that they are identical, which is D-0019's "turn 6 is not an event,
it is the new steady state" seen from the other side.

**The half-cap floor buys the spacing; it does not guarantee it.** Rebuilds are
`(cap - floor) / growth-per-step` steps apart, so a cap only a step or two wide
puts eviction back on every step — qvink's behaviour, reached by a longer road,
with the block looking entirely correct while it happens. The first simulation run
did exactly this and it took a printed trace to see it. So `recoupled()` checks
the condition every turn and the inspector says so in words (CLAUDE.md §9.35).
There is no policy that fixes the underlying case: if one step costs more than
half the cap, the block holds fewer than two steps and no floor makes rebuilds
rare.

**Not yet the writer.** qvink still injects. Every turn the assembler also renders
_qvink's own_ selection — the set its `include`/`lagging` flags describe — and
compares it to the block qvink actually parked. Until that is byte-identical,
taking over the injection would move the block and change its contents in one
step, and no measurement afterwards could separate the two. D-0020 already
sequences the handover behind this check; `memory_fidelity` in the log is the
check.

**What is read from qvink and what is not.** Rendering is read from its live
settings — template, separator, prefill (`its index.js:93, :113, :133`) — because
the fidelity check has to hold for _this_ user's configuration, not for the
defaults. The cadences are ours. Reading those would import the behaviour P1
exists to replace: qvink's growth trigger defaults to `0`, meaning "advance every
turn", which is the 13% regime itself.

**Half is the one judgement call in this.** Eviction is the expensive event, so it
should buy the most steps it can; half the cap is the largest share that still
keeps the block above half its capacity. `memory_evicted` and
`memory_change_percent` in the log are what would move it.
**Reopens if:** a real trace shows the block spending long stretches
under-filled — the floor is too low — or `recoupled` firing on an ordinary chat,
which would mean the cap is genuinely too tight and the block needs compaction
rather than a better eviction rule (P4).

---

## D-0025 — Gitleaks allowlists ST injection-key literals, narrowly

**2026-09-15.** `generic-api-key` flagged `'2_floating_prompt'` in
`src/prompt/inventory.js:41` — ST's Author's Note injection key — on the
`key === '...'` shape plus entropy 3.62. Not a secret. CI scans full history
(`fetch-depth: 0`), so an inline `gitleaks:allow` comment does **not** clear it:
the finding is pinned to the blob in `1c3b743` and the old blob keeps tripping.
It has to be config.

Allowlist is scoped three ways rather than exempting the file: `targetRules =
["generic-api-key"]`, `regexTarget = "secret"`, and `^[0-9]+_[a-z][a-z0-9_]*$` —
numeric-prefixed lowercase snake_case, which no real credential looks like. A
file-wide exemption would have been one line shorter and would silently cover
whatever lands in that file later.

Also added `make secrets`, which CI had no local twin for despite §9.34 — the
reason this surfaced in CI rather than on the machine that wrote it.

**Reopens if:** a real key ever matches that shape, or gitleaks' allowlist schema
changes shape across a major version.

---

## D-0024 — The holder is built, and D-0023 was wrong about _how_ it works

**2026-09-15.** Ships the add-only World Info holder D-0023 specified
(`src/prompt/lorebook.js` for the set, `src/prompt/injector.js` for the push).
The **rule is unchanged** — an entry that has activated stays in, no cadence, no
staleness window. Two claims about the mechanism were wrong, and both would have
produced a holder that looked right and silently did the wrong thing.

**Wrong #1 — "forced entries land in pass 1 and within a pass the sort is
deterministic (`:4996`)".** The conclusion holds; the reason does not, and the
reason is what you would have built against. ST substitutes _our_ object for the
book's own (`activatedNow.add(buffer.getExternallyActivated(entry))`,
`world-info.js:4888`), and our object is not an identity member of
`sortedEntries`, so the pass tiebreak scores it `-1`:

```js
// world-info.js:5002
|| (sortedEntriesIndex.get(a) ?? -1) - (sortedEntriesIndex.get(b) ?? -1);
```

Every forced entry ties at `-1`. Determinism comes from `Array.prototype.sort`
being **stable** over `activatedNow`'s insertion order, which is the scan's walk
down `sortedEntries` — deterministic, but by a different route than the index
lookup. Consequence worth knowing: on a mixed turn every forced entry sorts
_above_ every naturally-activated one regardless of the book's own order. It only
shows in the prompt where `order` ties, because final placement is `sortFn` on
`order` (`:5203`) with this as the tiebreak.

**Wrong #2 — "force-activate the remembered _set_".** A set of `{world, uid}`
keys is exactly the thing that does not work. Because ST swaps in our object
wholesale (`:4888`), a stub would have evicted the content it was meant to
preserve — a lore block of empty entries, on every turn, and the prefix would
have looked _more_ stable while the lore was gone. The holder keeps the **entry
objects** from `WORLD_INFO_ACTIVATED` (`:900`), which are post-scan: decorators
already parsed back out of `content`, `world` already attached (`:4639`, `:4535`).
Raw entries read from the book file have neither, so `loadWorldInfo` is not a
substitute source.

**A third thing neither entry saw: held entries go stale on a book edit.**
`getSortedEntries` hands the scan a `structuredClone` (`:4639`), so a held object
is a copy with no link to the book. While we keep forcing it the book's own entry
never reaches the scan again — so an author editing an entry would see no change,
indefinitely, with no error and nothing in the log. The holder subscribes to
`WORLDINFO_UPDATED` (`:4160`) and releases that book's entries; the next turn
re-scans them from source. One rebuild per edit, which is obviously the right
price.

**Where the push goes.** The generate interceptor, registered as
`generate_interceptor` in `manifest.json` (`extensions.js:2033`, resolved off
`globalThis` at `:2037`). It is the only hook late enough to know the turn is real
and early enough to beat the scan — `script.js:4564` against `:4635`. It must
repeat every turn: `resetExternalEffects()` runs at the end of _every_
`checkWorldInfo` (`:5275`). Dry runs skip interceptors (`:4562`) and do not emit
`WORLD_INFO_ACTIVATED` (`:900`), so neither can pollute the set.

**How it is tested.** `test/mocks/world-info.js` is a working model of the scan —
recursion, the `-1` tiebreak, the clone, the per-turn reset — so the dropout is
_reproduced_ rather than asserted. `test/injector.test.js` runs the turn-4 shape
and checks the block is byte-identical across it, with a control that turns the
holder off and watches the same turn collapse to zero entries. A test that only
checked "we emitted the event" would have passed for both of the wrong builds
above.

**Knob:** one, `holdWorldInfo`, default on — not a cadence, just off/on, so a run
can be measured both ways while the observer keeps recording either way.
**Still open, unchanged from D-0023:** forced entries still roll probability
(`:5029`), so books with `probability < 100` entries (Akane: 15 of 110) need the
block cached at our level. D-0021 stays alive for those.
**Reopens if:** ST gives the pass sort a real tiebreak, or stops substituting the
forced object for the book's own — either would change the shape of this code.

## D-0023 — The lorebook block is add-only; a dropout must never evict it

**2026-09-15.** Supersedes the "cache and churn on a cadence" sketch in D-0022:
a cadence is the wrong rule and would make things worse.
_The rule below still stands. Its account of the ST mechanism is corrected by
D-0024, which built it._

**The measurement that settles it.** Nine turns on Esin after the `order` fix,
with two deliberate reference turns run past the see-saw:

```
turn   1      2      3      4      5      6      7      8      9
stab   —    97.9   97.1   14.9   11.4   97.5   36.0   97.3   97.6
wi    29     29     29      0     29     29     29     29     29
```

Turns 8 and 9 matter as much as the collapse does: the prompt re-stabilises
immediately and completely. The see-saw is a **single-turn** event, not a
degradation that lingers — so its cost is exactly one rebuild, and the fix is
worth exactly what D-0019's arithmetic says.

Turns 2/3/6/8/9 confirm the fix — `world_info_tied: 0` throughout, healthy turns
back at ~97%. Turn 7 is the see-saw, breaking **43 chars into
`qvink_memory_short`** — the template header is 39 chars, so the break is on the
first summary, exactly the front-eviction D-0019 predicted. It costs 36% rather
than 13% because the now-stable lore block sits above it and survives.

**But the worst event in the run is not the see-saw.** Turn 4 activated _zero_
entries — nothing in the two-message scan window seeded the recursive cascade —
and the whole 4,232-token lore block vanished. Turn 5 it came back. **One
dropout, two full prompt rebuilds, 14.9% and 11.4%** — worse than the see-saw,
twice over.

**Frequency, simulated over 84 historical turns:** the set is the same 29 entries
on **82 of 84** turns and empty on 2. It moves 4 times, all four being the entry
and exit of a dropout. So World Info causes **4 rebuilds in 84 turns**, and every
one of them is a dropout artifact rather than a real change of what is relevant.

**Why a cadence is wrong:** churning a cached block every see-saw step would cause
~16 rebuilds over the same 84 turns — four times worse than doing nothing. The
block does not need churning. It needs to stop flickering.

**The rule:** the lorebook block is **add-only**. An entry that has activated stays
in; a turn that activates nothing changes nothing. No cadence, no staleness
window, no knob. Bounded by the WI budget (25% of context), and when that binds it
becomes a real eviction — batched at the see-saw, the same discipline as the
memory block (D-0019).

**Why this is ours and not the author's problem:** `sticky` is ST's native "stay
active for N messages" and it is `0` on every entry of every book on this machine.
`order` defaults to a single value, so a hand-made book ties every entry
(Eldoria: 4 of 4). Recursion is a global toggle. Authors configure none of it, so
Cairn cannot depend on it being configured. This stays inside `DESIGN.md` §3.3 —
WI keeps doing retrieval, we take over placement and budgeting; add-only _is_
budgeting.
**It is not "never evict", it is one eviction cadence for the whole prompt.** A
well-made book loses nothing: its entries still leave, just at the see-saw step
rather than on a per-turn keyword scan. So the rule is safe to apply
unconditionally, which is what makes assuming the worst affordable.

**Why carrying stale lore is close to free.** The current prose always supersedes
a lore entry — an entry describing a school's gardens or a villain's history adds
a little background the model can use, and does not compete with what the scene
actually says is happening. The asymmetry is the whole argument: a stale entry
costs a few hundred tokens of context that is usually inert, while evicting it
costs a full prompt rebuild.

**How it is built — outlets are not required.** `WORLDINFO_FORCE_ACTIVATE`
(`world-info.js:1020`) seeds `WorldInfoBuffer.externalActivations`, consulted
during the scan at `:4886`. Forcing the remembered set puts every remembered entry
in **pass 1**, and within a pass `newEntries` is sorted by `sortedEntries` index
(`:4996`), which is deterministic. Order instability comes only from _which
recursion pass_ an entry lands in — so forcing the set fixes membership **and**
ordering together, on any book, without touching `order` and without outlets.

**Known gap:** forced entries still go through the probability roll (`:5029`), so
an entry with `probability < 100` re-rolls every turn regardless (Akane: 15 of
110). Those books need the block cached at our level — i.e. outlets — which keeps
D-0021 alive as the belt-and-braces answer rather than the first move.
**Reopens if:** a chat shows entries that genuinely need to leave — a hard scene
or setting change where stale lore actively misleads.

## D-0022 — Symptom A is a lorebook `order` tie, not activation churn

**2026-09-15.** Three turns on Esin, prefix stability **16%, 14.5%** — worse
than the see-saw, and on _every_ turn rather than one in five.

**What the log said, immediately:** `divergence_in: null`,
`divergence_in_precision: "none"` — the break was _above every injection_, so no
extension prompt was responsible. `qvink_memory_short` was perfectly stable
across all three turns: identical 38,028 chars at identical offset 31,299. The
destabiliser was entirely the World Info block above it.

**And it was not entries activating and deactivating.** The same 29 entries fired
every turn — identical sets. What changed was their _order_:

```
turn 1: [3, 1, 2, 5, 8, 14, 15, 24, 28, 31, 6, 4, 7, ...]
turn 2: [3, 5, 31, 4, 7, 8, 9, 14, 21, 27, 28, 6, 2, ...]
turn 3: [5, 4, 8, 14, 21, 27, 31, 6, 2, 7, 9, 10, 11, ...]
```

**The mechanism.** ST sorts activated entries with `sortFn = (a, b) => b.order -
a.order` (`world-info.js:88`) — one key, no tiebreak. `Array.prototype.sort` is
stable, so tied entries keep the order of the Map they came from
(`allActivatedEntries`, `:4732`), and that Map's insertion order is _activation_
order: whichever keyword matched first during the scan. That changes as the chat
text changes. Esin's book had **29 of 31 entries tied at `order: 10`**, so 29
entries reshuffled themselves every single turn, above a 38,000-char memory
block, in a prompt already at 84% of `max_context`.

**Fix applied:** distinct `order` for every entry, `order*100 - displayIndex`,
which preserves the existing 10/9/8 tiers and breaks ties by the author's own
display order. Only the `order` field changed; content is byte-identical. The
previous file is kept beside it as `.json.pre-order-fix`.

**Caught mechanically from now on** (CLAUDE.md §9.35): the observer records each
entry's `order`, `src/prompt/lorebook.js` detects ties, and the inspector says so
in words. This is a two-minute fix that cost an afternoon to find, and it is
invisible in play — the chat reads perfectly while the prompt is rebuilt from 14%
every turn.

**What it means for P1:** symptom A has two independent halves. This one — an
under-specified sort key — is not ours to own and cannot be fixed by taking over
placement. The other half, _where_ the block sits relative to the memory block,
is D-0021 and still stands.
**Why the entries never fall off — measured over 83 historical turns.** The scan
window is only two messages (`world_info_depth: 2`), which seeds a mean of 4.6
entries. But `world_info_recursive` is **on**, with `world_info_max_recursion_steps:
0` (unlimited): activated content is fed back into the scan buffer, and Esin's
lore cross-references itself densely, so the cascade runs to a closure of **28.3 of
31 entries** — matching the 29 observed live.

That closure is a fixed point of the reference graph, so it is _stable_. The
**path** to it is not: which entries seed the cascade depends on the last two
messages, so activation order changes constantly.

```
consecutive turns with an identical SET:   79/83  (95%)
consecutive turns with an identical ORDER: 23/83  (27%)
```

**This is the whole failure in two numbers.** The set is the same 95% of the time;
the order differs 73% of the time; and with 29 entries tied on `order`, activation
order _was_ prompt order. Hence a block rewritten on roughly three turns in four.

**Consequence for P1:** distinct `order` should recover ~95% of turns on its own.
Caching the rendered block (holding it stable across genuine set changes) is worth
the residual ~5%, not the 73% it first appeared to be. Worth building, but after
the assembler, not before.
**Reopens if:** ST gives `sortFn` a deterministic tiebreak, which would make the
whole class go away.

## D-0021 — Lorebook outlets wait on a measurement, not an opinion

**2026-09-15.** `DESIGN.md` §14.2 stays open, but with a named gate: run 8-10
turns on **Esin** and read the stability trace before editing any lorebook.
**Why:** P0 has never measured the lorebook sawtooth. Elizabeth's chat has no
World Info — `world_info: []` on all ten logged turns — so the only sawtooth we
have numbers for is qvink's. Esin's 31 entries all sit at `after_char`, which
lands in the story string _above_ the memory block, so an activation flipping
between turns invalidates ~87% of the prompt on a keyword match. That is symptom
A, and it may be messier than the see-saw. Measuring it costs one play session
against a gate we already built; guessing costs 141 entry edits.
**What it turns out to cost, if we do it:** less than it looked. The books are
uniform (Esin 31 × `after_char`, Akane 110 × `before_char`, none constant, none
disabled), migration is two fields per entry, and **one outlet per book is
enough** — entries sharing an `outletName` group into a single block
(`world-info.js:5253`, joined at `script.js:4676`). So it is one decision per
book applied uniformly, scriptable over `data/<user>/worlds/*.json`, not 141
judgment calls. Per-entry outlets only buy differentiated placement.
**Migration hazard:** an entry at position 7 with an empty `outletName` is
silently skipped and its content vanishes from the prompt
(`world-info.js:5249`). Both fields move together or neither does.
**Reopens if:** Esin's trace shows WI churn breaking the prefix — then we
migrate that one book and re-measure.
**Measured 2026-09-15, and the premise was wrong:** the churn is real (14-16%
stability) but it is **not activation churn**, and **outlets would not have fixed
it**. Entries inside one outlet are pushed in the same `sort(sortFn)` iteration
(`world-info.js:5203` → `:5253`), so an unstable intra-block order carries
straight into the outlet. Outlets buy _placement_; they buy nothing about order.
See D-0022 for what the problem actually was. This question is now purely about
placement, and it is no longer urgent.
**Closed 2026-09-16 by D-0035:** not needed for P1.

## D-0020 — Cairn owns the message-blanking threshold

**2026-09-15.** Closes `DESIGN.md` §14.4. qvink stays installed through P1 as a
summary _generator_ only: its injection is silenced and
`exclude_messages_after_threshold` is turned off.
**Why:** one prompt, one writer — and blanking and injection are the same
decision seen twice. If Cairn owns the injection threshold while qvink owns the
blanking threshold, the two disagree about which messages are already summarised
and the raw window goes quietly wrong. We have to get here for P2 regardless.
**Sequencing:** the handover happens at P1 step 3, not before, so step 2's
byte-identical check has an unchanged baseline to compare against.
**Reopens if:** never — P2 removes qvink from the path entirely.

## D-0019 — P1's target is _where_ the break lands, not moving the block down

**2026-09-15.** Supersedes the reading of `DESIGN.md` §6 that P1 should move the
memory block to `IN_CHAT` at low depth. It should not.
**Why:** turn 6's prompt decomposes as card ≈ 7,687 chars (13%), memory block
≈ 45,000 (77%), raw history ≈ 6,000 (10%) — qvink blanks 96% of the raw history
(149,393 chars of `mes`, ~6,000 sent). The history is the part that _grows_, so
anything placed below it shifts every turn. Moving 77% of the prompt to depth 0
would drop stability to ~13% on **every** turn instead of one in five. The big
block sitting above the growing tail is why quiet turns already hold at 96.7%.
**What is actually broken** is inside the block. The divergence excerpt shows the
block's _first_ summary changing — front eviction. Elizabeth's 122 summaries
total 44,323 chars and essentially all of them are injected, against a 7,500-token
`short_term_context_limit` that lagging summaries ride free of
(`SillyTavern-MessageSummarize/index.js:3862`). The window is at the frontier, so
**turn 6 is not an event, it is the new steady state**: one collapse every 10
messages, forever, and it does not improve with chat length.
**The restated target:** keep the block above the history and make a see-saw step
change its _tail_ rather than its head. First changed byte moving from the block's
start to its end takes a step turn from 13% to ≈ (7,687+45,000)/58,577 ≈ **90%**.
**What P1 cannot do:** abolish eviction. Bounding by compaction instead of
eviction is P4. P1 decouples the two cadences qvink fuses into one trigger — grow
every step, evict rarely — and that trades **prompt tokens for cache hits**,
since deferring eviction means carrying a block over budget. There is headroom
(`max_context` 24,064, prompt ~12,000). Per §4.15 the slack is derived from
headroom, not exposed as a knob.
**Reopens if:** the raw window stops being blanked, which would make the history
large enough to change the arithmetic.
**Measured 2026-09-16 (D-0034):** the tail break held, but the ~90% did not.
That number depended on Elizabeth's layout, and on Esin under D-0033 a step turn
tops out at 68.2%.

## D-0018 — P0's gate PASSES: the sawtooth is real

**2026-09-15.** Eight turns on Elizabeth, text completion, Gemma via oMLX,
logged to `cairn-inspector.jsonl`.

```
turn   1      2      3      4      5      6      7      8
stab   —    96.7   97.3   96.8   97.1   13.1   96.6   95.6
```

**What it confirms:** `DESIGN.md` §4 and §6 predicted exactly this shape — a
stable prefix for most turns, collapsing when the see-saw steps. Turn 6 diverges
at character 7,687 of 58,577, i.e. **13% into the prompt**, which is where
qvink's short-term block sits at `IN_PROMPT`. Everything after it — the entire
chat history — is invalidated in one step.

**The number that makes the case:** memory injection is **9,898 of ~12,000
prompt tokens, about 80% of what is sent**, and all of it sits above the history.
Volatility ordering is not a marginal optimisation here; it governs nearly the
whole prompt.

**Also observed:** only one writer, `qvink_memory_short`. `qvink_memory_long` is
empty and therefore absent, which matches `DESIGN.md` §2 — long-term memory there
is a flag on messages, not a store, so it contributes nothing unless messages are
flagged.

**Consequence:** P1 proceeds. Its job is to keep stable content high and move the
volatile block to `IN_CHAT` at low depth, and the prediction to test is that the
collapse turn stops collapsing.

## D-0017 — The inspector log uses ST's Data Bank endpoint

**2026-09-15.** Snapshots are written to
`data/<user>/user/files/cairn-inspector.jsonl` via `POST /api/files/upload`
(`src/endpoints/files.js:28`), not a server plugin and not `chatMetadata`.
**Why:** reading a run off disk beats copying numbers out of the panel, and
`/api/files/upload` already does exactly this for the Data Bank — rule §2.5, check
what ST has before inventing. A server plugin would double the repo the way
Character Tools did; `chatMetadata` would write diagnostics into the chat file
and pollute the corpus.
**Consequence:** the endpoint replaces whole files rather than appending, so we
rewrite the full run each time, debounced. Fine at P0 scale; revisit if a session
ever gets long enough for the rewrite to matter.
**Reopens if:** we need append semantics, or logging outgrows a diagnostic.

## D-0016 — `getContext()` is a snapshot; never hold one across turns

**2026-09-15.** Found in the first real session: the inspector reported "0
injections" on every turn while qvink was plainly injecting two blocks.
**Why:** `SillyTavern.getContext()` copies primitives and captures object
references at call time. ST reassigns `extension_prompts` in `clearChat`
(`public/script.js:1590`) and `chat_metadata` in ten places including
`updateChatMetadata` (`:8979`). Cairn captured a context at extension load —
before any chat was open — and read that orphaned object forever after. Nothing
errored; the number was just quietly, plausibly wrong, which is the dangerous
kind.
**How it is prevented now:** `createObserver` takes a _getter_, not a context,
and calls it per observation. Two tests replace the context between turns and
assert the observer follows.
**Reopens if:** ST makes the context live.

## D-0015 — The stability baseline is per-API, not per-chat

**2026-09-15.** Found in the first minutes of real use: two GLM turns then two
Gemma turns on the same chat.
**Why:** a text-completion prompt is a string and a chat-completion prompt is a
flattened message array. They share almost no prefix, so comparing across the
boundary reports ~0% stability — which reads exactly like the failure the meter
exists to detect, and is not one. The first turn on a newly-used API path now
correctly reports "no baseline".
**Reopens if:** never; the two paths are genuinely incomparable.

## D-0014 — WTracker stays uninstalled for the P0 baseline

**2026-09-15.** qvink 1.3.29 is installed and configured in lockstep with the
remote server; WTracker/WTrackerLite is not, and is not being added.
**Why:** three reasons, in order. The baseline has to be what Matt actually
plays, or the numbers describe a fiction. Upstream WTracker likely still carries
the `structuredClone` bug that WTrackerLite fixed on 2026-08-17, so installing it
would silently strip qvink's ignore flags and we would be measuring that bug
rather than the design question. And we do not need it running to learn its shape
— the corpus chats already carry its data in `extra` (60 of Elizabeth's 123
messages).
**Reopens if:** P3, which replaces the world-state tier. Then it is WTrackerLite
— Matt's fixed fork, on disk at 0.2.0 — never upstream WTracker.

## D-0013 — Rule references are machine-checked too

**2026-09-15.** `make verify-rules` resolves every `CLAUDE.md §N.M` citation in
the repo against the rules file, and the gate runs it.
**Why:** inserting rule 14 shifted six later rules and silently invalidated seven
references in code comments. Numbered rules are a good interface and a fragile
one. CLAUDE.md §9.35 says a mistake that can be caught mechanically should be.
**Reopens if:** the rules stop being numbered.

## D-0012 — Fixtures are synthetic in content, real in shape

**2026-09-15.** Refines CLAUDE.md §3.13. The committed fixture is still written
fresh with invented content, but its _shape_ is confirmed against real captured
chats first, and the fixture says which real shape it mirrors.
**Why:** a public repo cannot hold real chat logs, but a fixture whose structure
was invented only proves the test agrees with our guess. Reading the three
imported chats immediately produced a shape no invented fixture would have: every
message carries `extra.qvink_memory` with eleven fields, and WTracker data sits
in both `extra` and `chat_metadata`. The corpus lives outside the repo at
`~/workspaces/cairn-corpus`.
**Reopens if:** never — the two halves of this rule are independent and both hold.

## D-0011 — The inspector lives in the settings drawer for now

**2026-09-15.** Not a floating always-on-screen panel, despite `DESIGN.md` §10
asking for "visible at all times".
**Why:** a draggable panel is real UI work and P0's job is to prove the theory,
not to be comfortable. The drawer updates live and costs nothing.
**Reopens if:** tuning in real play turns out to need the numbers on screen
while the drawer is shut — which is likely, and is a small change when it comes.

## D-0010 — Text completion is the primary rewrite path

**2026-09-15.** Supersedes the open question in `DESIGN.md` §14.1.
**Why:** the roleplay profile is Gemma-4-31B via oMLX in `tc` mode against a
local endpoint, so `GENERATE_AFTER_COMBINE_PROMPTS` is the hook that matters for
the prompt Cairn cares about. The memory profile is GLM 4.7 via OpenRouter in
`cc` mode, which is a `ConnectionManagerRequestService` call, not a prompt hook.
P0 observes both paths because observing is free and the RP backend may change.
**Reopens if:** the roleplay model moves to a chat-completion backend, which
makes `CHAT_COMPLETION_PROMPT_READY` primary instead.

## D-0009 — Local ST-citation verifier rather than trust

**2026-09-15.** `make verify-st` machine-checks every `file:line` in
`docs/st-api-surface.md` against a local checkout. CI does not run it; there is
no ST there.
**Why:** on its first run it caught `outletName`, cited at `world-info.js:4028`
from the 1.18.0 checkout and actually at `:4108` in 1.19.0. Citations rot
silently across ST releases, and a rotted citation reads exactly like a good one.
**Reopens if:** ST ships a stable public API surface for extensions that makes
line citations unnecessary.

## D-0008 — Zero runtime dependencies, no build step

**2026-09-15.** Raw browser ES modules, loaded as listed in `manifest.json`.
Dev dependencies (eslint, vitest) only.
**Why:** SillyTavern house style, and it keeps install to a git clone. The
4,980-line `index.js` in qvink is a choice, not a constraint — multiple modules
cost nothing (`DESIGN.md` §2).
**Reopens if:** we need something that genuinely cannot be written by hand.

## D-0007 — Cooperate with lorebooks via `world_info_position.outlet`

**2026-09-15.** World Info keeps doing retrieval; Cairn takes over placement and
budgeting, routing entries through named outlets it places itself.
**Why:** natively supported since ST added outlets, so no fork and no second
competing injector (`DESIGN.md` §7). In 1.19.0 `outletName` is a declared entry
field with autocomplete in the WI editor (`world-info.js:4108`, `:3691`), so
migrating an entry is a supported UI edit, not a hand-hacked JSON field.
**Reopens if:** the outlet mechanism is removed or changes semantics.

## D-0006 — The memory model is never the roleplay model

**2026-09-15.** A separate connection profile is mandatory. Cairn does nothing
until one is selected.
**Why:** RP models are tuned to be evocative, which fights summarisation in every
observed case (`DESIGN.md` §3.1). Making it optional means most users run the
broken configuration.
**Reopens if:** a model demonstrably does both well — test before believing it.

## D-0005 — Build rather than extend an existing extension

**2026-09-15.** New extension rather than a fork of qvink / WTrackerLite /
Summaryception.
**Why:** the data model is wrong in all three — memory as a compressed
transcript rather than as state — and qvink's long-term memory is a flag on
messages, not a store, so there is nothing there to compact (`DESIGN.md` §2).
**Reopens if:** never, realistically; the analysis is in `DESIGN.md` §2 with
specifics.

## D-0004 — Internal slug is `cairn`

**2026-09-15.** `cairn` is the CSS prefix, `extension_settings` key, log
namespace, and `message.extra` key. Display name is `Cairn-Memory`.
**Why:** one short lowercase token, typed constantly, no case or hyphen handling
in selectors. The display name carries the discoverability.
**Reopens if:** it collides with another extension's settings key.

## D-0003 — Minimum SillyTavern is 1.19.0

**Superseded by D-0113.**

**2026-09-15.** Supersedes the open question in `DESIGN.md` §14.5.
**Why:** local checkout and the server both run 1.19.0 (`06bde939f`). The outlet
mechanism gates the floor and all 29 citations re-verify against it.
**Reopens if:** we drop the outlet dependency, or a needed API lands later.

## D-0002 — Repo is `cairn-memory`, without the `SillyTavern-` prefix

**2026-09-15.** Against ecosystem convention, deliberately.
**Why:** the prefix buys discoverability we do not need yet, and the
`manifest.json` `display_name` already carries the name inside ST.
**Reopens if:** we publish for other people to find.

## D-0001 — The extension is called Cairn-Memory

**2026-09-15.** Shortlist and rationale in `docs/names.md`, which is now closed.
**Why:** stacked stones marking a trail — sparse markers standing in for a whole
route, which is the episode tier exactly. Short, no baggage.
**Reopens if:** a collision turns up in the ST ecosystem.

---

## Lessons

Things that cost us time once. We pay for them once (CLAUDE.md §6.27).

- **`structuredClone` silently drops Symbol keys.** WTrackerLite's interceptor
  cloned the chat array and destroyed qvink's `extra[Symbol.for('ignore')]`
  flags with no error. Full raw history went to the model, the prompt pinned at
  `max_context`, and oMLX common prefix fell to ~25–55% per turn. Diagnosed
  forensically weeks later; fixed 2026-08-17. **Never clone chat messages in an
  interceptor** — mutate in place, collect indexes first, splice
  highest-to-lowest (`DESIGN.md` §9).
- **A held `getContext()` goes stale silently.** See D-0016. The general shape:
  ST's module-level state is `let`, not `const`, and reassignment is invisible to
  anything holding the old reference. Read `extensionPrompts`, `chatMetadata` and
  `maxContext` at the point of use, every time.
- **Object spread preserves Symbol keys; `structuredClone` does not.** The safe
  way to flag a message in an interceptor is
  `chat[i] = { ...chat[i], extra: { ...chat[i].extra, [IGNORE]: true } }` —
  it replaces the element rather than writing through the shared `extra`, and it
  carries an earlier interceptor's Symbol flags forward. This matters because
  `coreChat` entries are fresh objects that **share `extra` by reference** with
  the real chat (`public/script.js:4539`), so mutating `extra` in place persists
  into the saved chat file. qvink reaches for `structuredClone` here
  (`index.js:3993`) and gets away with it only because it runs first.
- **An extension's settings outlive the extension.** A disabled or uninstalled
  qvink still said Auto Summarize was on, and Cairn kept waiting on it. A gate
  that reads another extension's settings must first ask whether that extension
  is loaded. See D-0040.
- **ST line citations rot across releases.** Four of `DESIGN.md` §7's citations
  moved between 1.18.0 and 1.19.0 while every mechanism stayed intact. The
  mechanism surviving is not evidence the citation did. See D-0009.
