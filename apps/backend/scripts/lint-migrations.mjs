// Lints Prisma migrations added or changed against a base ref with squawk
// (execution-plan.md Phase 1: expand/contract migrations). Earlier migrations are
// not re-judged. Usage: node scripts/lint-migrations.mjs [baseRef]   (default origin/main)
import { execFileSync, spawnSync } from 'node:child_process';

const isValidRef = (ref) => spawnSync('git', ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]).status === 0;

// A branch's first push has no "before" commit (all zeros): fall back to origin/main.
const requested = process.argv[2] || process.env.MIGRATIONS_BASE_REF || 'origin/main';
const base = [requested, 'origin/main', 'main'].find(isValidRef);
if (!base) {
  console.error(`No valid base ref (tried ${requested}, origin/main, main)`);
  process.exit(1);
}
// Diff the whole repo (no pathspec) so moved migrations count as renames, not additions:
// git pairs a rename only when both paths are inside the pathspec, and the backend moved
// from the repo root into apps/backend. Paths are made relative to this folder after.
const prefix = execFileSync('git', ['rev-parse', '--show-prefix'], { encoding: 'utf8' }).trim();
const changed = execFileSync('git', ['diff', '--find-renames', '--name-only', '--diff-filter=AM', `${base}...HEAD`], {
  encoding: 'utf8',
  cwd: execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim(),
})
  .split('\n')
  .filter((file) => file.startsWith(prefix))
  .map((file) => file.slice(prefix.length))
  .filter((file) => /^prisma\/migrations\/[^/]+\/migration\.sql$/.test(file));

if (changed.length === 0) {
  console.log(`No migrations added or changed since ${base}.`);
  process.exit(0);
}

console.log(`Linting ${changed.length} migration(s) changed since ${base}:\n  ${changed.join('\n  ')}`);
const result = spawnSync(
  'npx',
  [
    'squawk',
    // Prisma applies each migration file in a transaction.
    '--assume-in-transaction',
    '--pg-version=17.0',
    // Integer status/count columns are fine; bigint is for ids and money only.
    '--exclude=prefer-bigint-over-int',
    ...changed,
  ],
  { stdio: 'inherit', shell: process.platform === 'win32' },
);
process.exit(result.status ?? 1);
