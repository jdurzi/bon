import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, it } from 'vitest';
import { nextVersion, release } from './next-version.mjs';

it.each([
  ['', [], '1.0.0'],
  ['v1.2.3', ['docs: explain', 'chore: tidy'], ''],
  ['v1.2.3', ['fix: a', 'docs: b'], '1.2.4'],
  ['v1.2.3', ['fix: a', 'feat(pay): b'], '1.3.0'],
  ['v1.2.3', ['feat: a', 'fix!: b'], '2.0.0'],
  ['v1.9.10', ['fix: a (#12)'], '1.9.11'],
  ['v1.2.3', ['Fixes feat: something'], ''],
])('after %s with %j comes "%s"', (last, titles, next) => {
  expect(nextVersion(last, titles)).toBe(next);
});

it('releases only when the app or the chart changed', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'bon-version-'));
  const git = (...args) => execFileSync('git', args, { cwd });
  const merge = (title, ...files) => {
    for (const file of files) {
      mkdirSync(dirname(join(cwd, file)), { recursive: true });
      writeFileSync(join(cwd, file), title);
    }
    git('add', '.');
    const me = ['-c', 'user.name=Test', '-c', 'user.email=test@example.com'];
    git(...me, '-c', 'commit.gpgsign=false', 'commit', '-qm', title);
    return release(cwd);
  };
  git('init', '-q');
  merge('feat: first', 'src/app.ts');
  git('-c', 'tag.gpgsign=false', 'tag', 'v1.2.3');

  expect(merge('fix: typo', 'README.md', 'charts/bon/README.md', 'docs/pay.png')).toBe('');
  expect(merge('feat: more tests', 'tests/a.spec.ts', 'src/app.test.ts', '.github/ci.yml')).toBe(
    '',
  );
  expect(merge('docs: comment', 'src/app.ts')).toBe('');
  expect(merge('fix: rounding', 'src/app.ts', 'README.md')).toBe('1.2.4');
  expect(merge('feat: chart', 'charts/bon/values.yaml')).toBe('1.3.0');
});
