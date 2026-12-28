// Prints the version to release, worked out from the titles of the pull requests since the last one
// that changed the app or the chart. Prints nothing when there are none. See CONTRIBUTING.md.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export function nextVersion(last, titles) {
  if (!last) return '1.0.0';
  const [major, minor, patch] = last.replace('v', '').split('.').map(Number);
  const has = (pattern) => titles.some((title) => pattern.test(title));
  if (has(/^\w+(\(.+\))?!:/)) return `${major + 1}.0.0`;
  if (has(/^feat(\(.+\))?:/)) return `${major}.${minor + 1}.0`;
  if (has(/^(fix|perf)(\(.+\))?:/)) return `${major}.${minor}.${patch + 1}`;
  return '';
}

/** Nobody runs these, so changing only them is no reason for a release. */
const NOT_RELEASED = ['*.md', '*.test.*', 'docs', 'tests', '.github', 'LICENSE'];

export function release(cwd = '.') {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim().split('\n');
  const [last] = git('tag', '--list', 'v*.*.*', '--sort=-version:refname');
  const released = ['.', ...NOT_RELEASED.map((path) => `:(exclude)${path}`)];
  const titles = last ? git('log', `${last}..HEAD`, '--format=%s', '--', ...released) : [];
  return nextVersion(last, titles);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.stdout.write(release());
