<div align="center">

<h1>screenrec-bug-repro</h1>

<p><b>Stop writing bug reports. Record the bug and your coding agent gets the repro.</b></p>

<p>
  <img alt="Node 20+" src="https://img.shields.io/badge/node-%E2%89%A520-3c873a?style=flat-square">
  <img alt="Zero dependencies" src="https://img.shields.io/badge/dependencies-0-2dd4bf?style=flat-square">
  <img alt="MIT License" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
  <img alt="Powered by GPT-6.3 Astra" src="https://img.shields.io/badge/powered%20by-GPT--6.3%20Astra-a78bfa?style=flat-square">
</p>

<p><a href="#try-it-in-10-seconds">Try it</a> · <a href="#think-in-evals">Think in evals</a> · <a href="#how-it-works">How it works</a> · <a href="#sample-output">Sample output</a> · <a href="#use-it-with-your-coding-agent">Agent skill</a> · <a href="#cli-reference">CLI reference</a></p>

</div>

Drop in a screen recording of a UI bug. `gpt-6.3-astra` watches it with its native `video_read` tool, finds the exact second things break, lists what was clicked and typed, and writes a `BUG_REPRO.md` with expected vs actual, repro steps and a ready-to-paste prompt for Claude Code, Cursor or Codex. The next agent starts from evidence instead of "it's broken on checkout".

## Try it in 10 seconds

No API key, no credits. This prints a bundled sample report:

~~~bash
npx github:akashp1712/screenrec-bug-repro --demo
~~~

Then run it on a real recording:

~~~bash
export OPENAI_API_KEY=sk-...
npx github:akashp1712/screenrec-bug-repro bug.mp4 --onecue
~~~

That writes `BUG_REPRO.md` (and a [OneCue](https://onecue.sh) memory) in the current folder. Tell your agent: *"Read BUG_REPRO.md and fix it."*

## Think in evals

![How to think in evals: level 1 vibes, level 2 text-only evals, level 3 multimodal dimension evals from raw artifact to dimensions, thresholds, timestamped evidence and a CI gate](assets/eval-mental-model.png)

Checking one run by hand tells you it worked once. Grading DOM text or logs misses flicker, frozen spinners and visual slop, because none of that is in the text. A useful eval has four parts: a named dimension, the real artifact, a threshold, and a gate that fails the build.

![The 6 UI eval dimensions: visual_stability, interaction_responsiveness, state_consistency, error_handling, flow_completion and ai_slop, each with what fails and whether it needs video frames](assets/eval-dimensions.png)

Each report scores six named dimensions, including `ai_slop`, which catches output that is technically correct but reads as generic AI. Scores run 0–100: pass at 80 and above, warn at 50–79, fail below 50. Every score comes with a timestamped line of evidence, so you can check the model's claim against the recording yourself.

## How it works

![Architecture: screen recording to Files API upload, to gpt-6.3-astra with the video_read tool, to a strict schema check, to BUG_REPRO.md and a OneCue memory](assets/architecture.png)

1. The recording is uploaded with the Files API (`purpose: user_data`).
2. The Responses API call turns on the [`video_read` tool](https://developers.openai.com/api/docs/guides/tools-video-understanding) (`execution: "server"`) with an `input_video_reference`. The model chooses what to watch and rereads short ranges at a higher frame rate around the failure.
3. The answer comes back in a strict JSON schema, is validated again locally, and is written as `BUG_REPRO.md`. The uploaded video is deleted afterwards.

## Sample output

This is the real `--demo` output, abridged. The bug: a coupon resets the cart quantity.

> | Severity | Confidence | Breaks at |
> |---|---|---|
> | major | high | 00:14 |
>
> ## UI artifact eval (57/100 average)
>
> | Dimension | Score | Status | At | Evidence |
> |---|--:|---|---|---|
> | Visual stability | 92 | 🟢 pass | none | No layout shift or flicker during the flow |
> | Interaction responsiveness | 84 | 🟢 pass | 00:13 | Apply shows feedback within about 300 ms |
> | State consistency | 18 | 🔴 fail | 00:14 | Quantity jumps from 3 to 1 and the subtotal drops after Apply |
> | Error handling | 40 | 🔴 fail | 00:14 | Toast says 'SAVE10 applied' while the cart is silently corrupted |
> | Flow completion | 35 | 🔴 fail | 00:18 | The user cannot check out 3 items with the coupon |
> | Design craft (anti-slop) | 74 | 🟡 warn | 00:13 | Generic sparkle icon and filler toast copy 'Woohoo! Savings unlocked ✨' |
>
> ## What breaks
>
> **At 00:14:** Right after 'Apply' is clicked, the quantity stepper for 'Wireless Earbuds' jumps from 3 to 1 and the subtotal drops from ₹4,497 to ₹1,499 while a toast says 'SAVE10 applied'.
>
> **Expected:** Quantity stays at 3 and 10% comes off ₹4,497 (total ₹4,047).
>
> **Actual:** Quantity resets to 1 and 10% comes off ₹1,499 (total ₹1,349).
>
> ## Repro steps
>
> 1. Open /cart with one 'Wireless Earbuds' item.
> 2. Increase the quantity to 3 with the '+' stepper.
> 3. Click 'Have a coupon?' and type SAVE10.
> 4. Click 'Apply'.
> 5. Watch the quantity reset to 1 and the subtotal drop.
>
> *…plus what the user did, on-screen clues, the suspected area and a prompt for your coding agent.*

<details>
<summary>Full demo output</summary>

```markdown
# Bug repro: Applying a coupon resets the cart quantity to 1

> Generated from `demo/checkout-coupon-bug.mp4` by gpt-6.3-astra (demo fixture, no API call). Verify the steps before you trust them.

| Severity | Confidence | Breaks at |
|---|---|---|
| major | high | 00:14 |

## UI artifact eval (57/100 average)

| Dimension | Score | Status | At | Evidence |
|---|--:|---|---|---|
| Visual stability | 92 | 🟢 pass | none | No layout shift or flicker during the flow |
| Interaction responsiveness | 84 | 🟢 pass | 00:13 | Apply shows feedback within about 300 ms |
| State consistency | 18 | 🔴 fail | 00:14 | Quantity jumps from 3 to 1 and the subtotal drops after Apply |
| Error handling | 40 | 🔴 fail | 00:14 | Toast says 'SAVE10 applied' while the cart is silently corrupted |
| Flow completion | 35 | 🔴 fail | 00:18 | The user cannot check out 3 items with the coupon |
| Design craft (anti-slop) | 74 | 🟡 warn | 00:13 | Generic sparkle icon and filler toast copy 'Woohoo! Savings unlocked ✨' |

## What breaks

**At 00:14:** Right after 'Apply' is clicked, the quantity stepper for 'Wireless Earbuds' jumps from 3 to 1 and the subtotal drops from ₹4,497 to ₹1,499 while a toast says 'SAVE10 applied'.

**Expected:** Quantity stays at 3 and 10% comes off ₹4,497 (total ₹4,047).

**Actual:** Quantity resets to 1 and 10% comes off ₹1,499 (total ₹1,349).

## Repro steps

1. Open /cart with one 'Wireless Earbuds' item.
2. Increase the quantity to 3 with the '+' stepper.
3. Click 'Have a coupon?' and type SAVE10.
4. Click 'Apply'.
5. Watch the quantity reset to 1 and the subtotal drop.

## What the user did

| Time | Action | Target |
|---|---|---|
| 00:02 | click | '+' on the Wireless Earbuds quantity stepper, twice (1 → 3) |
| 00:06 | click | 'Have a coupon?' link |
| 00:09 | type | Coupon input: SAVE10 |
| 00:13 | click | 'Apply' button |
| 00:18 | scroll | Order summary |

## On-screen clues

- Toast: "SAVE10 applied"
- URL: localhost:3000/cart
- DevTools network row: POST /api/cart/coupon 200

## Suspected area

Coupon apply flow on the cart page: cart state looks replaced by the coupon response instead of merged, and that response carries the old quantity.

## Prompt for your coding agent

~~~text
On /cart, applying coupon SAVE10 after changing an item's quantity from 1 to 3 resets the quantity to 1 (00:14 in the recording). Find where the coupon apply response updates cart state, merge the discount without overwriting line-item quantities (or make the API return current quantities), and add a test that changes quantity, applies a coupon, and asserts quantity 3 and total ₹4,047.
~~~
```

</details>

## Eval dimensions

Every report also scores the recording as a UI artifact on six dimensions. Each is scored 0–100 (pass ≥ 80, warn 50–79, fail < 50) with one line of evidence, so you can compare runs and gate releases on any of them. A clean recording comes back as "no failure observed" with high scores, so it doubles as a UI regression check.

| Dimension | What it checks |
|---|---|
| `visual_stability` | Layout shift, flicker, broken rendering, clipped elements |
| `interaction_responsiveness` | Click-to-feedback latency, frozen spinners, dead buttons |
| `state_consistency` | Totals, badges, forms and UI state after each action |
| `error_handling` | Clear vs confusing or silent errors, and recovery paths |
| `flow_completion` | Whether the flow finished cleanly without friction |
| `ai_slop` | Design craft (anti-slop): intentional product craft vs generic AI-generated UI (cookie-cutter gradients, sparkle icons, filler copy, off-grid spacing) |

~~~bash
screenrec-bug-repro checkout.mp4 --min-dimension state_consistency=80   # exit code 2 if lower
~~~

## Hand it to the next agent

`--onecue` also saves the bug as an open-loop memory in `.onecue/memories/YYYY-MM-DD-HHMM-open_loop-<slug>.md` ([OneCue](https://onecue.sh) format). Claude Code, Cursor, Codex or Devin pick it up the next time they touch that area, even in a fresh session.

## Use it with your coding agent

The repo ships a [`SKILL.md`](SKILL.md), so your agent knows when to run this and what to do with the result. Two steps.

**1. Install the skill** (pick your agent)

| Agent | Run in your project root |
|---|---|
| Claude Code | `mkdir -p .claude/skills/screenrec-bug-repro && curl -fsSL https://raw.githubusercontent.com/akashp1712/screenrec-bug-repro/main/SKILL.md -o .claude/skills/screenrec-bug-repro/SKILL.md` |
| Codex and other `.agents` readers | `mkdir -p .agents/skills/screenrec-bug-repro && curl -fsSL https://raw.githubusercontent.com/akashp1712/screenrec-bug-repro/main/SKILL.md -o .agents/skills/screenrec-bug-repro/SKILL.md` |
| Cursor or anything else | Paste the contents of [`SKILL.md`](SKILL.md) into a project rule or your custom instructions |

**2. Set your key and ask**

~~~bash
export OPENAI_API_KEY=sk-...
~~~

> *"Here's bug.mp4. Reproduce it, fix it, and add a test."*

Your agent runs the tool, reads `BUG_REPRO.md`, reproduces the bug itself before touching code, then fixes it and updates the OneCue note.

## CLI reference

~~~text
screenrec-bug-repro <bug.mp4|bug.mov|bug.webm> [options]
~~~

| Flag | Default | What it does |
|---|---|---|
| `--context <text>` | none | What the video doesn't show: branch, account, browser |
| `-o, --out <file>` | `BUG_REPRO.md` | Where to write the report |
| `--onecue` | off | Also save a OneCue open-loop memory |
| `-f, --format <md\|json>` | `md` | What to print to stdout |
| `-q, --quiet` | off | Don't print the report |
| `--min-dimension <id=n,...>` | off | Exit code 2 when a UI dimension scores below n |
| `--keep-file` | off | Keep the uploaded video |
| `--model <id>` | `gpt-6.3-astra` | Model to use (the only one with video understanding today) |
| `--demo`, `--dry-run` | off | Sample report, no key needed (writes files only with `--out` or `--onecue`) |

Formats: `.mp4`, `.mov`, `.webm`. Narrate while you record ("now I click Apply…") and the model uses that too. The recording is uploaded to OpenAI, so don't use it on videos with secrets on screen.

## More from this set

- [**astra-voice-eval**](https://github.com/akashp1712/astra-voice-eval): Hear what your transcript hides: talk-overs, dead air, tone
- [**astra-av**](https://github.com/akashp1712/astra-av): Both tools in one CLI and skill

## Development

~~~bash
git clone https://github.com/akashp1712/screenrec-bug-repro
cd screenrec-bug-repro
npm test         # node --test, zero dependencies
npm run demo
~~~

Node.js 20 or newer. No runtime dependencies: built-in `fetch`, `FormData` and `node:test`.

## License

MIT © [Akash Panchal](https://akashpanchal.com)
