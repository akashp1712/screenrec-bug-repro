// Video-native UI bug reproduction with gpt-6.3-astra (Responses API, video_read tool).
import { mkdir, writeFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { DEFAULT_MODEL, jsonSchemaFormat, parseJsonOutput } from './client.js';
import { TIMESTAMP_OR_NONE_PATTERN, TIMESTAMP_PATTERN } from './time.js';
import { UI_DIMENSIONS, dimensionItemSchema, dimensionsInstruction, normalizeDimensions, overallScore, renderScorecard } from './dimensions.js';
import { assertValid } from './validate.js';

export const VIDEO_EXTENSIONS = ['.mp4', '.mov', '.webm'];

const ts = { type: 'string', pattern: TIMESTAMP_PATTERN, description: 'MM:SS from the start of the video' };
const str = { type: 'string' };

const action = {
  type: 'object',
  additionalProperties: false,
  required: ['at', 'action', 'target'],
  properties: {
    at: ts,
    action: { type: 'string', enum: ['click', 'type', 'scroll', 'navigate', 'hover', 'drag', 'key', 'wait', 'other'] },
    target: { type: 'string', description: 'What was acted on, with visible labels quoted' },
  },
};

export const REPRO_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'title', 'severity', 'confidence', 'dimensions', 'failing_timestamp', 'failure_moment', 'user_actions',
    'expected_behavior', 'actual_behavior', 'repro_steps', 'on_screen_clues', 'suspected_area', 'next_agent_prompt',
  ],
  properties: {
    title: str,
    severity: { type: 'string', enum: ['blocker', 'major', 'minor', 'cosmetic', 'none'] },
    confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
    dimensions: {
      type: 'array',
      items: dimensionItemSchema(UI_DIMENSIONS, {
        timestamp: { type: 'string', pattern: TIMESTAMP_OR_NONE_PATTERN, description: 'MM:SS of the key moment, or none' },
      }),
    },
    failing_timestamp: { type: 'string', pattern: TIMESTAMP_OR_NONE_PATTERN, description: 'MM:SS where the UI goes wrong, or none if no bug is visible' },
    failure_moment: { type: 'string', description: 'What is on screen at the exact moment the UI goes wrong' },
    user_actions: { type: 'array', items: action },
    expected_behavior: str,
    actual_behavior: str,
    repro_steps: { type: 'array', items: str },
    on_screen_clues: { type: 'array', items: str, description: 'Verbatim error text, toasts, URLs, console or network lines' },
    suspected_area: str,
    next_agent_prompt: { type: 'string', description: 'Self-contained instruction for a coding agent to reproduce and fix the bug' },
  },
};

export const REPRO_INSTRUCTIONS = [
  'You are a senior QA engineer watching a screen recording of a UI bug.',
  'Use video_read to inspect the recording. Re-read short ranges at a higher frame rate around the moment things go wrong.',
  'List every user action (click, type, scroll, navigation) with its timestamp.',
  'Find the exact moment the UI diverges from what it should do, and describe what is on screen then.',
  'State expected vs actual behaviour and write minimal repro steps a developer can follow, one action per step, without numbering them.',
  'Copy on-screen clues verbatim: error messages, toasts, URLs, console text, status codes. Use narration or audio if present.',
  'Do not guess at code you cannot see. suspected_area names the UI flow or component.',
  'next_agent_prompt is a self-contained instruction for a coding agent (Claude Code, Cursor, Codex) to reproduce, fix and test the bug.',
  'If the recording shows no bug, say so in the title, set severity and failing_timestamp to none, and leave repro_steps describing the flow that worked.',
  dimensionsInstruction(UI_DIMENSIONS),
  'Use MM:SS timestamps from the start of the video.',
].join('\n');

export function buildReproRequest({ fileId, context, model = DEFAULT_MODEL }) {
  if (!fileId) throw new Error('buildReproRequest needs a fileId');
  let text = 'Watch this screen recording of a UI bug and produce a bug reproduction report.';
  if (context) text += '\nContext from the reporter: ' + context;
  return {
    model,
    instructions: REPRO_INSTRUCTIONS,
    tools: [{ type: 'video_read', execution: 'server' }],
    input: [{
      role: 'user',
      content: [
        { type: 'input_video_reference', execution: 'server', file_id: fileId },
        { type: 'input_text', text },
      ],
    }],
    text: jsonSchemaFormat('bug_repro', REPRO_SCHEMA),
  };
}

export async function reproduceBug(filePath, { client, context, model = DEFAULT_MODEL, keepFile = false } = {}) {
  if (!client) throw new Error('reproduceBug needs a client');
  const ext = extname(filePath).toLowerCase();
  if (!VIDEO_EXTENSIONS.includes(ext)) throw new Error('Expected a ' + VIDEO_EXTENSIONS.join('/') + ' recording, got ' + basename(filePath));
  let fileId;
  try {
    fileId = (await client.uploadFile(filePath)).id;
    const response = await client.createResponse(buildReproRequest({ fileId, context, model }));
    const report = assertValid(REPRO_SCHEMA, parseJsonOutput(response), 'Bug repro');
    report.dimensions = normalizeDimensions(report.dimensions, UI_DIMENSIONS);
    return report;
  } finally {
    if (fileId && !keepFile) await client.deleteFile(fileId).catch(() => {});
  }
}

export function renderBugReproMarkdown(report, { source = 'recording', model = DEFAULT_MODEL, demo = false } = {}) {
  const lines = ['# Bug repro: ' + report.title, ''];
  lines.push('> Generated from `' + source + '` by ' + model + (demo ? ' (demo fixture, no API call)' : '') + '. Verify the steps before you trust them.', '');
  lines.push('| Severity | Confidence | Breaks at |', '|---|---|---|', '| ' + report.severity + ' | ' + report.confidence + ' | ' + report.failing_timestamp + ' |', '');
  lines.push('## UI artifact eval (' + overallScore(report.dimensions) + '/100 average)', '');
  lines.push(renderScorecard(report.dimensions, [['At', (d) => d.timestamp]]), '');
  lines.push('## What breaks', '');
  lines.push((report.failing_timestamp === 'none' ? '**No failure observed.** ' : '**At ' + report.failing_timestamp + ':** ') + report.failure_moment, '');
  lines.push('**Expected:** ' + report.expected_behavior, '');
  lines.push('**Actual:** ' + report.actual_behavior, '');
  lines.push('## Repro steps', '');
  report.repro_steps.forEach((s, i) => lines.push(i + 1 + '. ' + stripStepNumber(s)));
  lines.push('');
  if (report.user_actions.length) {
    lines.push('## What the user did', '', '| Time | Action | Target |', '|---|---|---|');
    for (const a of report.user_actions) lines.push('| ' + a.at + ' | ' + a.action + ' | ' + a.target.replace(/\|/g, '\\|') + ' |');
    lines.push('');
  }
  if (report.on_screen_clues.length) {
    lines.push('## On-screen clues', '');
    for (const c of report.on_screen_clues) lines.push('- ' + c);
    lines.push('');
  }
  lines.push('## Suspected area', '', report.suspected_area, '');
  lines.push('## Prompt for your coding agent', '', '~~~text', report.next_agent_prompt, '~~~');
  return lines.join('\n');
}

// Models often number the steps themselves. We number them, so strip any prefix.
export function stripStepNumber(s) {
  return String(s).replace(/^\s*(?:step\s*)?\d+\s*[.):-]\s*/i, '').trim();
}

export function slugify(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'bug';
}

function stamp(d) {
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
}

// One OneCue memory per bug: .onecue/memories/YYYY-MM-DD-HHMM-open_loop-<slug>.md
export function renderOnecueNote(report, { source, project, now = new Date(), reportPath = 'BUG_REPRO.md' } = {}) {
  return [
    '---',
    'kind: open_loop',
    'project: ' + (project || 'unknown'),
    'captured_at: ' + now.toISOString(),
    'source: screenrec-bug-repro',
    'tags: [bug, ui, ' + report.severity + ']',
    '---',
    '',
    '# Open bug: ' + report.title,
    '',
    'Seen in `' + source + '` at ' + report.failing_timestamp + '. ' + report.actual_behavior + ' Expected: ' + report.expected_behavior,
    '',
    '## Why it mattered',
    '',
    'Reproduced from a screen recording (confidence: ' + report.confidence + '). Steps: ' + report.repro_steps.map((s, i) => i + 1 + ') ' + stripStepNumber(s)).join(' ') + ' Full report: ' + reportPath + '.',
    '',
    '## Revisit when',
    '',
    'Working on ' + report.suspected_area.replace(/\.$/, '') + ', or once the fix lands (then update or delete this memory).',
    '',
  ].join('\n');
}

export async function writeOnecueNote(report, { cwd, source, now = new Date(), reportPath } = {}) {
  const dir = join(cwd, '.onecue', 'memories');
  await mkdir(dir, { recursive: true });
  const file = join(dir, stamp(now) + '-open_loop-' + slugify(report.title) + '.md');
  await writeFile(file, renderOnecueNote(report, { source, project: basename(cwd), now, reportPath }));
  return file;
}
