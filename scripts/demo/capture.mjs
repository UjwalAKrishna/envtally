// Runs the built CLI on examples/ and writes website/demo-data.json.
// All terminal output in the demo comes from these runs and from files in examples/.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { runCommand, writeDemoData } from './capture-helpers.mjs';

const fromRepo = (path) => fileURLToPath(new URL(`../../${path}`, import.meta.url));

async function envtally(example, args, expectedCode) {
  const result = await runCommand(process.execPath, [fromRepo('dist/cli.js'), ...args], {
    cwd: fromRepo(`examples/${example}`),
  });
  if (result.code !== expectedCode) {
    throw new Error(`Expected exit code ${expectedCode} on ${example}, got ${result.code}\n${result.output}`);
  }
  return result;
}

const drifted = await envtally('drifted', ['--env', 'local.env'], 1);
const json = await envtally('drifted', ['--env', 'local.env', '--json'], 1);
const clean = await envtally('clean', [], 0);
const workflow = await readFile(fromRepo('examples/clean/.github/workflows/env.yml'), 'utf8');

const command = (text) => ({ type: 'command', text });
const output = (text) => ({ type: 'output', text });
const pause = (ms) => ({ type: 'pause', ms });

// The same text that jq prints for .summary when its output is not coloured.
const summary = `${JSON.stringify(JSON.parse(json.stdout).summary, null, 2)}\n`;

await writeDemoData(fromRepo('website/demo-data.json'), {
  product: 'envtally',
  tagline: 'Catch env var drift before it crashes production.',
  install: 'npx envtally',
  url: 'https://envtally-cli.pages.dev',
  accent: '#34d399',
  og: { command: 'npx envtally --env local.env', text: drifted.output },
  scenes: [
    {
      title: 'Find the drift',
      caption: 'Three variables are read in code but missing from .env.example.',
      hold: 7500,
      steps: [command('npx envtally --env local.env'), output(drifted.output)],
    },
    {
      title: 'Fail the build',
      caption: 'Scripts can read the JSON report, and exit code 1 fails CI.',
      hold: 4500,
      steps: [
        command('npx envtally --env local.env --json | jq .summary'),
        output(summary),
        pause(1500),
        command('npx envtally --env local.env > /dev/null; echo "exit code $?"'),
        output(`exit code ${drifted.code}\n`),
      ],
    },
    {
      title: 'A project with no drift',
      caption: 'When code and env files agree, the report is one line and the exit code is 0.',
      hold: 4000,
      steps: [
        command('npx envtally'),
        output(clean.output),
        pause(800),
        command('echo "exit code $?"'),
        output(`exit code ${clean.code}\n`),
      ],
    },
    {
      title: 'Run it on every pull request',
      caption: 'Add the GitHub Action to check every pull request.',
      hold: 5500,
      steps: [command('cat .github/workflows/env.yml'), output(workflow)],
    },
  ],
});
