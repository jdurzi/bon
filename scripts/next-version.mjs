// Prints the version to release, worked out from the pull request titles since the last one.
// Prints nothing when there is nothing to release. See CONTRIBUTING.md for the titles.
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

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim().split('\n');
  const [last] = git('tag', '--list', 'v*.*.*', '--sort=-version:refname');
  const titles = last ? git('log', `${last}..HEAD`, '--format=%s') : [];
  process.stdout.write(nextVersion(last, titles));
}
