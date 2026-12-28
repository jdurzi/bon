import { expect, it } from 'vitest';
import { nextVersion } from './next-version.mjs';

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
