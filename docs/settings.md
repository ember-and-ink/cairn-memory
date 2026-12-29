# Settings

Everything in **Extensions → Cairn-Memory**, in the order the panel shows it.
Every setting has a default that works, and the only one you have to set is
**Connection profile**.

| Setting                                | Default | What it does                                                                                                                                                       |
| -------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Enabled                                | On      | Turns Cairn off without uninstalling it. Memory already written is kept.                                                                                           |
| Collapse Cairn summaries automatically | Off     | Starts each summary under its message folded, like the World state. Any summary can be opened or folded by clicking it either way; this only picks how they start. |

## Memory model

| Setting                     | Default | What it does                                                                                                                                                                                                                                                                                                                                |
| --------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Connection profile          | _none_  | The profile Cairn uses to write summaries, the index, canon and the world state. Any capable general-purpose model works, including your roleplay profile; a cheaper separate one saves money, and roleplay finetunes are the thing to avoid. When it is the chat's own profile, the panel says so. Until you pick one, Cairn does nothing. |
| Reasoning                   | None    | How much the memory model thinks first: **None**, **Low**, or **As the profile's preset says**. Memory work doesn't need it, and thinking is slow and billed. Cairn can set this only on OpenRouter. On other sources, set reasoning in the profile's preset.                                                                               |
| Tell it the chat is fiction | On      | Starts each memory request by saying the chat is a collaborative story, so the model reads it as one.                                                                                                                                                                                                                                       |

## What Cairn keeps

| Setting                               | Default | What it does                                                                                                                                                                                                                                      |
| ------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Replace old messages with summaries   | On      | Cairn puts the summaries in the prompt and takes out the messages they cover. While Qvink Memory is still injecting its own block, Cairn waits, and the inspector says what it is waiting for. See [Coming from Qvink Memory](qvink-handover.md). |
| Track the world state                 | On      | Where the scene is, who is there, the weather, and each character's hair and outfit, placed just above your newest message. Waits while WTracker or WTrackerLite is loaded.                                                                       |
| Drop example dialogue once summarised | On      | Drops the card's example dialogue once summaries cover the early chat. Off leaves SillyTavern's own setting alone.                                                                                                                                |
| Hold lorebook entries                 | On      | Once a lorebook entry triggers, it stays in the prompt until the budget pushes it out, instead of dropping when a keyword misses. Off restores stock SillyTavern behaviour.                                                                       |

## Canon

| Setting       | Default | What it does                                                                                                                                                                                                                     |
| ------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Keep canon    | On      | Picks the few facts the whole story depends on (a death, a promise, a debt) and keeps them at the top of memory. The pick is redone as the story grows, starting from the canon so far, and reaches the prompt at the next step. |
| Canon entries | Auto    | How many canon facts to pick. **Auto** starts with 3 and grows slowly with the story's major moments (13 at about 46 messages, 22 at 100). Untick it to set the number yourself, from 1 to 40.                                   |

The card shows the open chat's canon, folded under a line that counts it: what the prompt
carries now, with pinned facts marked, and a newer pick when one is waiting for the next
step. Under Auto the line also says how many major moments it was sized from. **Rebuild canon** picks
it fresh from the whole story in one memory call and puts it in on your next message,
keeping your pins.

**Edit & pin…** opens the open chat's pinned facts, its current canon and the pick's
runners-up, each in a box with a pin. A pinned fact stays in canon whatever the pick
says, and takes one of the Canon entries first. An edit corrects a fact; the next pick
keeps your words unless the story changes them, but may still drop it. A runner-up can
be pinned, and edited once pinned. Unpinning hands a fact back to the pick. Your changes
go in on your next message.

## Advanced settings

Collapsed by default. The memory budget is the only part most people change, so it
is always open at the top; the rest are folds.

### Memory budget

A table of percentages with the tokens each one comes to at your context size. Every
row is a **limit**, not what a chat will use. Room that canon or one-line summaries
don't need goes to full summaries, and a long card or long messages leave less room
for memory. What a chat actually used is under **Last generation**. The table updates when you
switch connection profile and at each generation.

| Row                            | Default            | What it does                                                                                                                                                                                                                                                                      |
| ------------------------------ | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Max prompt                     | —                  | Your context size less the reply length, from SillyTavern. Read-only.                                                                                                                                                                                                             |
| Memory                         | 35% of the prompt  | The most of the prompt the memory block may take.                                                                                                                                                                                                                                 |
| Canon                          | 20% of memory      | The most of the memory block canon may take.                                                                                                                                                                                                                                      |
| One-line summaries             | 20% of summaries   | A bigger share covers more of the story's past, in less detail. A smaller share keeps more of the recent summaries at full length.                                                                                                                                                |
| Full summaries                 | the rest of memory | Read-only.                                                                                                                                                                                                                                                                        |
| Lorebook                       | 11% of the prompt  | The most the lorebook may take. What it frees goes to memory. Cairn writes it, as tokens, into SillyTavern's **World Info budget cap**, for every chat, and overwrites a hand edit there while Cairn is on. **0**, or turning Cairn off, gives SillyTavern its previous cap back. |
| Safety margin                  | 5%                 | Fixed. Room for what no estimate sees.                                                                                                                                                                                                                                            |
| Card, persona, recent messages | the rest           | Read-only. Everything else in the prompt.                                                                                                                                                                                                                                         |

Below the table, two message counts:

| Setting                      | Default | What it does                                                                                                                                                                     |
| ---------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Recent messages kept in full | 8       | How many of the newest messages stay in the prompt as they were written. It doesn't grow with your context: on a large context you can raise it, but it costs tokens every turn. |
| Messages per summary step    | 8       | How many messages build up before they are swapped for summaries. A bigger step means the prompt changes less often, so the cache stays warm longer.                             |

Changing **Recent messages kept in full** or **Messages per summary step** makes
Cairn rebuild its memory once.

### Memory prompts

The four prompts the memory model is sent. Each has **Reset to default**. An edit
that drops a required placeholder falls back to the default, and editing a prompt
doesn't rewrite memory that is already written.

| Prompt             | Placeholders                                                                                                                |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| Summary prompt     | `{{message}}` the message, `{{history}}` the summaries just before it.                                                      |
| Index prompt       | `{{summaries}}` the numbered list of up to fifteen summaries (required).                                                    |
| Canon prompt       | `{{index}}` the whole index (required), `{{slots}}` the number of canon entries.                                            |
| World state prompt | `{{state}}` the record so far and `{{messages}}` the new messages (both required), `{{earlier}}` the summaries before them. |

### Adopt this chat

For a chat started before Cairn. **Adopt this chat…** works through the chat from
its first message as if Cairn had been on all along, using Qvink's summaries where
they exist. **Redo from scratch…** summarises every message again and rebuilds the
index and canon from nothing, for an old chat you want redone on today's model.
Both make many memory-model calls, so Cairn tells you how many and asks first.
**Stop adopting** cancels a run in progress.

### Diagnostics

| Setting                     | Default | What it does                                                                                                     |
| --------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------- |
| Show last generation        | On      | Shows the **Last generation** inspector: what Cairn put in the prompt, from where, and how stable the prompt is. |
| Log each generation to disk | Off     | One file per chat at `user/files/cairn-<chat>-<id>.jsonl`, kept across sessions.                                 |
| Debug logging               | Off     | Verbose browser-console output. Only needed for bug reports.                                                     |

## Last generation

The folded panel under the settings. It shows what was injected and where it came
from, how stable the prompt is between turns, the canon currently in the prompt, and
on the **Writing** line, whether Cairn is writing the memory block or what it is
waiting for.

For the short version, open **Cairn: last turn** in the wand menu, or type `/cairn`. It
needs no setting and works with this panel switched off.
