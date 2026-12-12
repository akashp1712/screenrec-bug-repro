import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { runRepro } from '../src/repro-cli.js';
import { fakeClient, tmp } from './helpers.js';

export function captureIo(cwd, extra = {}) {
  const io = { cmd: 'test', cwd, env: {}, stdout: '', stderr: '', ...extra };
  io.out = (s) => { io.stdout += s; };
  io.err = (s) => { io.stderr += s; };
  return io;
}

test('repro --demo prints BUG_REPRO markdown and writes nothing by default', async () => {
  const dir = await tmp();
  const io = captureIo(dir);
  assert.equal(await runRepro(['--demo'], io), 0);
  assert.match(io.stdout, /# Bug repro: Applying a coupon resets the cart quantity to 1/);
  assert.deepEqual(await readdir(dir), []);
});

test('repro --demo --out --onecue writes BUG_REPRO.md and a OneCue memory', async () => {
  const dir = await tmp();
  const io = captureIo(dir);
  assert.equal(await runRepro(['--demo', '--out', 'BUG_REPRO.md', '--onecue', '-q'], io), 0);
  assert.equal(io.stdout, '');
  assert.match(await readFile(join(dir, 'BUG_REPRO.md'), 'utf8'), /## Repro steps/);
  const mem = await readdir(join(dir, '.onecue', 'memories'));
  assert.equal(mem.length, 1);
  assert.match(mem[0], /open_loop-applying-a-coupon/);
});

test('repro runs end to end with an injected client and defaults to BUG_REPRO.md', async () => {
  const dir = await tmp();
  await writeFile(join(dir, 'bug.mov'), 'moov');
  const demo = JSON.parse(await readFile(new URL('../fixtures/demo-repro-report.json', import.meta.url), 'utf8'));
  const client = fakeClient(demo);
  const io = captureIo(dir, { client });
  assert.equal(await runRepro(['bug.mov', '-f', 'json'], io), 0);
  assert.equal(JSON.parse(io.stdout).failing_timestamp, '00:14');
  assert.match(await readFile(join(dir, 'BUG_REPRO.md'), 'utf8'), /Generated from `bug.mov` by gpt-6.3-astra/);
  assert.deepEqual(client.calls.create[0].tools, [{ type: 'video_read', execution: 'server' }]);
  await assert.rejects(runRepro(['--format', 'md'], captureIo(dir)), /Missing video file/);
});

test('the bin runs --demo with exit code 0', async () => {
  const bin = fileURLToPath(new URL('../bin/screenrec-bug-repro.js', import.meta.url));
  const { stdout } = await promisify(execFile)(process.execPath, [bin, ...["--demo"]], { env: { PATH: process.env.PATH } });
  assert.match(stdout, /Prompt for your coding agent/);
});

test('repro --min-dimension exits 2; JSON includes all 6 UI dimensions', async () => {
  const io = captureIo(await tmp());
  assert.equal(await runRepro(['--demo', '-f', 'json', '--min-dimension', 'state_consistency=80'], io), 2);
  assert.deepEqual(JSON.parse(io.stdout).dimensions.map((d) => d.id), ['visual_stability', 'interaction_responsiveness', 'state_consistency', 'error_handling', 'flow_completion', 'ai_slop']);
  assert.match(io.stderr, /state_consistency scored 18 \(min 80\)/);
  assert.equal(await runRepro(['--demo', '-q', '--min-dimension', 'visual_stability=90'], captureIo(await tmp())), 0);
});

test('repro on a clean recording skips the OneCue memory', async () => {
  const dir = await tmp();
  await writeFile(join(dir, 'ok.mp4'), 'moov');
  const demo = JSON.parse(await readFile(new URL('../fixtures/demo-repro-report.json', import.meta.url), 'utf8'));
  const clean = { ...demo, severity: 'none', failing_timestamp: 'none', title: 'No bug observed' };
  const io = captureIo(dir, { client: fakeClient(clean) });
  assert.equal(await runRepro(['ok.mp4', '--onecue', '-q'], io), 0);
  assert.match(io.stderr, /No bug observed, so no OneCue memory was written/);
  assert.deepEqual((await readdir(dir)).sort(), ['BUG_REPRO.md', 'ok.mp4']);
});
