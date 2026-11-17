import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function fail(message) {
  console.error(message);
  process.exit(1);
}

const gitignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
const ignored = gitignore.split('\n').map((line) => line.trim());

if (!ignored.includes('.env')) {
  fail('.gitignore must list .env on its own line.');
}

const example = fs.readFileSync(path.join(root, '.env_example'), 'utf8');

for (const name of ['PHOTIVO_CLIENT_SECRET', 'SESSION_SECRET']) {
  const pattern = new RegExp(`^${name}=\\s*$`, 'm');

  if (!pattern.test(example)) {
    fail(`.env_example must include an empty ${name}.`);
  }
}

function git(args) {
  const options = { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] };

  try {
    return execFileSync('git', args, options);
  } catch (err) {
    // macOS /usr/bin/git is universal. An x64 Node process runs the x86_64
    // slice, and that slice cannot load the arm64 xcrun library.
    if (process.platform === 'darwin' && process.arch === 'x64') {
      return execFileSync('arch', ['-arm64', 'git', ...args], options);
    }

    throw err;
  }
}

if (fs.existsSync(path.join(root, '.git'))) {
  try {
    git(['check-ignore', '-q', '.env']);
  } catch (err) {
    const detail = err.stderr ? String(err.stderr).trim() : err.message;
    fail(`git does not ignore .env. ${detail}`);
  }

  const tracked = git(['ls-files', '--', '.env']);

  if (tracked.trim()) {
    fail('.env is tracked by git.');
  }
}

console.log('No secrets are committed by this check.');
