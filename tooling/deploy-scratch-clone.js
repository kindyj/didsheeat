// Runs scripts/deploy.sh from a scratch clone with stand-ins for az, npm, curl, sleep, git
// and the packaging script. Nothing here can reach the host or GitHub.
import { execFileSync, spawn } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const repository_root = join(import.meta.dirname, '..');
// A scratch folder carries the number of the test process that made it.
const SCRATCH_PREFIX = 'deploy-test-';

function isRunning(process_id) {
  try {
    process.kill(process_id, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

// A test run that was stopped leaves its folders behind.
for (const name of readdirSync(tmpdir())) {
  const [, process_id] = new RegExp(`^${SCRATCH_PREFIX}(\\d+)-`).exec(name) ?? [];
  if (process_id !== undefined && !isRunning(Number(process_id))) {
    rmSync(join(tmpdir(), name), { recursive: true, force: true, maxRetries: 5 });
  }
}

/** A folder for one test, deleted when the test ends. */
export function scratchFolder(t) {
  const folder = mkdtempSync(join(tmpdir(), `${SCRATCH_PREFIX}${process.pid}-`));
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));
  return folder;
}

// Writes what it packaged where the test can read it, with the build id beside it.
const PACKAGE_SCRIPT = `set -euo pipefail
cd "$(dirname "$0")/.."
printf '%s-new' "\${PACKAGED_COMMIT:-$1}" >"$2/build-id"
printf '%s-new %s' "$1" "$(cat content.txt)" >"$2/app.zip"
eval "\${AFTER_PACKAGING:-}"
`;

// Each variable a test may set is read here, with the healthy answer as its default.
const STAND_INS = {
  az: `[ -z "\${SIGNED_OUT:-}" ] || exit 1
echo "$*" >>"$STATE/az-calls"
case "$*" in
  *"account show"*) echo "\${SUBSCRIPTION-subscription-1}" ;;
  *appServicePlanId*) echo /plans/plan-1 ;;
  *"webapp show"*) echo "\${WEB_APP-didsheeat.azurewebsites.net true}" ;;
  *"monitor metrics"*) echo "\${MEMORY-50.0}" ;;
  *"name=='HOST'"*) echo "\${HOST_SETTING-0.0.0.0}" ;;
  *"name=='DATA_DIR'"*) echo "\${DATA_DIR_SETTING-/home/data}" ;;
  *"name=='DATABASE_PATH'"*) echo "\${DATABASE_PATH_SETTING-/home/data/didsheeat.db}" ;;
  *"name=='SCM_DO_BUILD_DURING_DEPLOYMENT'"*) echo "\${BUILD_SETTING-false}" ;;
  *"name=='PUBLIC_URL'"*) echo "\${PUBLIC_URL_SETTING-https://didsheeat.com}" ;;
  *"name=='VISITOR_HEADER' && value!=''"*) echo "\${VISITOR_HEADERS-1}" ;;
  *"config show"*) [ -z "\${CONFIG_SHOW_FAILS:-}" ] && echo "\${STARTUP_COMMAND:-}" ;;
  *"webapp deploy"*)
    [ -z "\${UPLOAD_FAILS:-}" ] || exit 1
    while [ "$1" != --src-path ]; do shift; done
    cp "$2" "$STATE/uploaded" ;;
  *to_string*) printf '%s\\n' \${NEWEST_DEPLOYMENT:-after 4} ;;
  *deployments*) [ -z "\${RECORD_UNREADABLE:-}" ] && echo before ;;
  *) echo "unexpected: az $*" >&2; exit 1 ;;
esac`,
  // The old process goes on answering for two reads after the upload.
  curl: `case "$*" in
  *azurewebsites.net/*)
    if [ -f "$STATE/uploaded" ]; then printf "\${DIRECT_AFTER:-403}"; else printf "\${DIRECT_BEFORE:-403}"; fi ;;
  *didsheeat.com/api/health*)
    [ -z "\${HEALTH_UNREACHABLE:-}" ] || exit 22
    if [ -n "\${HEALTH_REPLY:-}" ]; then echo "$HEALTH_REPLY"; else echo '{"status":"ok"}'; fi ;;
  *didsheeat.com/*)
    echo read >>"$STATE/page-reads"
    if [ -n "\${PAGE_STAYS_OLD:-}" ] || [ "$(wc -l <"$STATE/page-reads")" -le 2 ]; then
      echo "$OLD_BUILD"
    else
      cat "$STATE/uploaded"
    fi ;;
  *) exit 1 ;;
esac`,
  // DURING_TESTS runs in the checkout, with the folder under test in $EXPORTED.
  npm: `echo "$*\${EXPO_PUBLIC_API_URL:+ with a developer address}" >>"$STATE/npm-calls"
if [ "$1" = test ] && [ -n "\${DURING_TESTS:-}" ]; then
  EXPORTED="$PWD"
  cd "$CHECKOUT" && eval "$DURING_TESTS"
fi`,
  sleep: ':',
  // Stands a scratch repository in for the one on GitHub, and notes what git was given.
  git: `echo "$*" >>"$STATE/git-calls"
env | grep '^GIT_' >>"$STATE/git-environment"
exec "$REAL_GIT" -c "url.$GITHUB.insteadOf=https://github.com/kindyj/didsheeat.git" "$@"`,
};

export function findBash() {
  if (process.platform !== 'win32') return 'bash';
  // Plain "bash" may be Windows' Linux subsystem. Git's own is beside git.
  const git_core = execFileSync('git', ['--exec-path'], {
    encoding: 'utf8',
    timeout: 60_000,
  }).trim();
  return join(git_core, '..', '..', '..', 'bin', 'bash.exe');
}

const bash = findBash();
export const forBash = (path) => path.replaceAll('\\', '/');

/** Runs a program without blocking, so that several tests can wait at once. */
export function run(program, args, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(program, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding('utf8').on('data', (text) => (output += text));
    }
    child.on('error', reject).on('close', (status) => resolve({ status, output }));
  });
}

/**
 * A clone, and the repository standing in for GitHub's: `main` at one commit and the
 * branch `unreviewed` one commit ahead, in both.
 */
export async function scratchClone(t) {
  const folder = scratchFolder(t);
  const checkout = join(folder, 'checkout');
  const state = join(folder, 'state');
  const stand_ins = join(folder, 'bin');
  const temporary = join(folder, 'temporary');
  for (const path of [join(checkout, 'scripts'), state, stand_ins, temporary]) {
    mkdirSync(path, { recursive: true });
  }
  for (const [name, body] of Object.entries(STAND_INS)) {
    writeFileSync(join(stand_ins, name), `#!/usr/bin/env bash\n${body}\n`, { mode: 0o755 });
  }

  const git_config = join(folder, 'gitconfig');
  writeFileSync(
    git_config,
    '[user]\n\tname = Test\n\temail = test@example.com\n[core]\n\tautocrlf = false\n',
  );
  // A git hook that runs the tests sets GIT_DIR, which would point these commands elsewhere.
  const inherited = Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'));
  const env = {
    ...Object.fromEntries(inherited),
    GIT_CONFIG_GLOBAL: git_config,
    STAND_INS: forBash(stand_ins),
    STATE: forBash(state),
    CHECKOUT: forBash(checkout),
    GITHUB: forBash(join(folder, 'origin.git')),
    TMPDIR: forBash(temporary),
  };

  /** Runs shell commands in the checkout, and fails the test if one fails. */
  const shell = async (commands) => {
    const { status, output } = await run(bash, ['-ec', commands], { cwd: checkout, env });
    if (status !== 0) throw new Error(`${commands}\n${output}`);
    return output.trim();
  };

  copyFileSync(
    join(repository_root, 'scripts', 'deploy.sh'),
    join(checkout, 'scripts', 'deploy.sh'),
  );
  writeFileSync(join(checkout, 'scripts', 'deploy-package.sh'), PACKAGE_SCRIPT);
  const commit = await shell(`
    git init -q -b main
    printf reviewed >content.txt
    git add .
    git commit -q -m Reviewed
    git checkout -q -b unreviewed
    printf unreviewed >content.txt
    git commit -q -a -m Unreviewed
    git checkout -q main
    git init -q --bare ../origin.git
    git remote add origin ../origin.git
    git push -q origin main unreviewed
    git rev-parse HEAD`);

  /** Runs the deploy script. `settings` are the variables the stand-ins read. */
  const deploy = (settings = {}, args = []) => {
    const script =
      'REAL_GIT="$(command -v git)" PATH="$(cd "$STAND_INS" && pwd):$PATH" exec bash scripts/deploy.sh "$@"';
    return run(bash, ['-c', script, 'bash', ...args], {
      cwd: checkout,
      env: { ...env, OLD_BUILD: `${commit}-old`, ...settings },
    });
  };
  const readState = (name) => {
    const path = join(state, name);
    return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
  };
  return {
    commit,
    shell,
    deploy,
    /** What reached the host's stand-in, or undefined when nothing did. */
    uploaded: () => readState('uploaded'),
    /** The lines a stand-in noted: `az-calls`, `npm-calls`, `git-calls` or `git-environment`. */
    noted: (name) => readState(name)?.trim().split('\n') ?? [],
    pageReads: () => readState('page-reads')?.trim().split('\n').length,
    /** What the script left in the system's temporary folder. */
    leftovers: () =>
      readdirSync(temporary, { recursive: true, withFileTypes: true })
        .filter(
          (entry) => entry.isFile() || readdirSync(join(entry.parentPath, entry.name)).length === 0,
        )
        .map(({ name }) => name),
  };
}
