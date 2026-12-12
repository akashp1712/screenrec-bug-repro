# screenrec-bug-repro

**Stop writing bug reports. Record the bug, and your coding agent gets the repro.**

Drop in a screen recording of a UI bug. `gpt-6.3-astra` watches it with its native `video_read` tool, finds the exact second things break, lists what was clicked and typed, and writes a `BUG_REPRO.md` with expected vs actual behaviour, repro steps and a ready-to-paste prompt for Claude Code, Cursor or Codex.

~~~bash
npx github:akashp1712/screenrec-bug-repro --demo
~~~

The demo prints a sample report, with no API key and no credits spent.

## Quickstart

~~~bash
export OPENAI_API_KEY=sk-...

npx github:akashp1712/screenrec-bug-repro bug.mp4
npx github:akashp1712/screenrec-bug-repro bug.mov --context "Staging, Chrome, logged in as a free user" --onecue
~~~

That writes `BUG_REPRO.md` in the current folder. Then tell your agent: *"Read BUG_REPRO.md and fix it."*

## Example output

# Bug repro: Applying a coupon resets the cart quantity to 1

| Severity | Confidence | Breaks at |
|---|---|---|
| major | high | 00:14 |

**At 00:14:** Right after 'Apply' is clicked, the quantity stepper for 'Wireless Earbuds' jumps from 3 to 1 and the subtotal drops from ₹4,497 to ₹1,499 while a toast says 'SAVE10 applied'.

**Expected:** Quantity stays at 3 and 10% comes off ₹4,497 (total ₹4,047).
**Actual:** Quantity resets to 1 and 10% comes off ₹1,499 (total ₹1,349).

## Repro steps

1. Open /cart with one 'Wireless Earbuds' item.
2. Increase the quantity to 3 with the '+' stepper.
3. Click 'Have a coupon?' and type SAVE10.
4. Click 'Apply'.
5. Watch the quantity reset to 1 and the subtotal drop.

## Prompt for your coding agent

On /cart, applying coupon SAVE10 after changing an item's quantity from 1 to 3 resets the
quantity to 1 (00:14 in the recording). Find where the coupon apply response updates cart
state, merge the discount without overwriting line-item quantities, and add a test ...

## Hand it to your next coding agent

`--onecue` also saves the bug as an open-loop memory in `.onecue/memories/YYYY-MM-DD-HHMM-open_loop-<slug>.md` (the [OneCue](https://onecue.sh) format), so Claude Code, Cursor, Codex or Devin pick it up the next time they touch that area.

## Use it as an agent skill

The repo ships a [`SKILL.md`](SKILL.md), so your coding agent can run it on its own when you hand it a recording:

~~~bash
npx skills add akashp1712/screenrec-bug-repro
~~~

Or copy `SKILL.md` to `.claude/skills/screenrec-bug-repro/SKILL.md` (Claude Code) or `.agents/skills/screenrec-bug-repro/SKILL.md`.

## Options

| Flag | What it does |
|---|---|
| `--context <text>` | Anything the video doesn't show: branch, account, browser |
| `-o, --out <file>` | Report path (default `BUG_REPRO.md`) |
| `--onecue` | Also save a OneCue open-loop memory |
| `-f, --format md\|json` | What to print to stdout |
| `-q, --quiet` | Don't print the report |
| `--keep-file` | Don't delete the uploaded video |
| `--model <id>` | Defaults to `gpt-6.3-astra` (currently the only model with video understanding) |
| `--demo`, `--dry-run` | Sample output, no key needed |

Supported formats: `.mp4`, `.mov`, `.webm`. Narrate while you record ("now I click Apply…") and the model uses that too.

## How it works

1. The recording is uploaded with the Files API (`purpose: user_data`).
2. The Responses API call enables the native [`video_read` tool](https://developers.openai.com/api/docs/guides/tools-video-understanding) (`execution: "server"`) and passes an `input_video_reference` to the file. `gpt-6.3-astra` inspects the video on its own, rereading short ranges at a higher frame rate around the moment the UI breaks.
3. The answer comes back in a strict JSON schema, gets validated locally, and is written as `BUG_REPRO.md`. The uploaded video is deleted afterwards unless you pass `--keep-file`.

## Also see

- [astra-voice-eval](https://github.com/akashp1712/astra-voice-eval): audio-native eval for voice-agent calls
- [astra-av](https://github.com/akashp1712/astra-av): both tools in one CLI and agent skill

## Development

~~~bash
git clone https://github.com/akashp1712/screenrec-bug-repro
cd screenrec-bug-repro
npm test        # node --test, zero dependencies
npm run demo
~~~

Requires Node.js 20 or newer. No runtime dependencies: built-in `fetch`, `FormData` and `node:test`.

## License

MIT © Akash Panchal
