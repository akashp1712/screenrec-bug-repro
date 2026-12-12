---
name: screenrec-bug-repro
description: Turns a screen recording of a UI bug (.mp4, .mov, .webm) into BUG_REPRO.md, with the exact failing timestamp, user actions, expected vs actual behaviour and repro steps, using gpt-6.3-astra video understanding. Use when the user shares a bug video or screen recording, or says "here's a recording of the bug" or "repro this from the video". Needs OPENAI_API_KEY.
license: MIT
metadata:
  author: akashp1712
  version: "0.1.0"
---

# screenrec-bug-repro

Turn a bug video into a reproducible bug report, then fix it.

## When to use

- The user gives you a screen recording (`.mp4`, `.mov`, `.webm`) of a UI bug.
- A bug report links a video instead of steps.

Do not use it for screenshots or logs. Read those directly.

## Steps

1. Check that `OPENAI_API_KEY` is set. If it isn't, ask the user to set it. Never print or write the key.
2. Run:

   ~~~bash
   npx -y github:akashp1712/screenrec-bug-repro <path-to-video> --context "<branch, page, account, browser if known>" --onecue
   ~~~

   This writes `BUG_REPRO.md` and a OneCue open-loop memory in `.onecue/memories/`.
3. Read `BUG_REPRO.md`. Start from "Prompt for your coding agent" and the repro steps.
4. Reproduce the bug yourself (test, script, or browser) before changing code. The report comes from a model watching a video, so treat it as evidence, not truth.
5. Fix it, add a test that covers the repro steps, and update or delete the OneCue memory once the fix lands.

## Notes

- Every report scores 6 UI dimensions 0-100 (pass >= 80, warn 50-79, fail < 50): visual_stability, interaction_responsiveness, state_consistency, error_handling, flow_completion, ai_slop (design craft: generic AI-generated UI tells). Gate one with --min-dimension id=n (exit 2 when below). A clean recording returns severity none.
- The video is uploaded to OpenAI (Files API) and deleted after the run. Don't use it on recordings with secrets on screen unless the user agrees.
- `--demo` shows sample output without an API key.
