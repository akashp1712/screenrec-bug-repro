import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { assertValid } from '../src/validate.js';
import { stripStepNumber, REPRO_SCHEMA, buildReproRequest, renderBugReproMarkdown, renderOnecueNote, reproduceBug, slugify, writeOnecueNote } from '../src/repro.js';
import { assertStrictSchema, fakeClient, tmp, tmpFile } from './helpers.js';

const demo = JSON.parse(await readFile(new URL('../fixtures/demo-repro-report.json', import.meta.url), 'utf8'));

test('schema is strict-mode compatible and the demo fixture matches it', () => {
  assertStrictSchema(assert, REPRO_SCHEMA);
  assertValid(REPRO_SCHEMA, demo);
});

test('request matches the video_read guide: server tool + input_video_reference', () => {
  const req = buildReproRequest({ fileId: 'file-abc123', context: 'Chrome, staging' });
  assert.equal(req.model, 'gpt-6.3-astra');
  assert.deepEqual(req.tools, [{ type: 'video_read', execution: 'server' }]);
  assert.deepEqual(req.input[0].content[0], { type: 'input_video_reference', execution: 'server', file_id: 'file-abc123' });
  assert.match(req.input[0].content[1].text, /Chrome, staging/);
  assert.equal(req.text.format.name, 'bug_repro');
  assert.throws(() => buildReproRequest({}), /needs a fileId/);
});

test('uploads the video, asks the model, validates, then deletes the upload', async () => {
  const p = await tmpFile('bug.mp4');
  const client = fakeClient(demo, { fileId: 'file-vid' });
  const report = await reproduceBug(p, { client });
  assert.equal(report.failing_timestamp, '00:14');
  assert.deepEqual(client.calls.upload, [p]);
  assert.equal(client.calls.create[0].input[0].content[0].file_id, 'file-vid');
  assert.deepEqual(client.calls.del, ['file-vid']);
  const kept = fakeClient(demo);
  await reproduceBug(p, { client: kept, keepFile: true });
  assert.deepEqual(kept.calls.del, []);
});

test('rejects non-video files and still deletes the upload when output is bad', async () => {
  await assert.rejects(reproduceBug('bug.gif', { client: fakeClient(demo) }), /Expected a .mp4/);
  const p = await tmpFile('bug.webm');
  const client = fakeClient({ title: 'x' });
  await assert.rejects(reproduceBug(p, { client }), /failed schema validation/);
  assert.equal(client.calls.del.length, 1);
});

test('BUG_REPRO.md has the failing moment, steps and an agent prompt', () => {
  const md = renderBugReproMarkdown(demo, { source: 'bug.mp4' });
  assert.match(md, /^# Bug repro: Applying a coupon resets the cart quantity to 1/);
  assert.match(md, /\| major \| high \| 00:14 \|/);
  assert.match(md, /## UI artifact eval \(54\/100 average\)/);
  assert.match(md, /\| State consistency \| 18 \| 🔴 fail \| 00:14 \|/);
  assert.ok(md.indexOf('UI artifact eval') < md.indexOf('## What breaks'));
  assert.match(md, /\*\*At 00:14:\*\*/);
  assert.match(md, /## Repro steps\n\n1\. Open \/cart/);
  assert.match(md, /## Prompt for your coding agent\n\n~~~text\n/);
  assert.match(renderBugReproMarkdown(demo, { demo: true }), /demo fixture, no API call/);
});

test('OneCue memory follows the .onecue/memories template', async () => {
  const dir = await tmp();
  const now = new Date(2026, 11, 12, 9, 5);
  const file = await writeOnecueNote(demo, { cwd: dir, source: 'bug.mp4', now });
  assert.equal(file, join(dir, '.onecue', 'memories', '2026-12-12-0905-open_loop-applying-a-coupon-resets-the-cart-quantity-to-1.md'));
  const note = await readFile(file, 'utf8');
  assert.match(note, /^---\nkind: open_loop\n/);
  assert.match(note, /source: screenrec-bug-repro/);
  assert.match(note, /## Why it mattered/);
  assert.match(note, /## Revisit when/);
  assert.deepEqual(await readdir(join(dir, '.onecue', 'memories')), [file.split('/').pop()]);
  assert.match(renderOnecueNote(demo, { source: 'x.mp4' }), /project: unknown/);
  assert.equal(slugify('  Hello, World!! '), 'hello-world');
  assert.equal(slugify('!!!'), 'bug');
});

test('strips step numbers the model adds itself', () => {
  assert.equal(stripStepNumber('1. Open /cart'), 'Open /cart');
  assert.equal(stripStepNumber('Step 2) Click Apply'), 'Click Apply');
  assert.equal(stripStepNumber('3: Wait'), 'Wait');
  assert.equal(stripStepNumber('Open 3 tabs'), 'Open 3 tabs');
  const md = renderBugReproMarkdown({ ...demo, repro_steps: ['1. Open /cart', '2. Click Apply'] });
  assert.match(md, /## Repro steps\n\n1\. Open \/cart\n2\. Click Apply/);
});

test('a clean recording renders as no failure observed', () => {
  const clean = { ...demo, severity: 'none', failing_timestamp: 'none', title: 'No bug observed: coupon applies cleanly' };
  assertValid(REPRO_SCHEMA, clean);
  const md = renderBugReproMarkdown(clean, { source: 'ok.mp4' });
  assert.match(md, /\*\*No failure observed\.\*\*/);
  assert.match(md, /\| none \| high \| none \|/);
});

test('live output must contain all 5 UI dimensions', async () => {
  const p = await tmpFile('bug.mp4');
  await assert.rejects(reproduceBug(p, { client: fakeClient({ ...demo, dimensions: demo.dimensions.slice(1) }) }), /Missing dimensions: visual_stability/);
  assert.match(buildReproRequest({ fileId: 'f' }).instructions, /state_consistency/);
});
