#!/usr/bin/env node
import { defaultIo } from '../src/io.js';
import { runRepro } from '../src/repro-cli.js';

const argv = process.argv.slice(2);
if (argv[0] === '--version' || argv[0] === '-v') {
  console.log('0.1.0');
} else {
  runRepro(argv, defaultIo('screenrec-bug-repro')).then(
    (code) => { process.exitCode = code; },
    (err) => { console.error('screenrec-bug-repro: ' + err.message); process.exitCode = 1; },
  );
}
