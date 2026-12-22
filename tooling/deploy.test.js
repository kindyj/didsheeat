// Runs scripts/deploy.sh in a scratch clone with stand-ins for az, npm, curl, sleep and
// the packaging script. Nothing here can reach the host.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const repository_root = join(import.meta.dirname, '..');

// Writes what it packaged where the test can read it, with the build id beside it.
const PACKAGE_SCRIPT = `set -euo pipefail
cd "$(dirname "$0")/.."
printf '%s-new' "$1" >"$2/build-id"
printf '%s-new %s' "$1" "$(cat content.txt)" >"$2/app.zip"
cd "$CHECKOUT" && eval "\${AFTER_PACKAGING:-}"
`;

const STAND_INS = {
  az: `case "$*" in
  *"appservice plan show"*) echo plan ;;
  *"monitor metrics"*) echo "\${MEMORY:-50.0}" ;;
  *"name=='HOST'"*) echo 0.0.0.0 ;;
  *"name=='DATA_DIR'"*) echo "\${DATA_DIR_SETTING:-/home/data}" ;;
  *"name=='DATABASE_PATH'"*) echo /home/data/didsheeat.db ;;
  *"name=='SCM_DO_BUILD_DURING_DEPLOYMENT'"*) echo false ;;
  *"config show"*) [ -z "\${CONFIG_SHOW_FAILS:-}" ] ;;
  *"webapp deploy"*)
    while [ "$1" != --src-path ]; do shift; done
    cp "$2" "$STATE/uploaded" ;;
  *to_string*) printf 'after\\n4\\n' ;;
  *deployments*) echo before ;;
  *) echo "unexpected: az $*" >&2; exit 1 ;;
esac`,
  // The old process goes on answering for two reads after the upload.
  curl: `case "$*" in
  *azurewebsites.net/*) printf 403 ;;
  *didsheeat.com/api/health*) echo '{"status":"ok"}' ;;
  *didsheeat.com/*)
    echo read >>"$STATE/page-reads"
    if [ "$(wc -l <"$STATE/page-reads")" -le 2 ]; then echo "$OLD_BUILD"; else cat "$STATE/uploaded"; fi ;;
  *) exit 1 ;;
esac`,
  npm: `if [ "$1" = test ] && [ -n "\${DURING_TESTS:-}" ]; then cd "$CHECKOUT" && eval "$DURING_TESTS"; fi`,
  sleep: ':',
};

function findBash() {
  if (process.platform !== 'win32') return 'bash';
  // Plain "bash" may be Windows' Linux subsystem. Git's own is beside git.
  const git_core = execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim();
  return join(git_core, '..', '..', '..', 'bin', 'bash.exe');
}

/** A clone whose `main` matches its origin, and a branch `unreviewed` with other content. */
function scratchClone(t) {
  const folder = mkdtempSync(join(tmpdir(), 'deploy-test-'));
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));
  const checkout = join(folder, 'checkout');
  const state = join(folder, 'state');
  const stand_ins = join(folder, 'bin');
  for (const path of [join(checkout, 'scripts'), state, stand_ins]) {
    mkdirSync(path, { recursive: true });
  }
  for (const [name, body] of Object.entries(STAND_INS)) {
    writeFileSync(join(stand_ins, name), `#!/usr/bin/env bash\n${body}\n`, { mode: 0o755 });
  }

  const git_config = join(folder, 'gitconfig');
  writeFileSync(git_config, '[user]\n\tname = Test\n\temail = test@example.com\n');
  // A git hook that runs the tests sets GIT_DIR, which would point these commands elsewhere.
  const inherited = Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'));
  const env = { ...Object.fromEntries(inherited), GIT_CONFIG_GLOBAL: git_config };
  const git = (...args) =>
    execFileSync('git', args, { cwd: checkout, env, encoding: 'utf8', stdio: 'pipe' }).trim();

  git('init', '-q', '-b', 'main');
  copyFileSync(
    join(repository_root, 'scripts', 'deploy.sh'),
    join(checkout, 'scripts', 'deploy.sh'),
  );
  writeFileSync(join(checkout, 'scripts', 'deploy-package.sh'), PACKAGE_SCRIPT);
  writeFileSync(join(checkout, 'content.txt'), 'reviewed');
  git('add', '.');
  git('commit', '-q', '-m', 'Reviewed');
  git('checkout', '-q', '-b', 'unreviewed');
  writeFileSync(join(checkout, 'content.txt'), 'unreviewed');
  git('commit', '-q', '-a', '-m', 'Unreviewed');
  git('checkout', '-q', 'main');
  git('init', '-q', '--bare', '../origin.git');
  git('remote', 'add', 'origin', '../origin.git');
  git('push', '-q', 'origin', 'main');

  const commit = git('rev-parse', 'main');
  const deploy = (settings = {}, args = []) => {
    const script = 'PATH="$(cd "$STAND_INS" && pwd):$PATH" exec bash scripts/deploy.sh "$@"';
    const { status, stdout, stderr } = spawnSync(findBash(), ['-c', script, 'bash', ...args], {
      cwd: checkout,
      env: {
        ...env,
        STAND_INS: stand_ins.replaceAll('\\', '/'),
        STATE: state.replaceAll('\\', '/'),
        CHECKOUT: checkout.replaceAll('\\', '/'),
        OLD_BUILD: `${commit}-old`,
        ...settings,
      },
      encoding: 'utf8',
    });
    return { status, output: stdout + stderr };
  };
  const uploaded = () => {
    const path = join(state, 'uploaded');
    return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
  };
  const pageReads = () => readFileSync(join(state, 'page-reads'), 'utf8').trim().split('\n').length;
  return { commit, deploy, uploaded, pageReads };
}

test('uploads main, and waits for the new build when that commit was already live', (t) => {
  const { commit, deploy, uploaded, pageReads } = scratchClone(t);
  const { status, output } = deploy();
  assert.equal(status, 0, output);
  assert.equal(uploaded(), `${commit}-new reviewed`);
  assert.equal(pageReads(), 3);
});

test('uploads nothing when the checkout moves to another branch during the tests', (t) => {
  const { deploy, uploaded } = scratchClone(t);
  const { status, output } = deploy({ DURING_TESTS: 'git checkout -q unreviewed' });
  assert.equal(status, 1, output);
  assert.match(output, /REFUSED: not on main/);
  assert.equal(uploaded(), undefined);
});

test('uploads nothing when main itself moves during the tests', (t) => {
  const { deploy, uploaded } = scratchClone(t);
  const { status, output } = deploy({
    DURING_TESTS: 'git merge -q unreviewed && git push -q origin main',
  });
  assert.equal(status, 1, output);
  assert.match(output, /REFUSED: the checkout moved from/);
  assert.equal(uploaded(), undefined);
});

test('packages the checked commit whatever the checkout holds by then', (t) => {
  const { commit, deploy, uploaded } = scratchClone(t);
  const { status, output } = deploy({
    DURING_TESTS: 'git checkout -q unreviewed',
    AFTER_PACKAGING: 'git checkout -q main',
  });
  assert.equal(status, 0, output);
  assert.equal(uploaded(), `${commit}-new reviewed`);
});

for (const [reason, settings, message] of [
  ['the startup command cannot be read', { CONFIG_SHOW_FAILS: 'yes' }, /could not read the web/],
  ['the plan is at its memory limit', { MEMORY: '85.0' }, /limit for a deploy is 85%/],
  ['the data folder is in the wrong place', { DATA_DIR_SETTING: 'data' }, /DATA_DIR must be/],
]) {
  test(`uploads nothing when ${reason}`, (t) => {
    const { deploy, uploaded } = scratchClone(t);
    const { status, output } = deploy(settings);
    assert.equal(status, 1, output);
    assert.match(output, message);
    assert.equal(uploaded(), undefined);
  });
}

test('a dry run uploads nothing', (t) => {
  const { deploy, uploaded } = scratchClone(t);
  const { status, output } = deploy({}, ['--dry-run']);
  assert.equal(status, 0, output);
  assert.equal(uploaded(), undefined);
});
