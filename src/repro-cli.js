import { readFile, writeFile } from 'node:fs/promises';
import { basename, relative, resolve } from 'node:path';
import { parseArgs } from './args.js';
import { DEFAULT_MODEL } from './client.js';
import { getClient } from './io.js';
import { REPRO_SCHEMA, renderBugReproMarkdown, reproduceBug, writeOnecueNote } from './repro.js';
import { assertValid } from './validate.js';

const FIXTURE = new URL('../fixtures/demo-repro-report.json', import.meta.url);

export function reproHelp(cmd) {
  return [
    'Usage: ' + cmd + ' <bug.mp4|bug.mov|bug.webm> [options]',
    '',
    'Watches a screen recording of a UI bug with gpt-6.3-astra (video_read) and writes',
    'BUG_REPRO.md: the exact failing timestamp, what was clicked, expected vs actual, and repro steps.',
    '',
    'Options:',
    '      --context <text>      Anything the recording does not show (branch, account, browser)',
    '  -o, --out <file>          Where to write the report (default: BUG_REPRO.md)',
    '      --onecue              Also save an open-loop memory in .onecue/memories/ for the next coding agent',
    '  -f, --format <md|json>    What to print to stdout (default: md)',
    '  -q, --quiet               Do not print the report',
    '      --keep-file           Keep the uploaded video instead of deleting it',
    '      --model <id>          Model (default: ' + DEFAULT_MODEL + ')',
    '      --demo, --dry-run     Show a sample report without an API key (writes files only with --out/--onecue)',
    '  -h, --help                Show help',
    '',
    'Needs OPENAI_API_KEY in the environment (except --demo).',
  ].join('\n');
}

export async function runRepro(argv, io) {
  const args = parseArgs(argv, {
    boolean: ['demo', 'dry-run', 'onecue', 'keep-file', 'quiet', 'help'],
    alias: { h: 'help', f: 'format', o: 'out', q: 'quiet' },
  });
  if (args.help || !argv.length) { io.out(reproHelp(io.cmd) + '\n'); return 0; }
  const format = args.format || 'md';
  if (!['md', 'json'].includes(format)) throw new Error('--format must be md or json');

  const demo = args.demo || args['dry-run'];
  const model = args.model || DEFAULT_MODEL;
  let report;
  let source;
  if (demo) {
    report = assertValid(REPRO_SCHEMA, JSON.parse(await readFile(FIXTURE, 'utf8')), 'Demo fixture');
    source = 'demo/checkout-coupon-bug.mp4';
  } else {
    const file = args._[0];
    if (!file) throw new Error('Missing video file. Usage: ' + io.cmd + ' <bug.mp4> (or --demo)');
    io.err('Watching ' + basename(file) + ' with ' + model + '...\n');
    report = await reproduceBug(resolve(io.cwd, file), {
      client: getClient(io),
      context: args.context,
      model,
      keepFile: args['keep-file'],
    });
    source = basename(file);
  }

  const md = renderBugReproMarkdown(report, { source, model, demo });
  const outPath = args.out || (demo ? null : 'BUG_REPRO.md');
  if (outPath) {
    await writeFile(resolve(io.cwd, outPath), md + '\n');
    io.err('Wrote ' + outPath + '\n');
  }
  if (args.onecue) {
    const note = await writeOnecueNote(report, { cwd: io.cwd, source, reportPath: outPath || 'BUG_REPRO.md' });
    io.err('Wrote ' + relative(io.cwd, note) + '\n');
  }
  if (!args.quiet) io.out((format === 'json' ? JSON.stringify(report, null, 2) : md) + '\n');
  return 0;
}
