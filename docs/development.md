# Development

Cairn ships as raw browser ES modules with no build step. SillyTavern loads only
what `manifest.json` lists; `package.json` is dev tooling and never reaches the
browser.

## Setup

```sh
npm ci                               # dev tooling, from package-lock.json
npx --no -- task pre-commit-install  # prek hooks, once per checkout
npx --no -- task                     # every task
```

Task and prek are dev dependencies, so `npx --no -- task` runs the locked version.
Keep the `--no --`: without it, `npx task` before `npm ci` downloads npm's unrelated
`task` package. For a bare `task`, `brew install go-task`; the commands below assume one.

## The gate

```sh
task check       # test-lint + version-check + verify-rules + test + secrets + verify-st
```

CI runs all of it except `verify-st`, which needs a SillyTavern checkout that CI
does not have. Every CI step exists here under the same task name — if you can
run `task check`, you know what CI will say. On each commit, prek runs the
whitespace and JSON/YAML checks, gitleaks over what is staged, and whichever of
the tasks below the staged files touch.

| Task                         |                                                                                                                                           |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `task lint`                  | oxlint with `--fix`, then oxfmt, tsc and jscpd                                                                                            |
| `task test-lint`             | The same, check-only — what CI runs                                                                                                       |
| `task lint-format`           | oxfmt over the whole repo: code, docs, JSON, YAML, HTML and CSS, at its defaults                                                          |
| `task lint-typing`           | tsc over `index.js` and `src/`'s JSDoc (`tsconfig.json`, types in `src/types.d.ts`); nothing is emitted                                   |
| `task lint-dupes`            | jscpd over `src/`, `scripts/` and `index.js` (`.jscpd.json`); a deliberate twin is fenced with `jscpd:ignore-start` / `-end` and a reason |
| `task test`                  | Vitest, once; `task test -- <file> -t <name>` narrows it                                                                                  |
| `task test-watch`            | Vitest, watching                                                                                                                          |
| `task version-check`         | `manifest.json` and `package.json` versions agree                                                                                         |
| `task bump`                  | Minor bump in `manifest.json` and `package.json`; `PART=patch` or `PART=major` to override                                                |
| `task verify-st`             | Re-check `docs/st-api-surface.md` against a local ST                                                                                      |
| `task verify-rules`          | Every `CLAUDE.md §N.M`, `docs/<page>.md`, `D-NNNN` and cited source path (`pipeline/budgeter.js`) still resolves                          |
| `task pre-commit`            | Every prek hook over the whole tree                                                                                                       |
| `task update` / `task audit` | `npm update` within the declared ranges, then `npm audit`                                                                                 |

The lint rules that guard a `DESIGN.md` invariant (no `structuredClone` in shipped code, the
store layer importing only downward, console only through `util/log.js`) are tested as rules in
`test/lint-rules.test.js`, so dropping one from `.oxlintrc.json` fails the gate.

## Dependency updates

Dependabot opens one PR a week covering npm and the pinned actions together, and
`dependabot-automerge.yml` merges it once the required checks are green. Security
updates arrive separately, one PR per ecosystem, and merge the same way.

These PRs do not bump the version: npm here is dev tooling and nothing it
installs ships, so there is nothing to release. The `Version` check skips its
bump comparison for them and still enforces that `manifest.json` and
`package.json` agree. A red Dependabot PR is the only one that needs a human.

## Releases

`release.yml` runs on every push to `main`. If the `manifest.json` version has
no release yet, it tags that commit with the bare version (`1.2.0`, no `v`) and
creates a GitHub release whose notes are GitHub's generated list of PRs merged
since the previous one. If it already exists, it does nothing.

Dependabot merges never trigger it (they don't bump the version, and a
`GITHUB_TOKEN` merge doesn't fire `push`). Their PRs show up in the next
release's notes instead. To retry a failed run, use _Run workflow_ on the
Actions tab.

## Working against a local SillyTavern

Symlink the repo into your ST extensions directory so edits are live:

```sh
ln -s ~/workspaces/cairn-memory \
  ~/workspaces/SillyTavern/data/default-user/extensions/cairn-memory
```

The folder name matters — it is the template path in
`src/constants.js` (`third-party/cairn-memory`).

`task verify-st` defaults to `~/workspaces/SillyTavern`; override with
`task verify-st ST_PATH=/path/to/SillyTavern`.

## Testing

Everything under `src/` that we test is pure logic — no DOM, no ST, no network.
If a module cannot be tested that way, the ST coupling is in the wrong place.

- `test/mocks/sillytavern.js` — the ST surface, mirroring the real shapes. Every
  field cites the `file:line` it was taken from. It is a deliberate _subset_: an
  unlisted field means we have not declared that dependency yet.
- `test/mocks/llm.js` — the memory model, including `badOutputs`: fenced JSON,
  preamble chatter, truncation, refusals, schema violations, leaked reasoning.
  Parsers are tested against these, because this is what mid-tier models
  actually return.
- `test/mocks/qvink.js` — qvink-memory's `message.extra` shape: the per-message
  summary records the scene reader parses, with the flags that decide what it
  would have injected. Shape confirmed against the corpus, content invented.
- `test/mocks.test.js` — guards the mocks themselves. A mock that has drifted
  from ST is worse than no mock; it makes broken code pass.

**Fixtures are synthetic in content, real in shape.** This repo is public, so no
real chat logs, character cards, personas or names land in it — anywhere. But a
fixture whose structure was invented only proves the test agrees with our guess,
so the shape is confirmed against real captured chats first and the fixture says
which real shape it mirrors. The corpus lives outside the repo at
`~/workspaces/cairn-corpus`. Nothing in this repo modifies or deletes what is there;
a calibration pass may add derived files under a directory of its own (below).

## Adding a SillyTavern dependency

1. Find it in the checkout and read it. Do not assume a signature.
2. Add a row to `docs/st-api-surface.md` with the `file:line`.
3. Mirror the shape in `test/mocks/sillytavern.js`, citing the same line.
4. `task verify-st`.

## Changing a stored shape

Anything written into `message.extra` or `chatMetadata` is someone's accumulated
memory. A change to its shape needs:

1. A version bump in `src/store/schema.js`.
2. A migration registered alongside it.
3. A test fixture of the **old** shape, proving the migration loads it.
4. A `CHANGELOG.md` entry.

## Reading a run

With **Log each generation to disk** on (the default), every observed generation
appends a flat JSON line to that chat's own file:

```
~/workspaces/SillyTavern/data/default-user/user/files/cairn-<chat>-<id>.jsonl
```

`<chat>` is the chat's name flattened to the characters ST accepts, and `<id>` is
a hash of the real name, so two chats never share a file. A chat played over
several sessions is one trail: every line carries `chat_id` and `session` (when
that page load began), so a sitting's lines are `select(.session == …)`.

One line per generation, with `stability_percent`, `prompt_tokens`,
`injected_tokens`, `writers`, the per-injection breakdown and the divergence
excerpts. To watch the stability curve of a session:

```sh
jq -r '[.session, .api, .stability_percent, .prompt_tokens, .writers] | @tsv' \
  ~/workspaces/SillyTavern/data/default-user/user/files/cairn-<chat>-<id>.jsonl
```

Every memory call gets a line of its own too, `"kind": "call"`, in the order it
happened (D-0093). A generation line has no `kind`. A call line says which `job`
it was (`summary`, `state`, `index`, `canon`), which `message` it was for, and
`during` (`queue`, `adopt`, `redo`). It also has the `outcome` (`written`, `failed`,
`discarded`, `unsettled`), the `reason` and `attempt` for a failure, the transport
`error`, `ms`, `tokens_in`/`tokens_out` (ST's tokenizer, a size and not a bill),
`reply_chars` and `model`. A structured call (`state`, `index`, `canon`) that failed
because its reply could not be read also keeps where it broke (D-0094): `reply_error`
(the parse error, or null when the JSON parsed and only its shape was wrong),
`reply_at` (the offset), `reply_near` (80 characters either side) and `reply_tail`
(the last 80). That is the only model text the log holds. To see what failed:

```sh
jq -c 'select(.kind == "call" and .outcome != "written") | [.at, .during, .job, .message, .outcome, .reason, .error, .reply_error, .reply_near]' \
  ~/workspaces/SillyTavern/data/default-user/user/files/cairn-<chat>-<id>.jsonl
```

Each finished turn also gets a `"kind": "timing"` line (D-0114): `build_ms` (press to
prompt ready), `wait_ms` (to the first visible text, so prompt reading and thinking
together), `write_ms` and `total_ms`. Without streaming, `wait_ms` and `write_ms` are null.
It joins its generation line on `turn_started`. ST's own `time_to_first_token` is no use
here: it stops at the first stream chunk, which can be empty. A generation line also has
`turn_type`, `world_info[].tokens`, and `world_info_overflowed`, true when lore matched and
was left out because the book was full. To see where the time went:

```sh
jq -r 'select(.kind == "timing") | [.turn_started, .turn_type, .build_ms, .wait_ms, .write_ms] | @tsv' \
  ~/workspaces/SillyTavern/data/default-user/user/files/cairn-<chat>-<id>.jsonl
```

ST's endpoint replaces files rather than appending, so the first write of a
session reads the file back and each write after carries what was already there.
If the read-back fails, nothing is written that session rather than risk replacing
the trail. `cairn-inspector.jsonl` is where lines went before this, and where one
goes if no chat is open.

## Calibrating against real summaries

Some numbers can only come from real chats, and their answers must not land in this
public repo. [`scripts/calibrate-tier.mjs`](../scripts/calibrate-tier.mjs) is the
harness for that, in two steps because the middle one is a model:

```sh
node scripts/calibrate-tier.mjs extract "<chat>.jsonl"   # → corpus/p5-stage0/summaries.{json,md}
#   a model reads summaries.md and writes records.json beside it
node scripts/calibrate-tier.mjs measure                  # → report.md and chain.md
```

It opens the chat read-only, writes only under `~/workspaces/cairn-corpus/p5-stage0`,
and **refuses any output path inside the repo**. It imports the shipped `renderRecord`
and `estimateTokens`, so the cost it reports is the cost the block would pay. P5 stage
0c is what it was written for (`docs/decisions.md` D-0076); `measure` re-runs whenever
the record shape or the summary prompt changes.

**Comparing models** is the same two steps with a different writer of `records.json`:
keep the reference pass, write the candidate's beside it, and diff the two reports. The
models that matter are the ones a memory profile actually points at — the GLM / Kimi /
DeepSeek class — not the one that wrote the reference.

[`scripts/run-tier.mjs`](../scripts/run-tier.mjs) does that end to end against any
OpenAI-compatible API (nano-gpt by default): the six index batches, `assemble`,
`measure`, then the canon pick and `pick-gate.mjs score`, into a fresh
`p5-stage0/0d/<model>/run-N/` each time.

```sh
echo 'NANOGPT_API_KEY=...' > .env                    # gitignored; the script loads it
node scripts/run-tier.mjs <model...> --smoke         # one batch each, parsed — does the model answer at all
node scripts/run-tier.mjs <model...> --runs 3        # three full passes each, for the spread
```

`NANOGPT_BASE_URL` points it elsewhere, and one model failing does not stop the rest. Every call's usage and raw reply is kept in the
run's `calls.jsonl`. The verdict against `yardstick.md` is still a read, not a number.

## Driving a long run

A phase gate wants tens of unattended turns.
[`scripts/autoplay.user.js`](../scripts/autoplay.user.js) is a Tampermonkey
userscript that plays them. It is a dev harness: `manifest.json` does not load it
and it ships with nothing.

Install it in Tampermonkey, adjust `@match` if SillyTavern is not on port 8181,
and keep **`@grant none`** — the script needs page context to reach
`globalThis.SillyTavern` (`public/scripts/st-context.js:143`). An overlay appears
bottom-right with the turn count, a settle delay and a Run/Pause toggle.

One turn in `impersonate` mode is `/impersonate await=true`, which leaves the
generated user line in `#send_textarea` (`public/script.js:5764`), then a click on
`#send_but`, which is the path a hand-played turn takes
(`public/script.js:11651`). Completion is read from `chat.length` growing by two,
then from ST clearing `document.body.dataset.generating`
(`public/script.js:7327`). `continue` mode runs `/continue await=true` instead.

Two things to hold in mind when reading the log afterwards:

- **A turn is two generations.** Cairn's interceptor skips only quiet prompts
  (`src/prompt/injector.js:123`), so the impersonation gets the memory block too
  and is logged alongside the story generation. Size a run by its events, not by
  the turn counter.
- **The settle delay does not know about Cairn.** It is a fixed sleep, not a wait
  on the summariser's queue draining, so a long backlog can still be in flight
  when the next turn starts. Raise the delay if `pending` is climbing.

## House rules

[`CLAUDE.md`](../CLAUDE.md) is the full set and takes precedence over habit.
