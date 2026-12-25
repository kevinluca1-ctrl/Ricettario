// Run by the release workflow (docs/RELEASING.md), and by hand before a tag is made:
//   node scripts/release-check.mjs v1.0.0            checks the version, prints what is new
//   node scripts/release-check.mjs v1.0.0 --apk FILE  looks into the finished file
// Stops with an explanation when a release would come out wrong.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

/** The part of CHANGELOG.md about one version, without its heading; null when it is missing. */
export function newsOf(changelog, version) {
  const parts = changelog.split(/^## /m).slice(1);
  const part = parts.find((one) => one.split(/[\s(]/, 1)[0] === version);
  if (!part) return null;
  const text = part.slice(part.indexOf('\n') + 1).trim();
  return text || null;
}

/** What is wrong with the version of a release; empty when all is well. */
export function versionProblems({ tag, app, pkg, changelog }) {
  if (!/^v\d+\.\d+\.\d+$/.test(tag)) return [`The tag "${tag}" is not of the form v1.2.3.`];
  const version = tag.slice(1);
  return [
    app === version ? null : `app.json says ${app}, the tag says ${version}.`,
    pkg === version ? null : `package.json says ${pkg}, the tag says ${version}.`,
    newsOf(changelog, version) ? null : `CHANGELOG.md has no text under "## ${version}".`,
  ].filter(Boolean);
}

/** Whoever offers the app has to be named (docs/PRIVACY.md); the page is set in .env. */
export function legalProblems(env, set = process.env.EXPO_PUBLIC_LEGAL_URL) {
  const page = set ?? /^EXPO_PUBLIC_LEGAL_URL=(.*)$/m.exec(env)?.[1] ?? '';
  return /^https:\/\/[^\s#]+$/.test(page.trim())
    ? []
    : [
        'The address of the page with the legal notice is missing: set EXPO_PUBLIC_LEGAL_URL in .env (docs/PRIVACY.md).',
      ];
}

/**
 * The finished file holds the JavaScript of the app and the address of the server. Without the
 * address everything seems to work, but nobody can sign in.
 */
export function apkProblems(path) {
  const bundle = execFileSync('unzip', ['-p', path, 'assets/index.android.bundle'], {
    maxBuffer: 512 * 1024 * 1024,
  });
  return [
    bundle.length > 1_000_000 ? null : 'The app in the file is empty.',
    /https:\/\/[a-z0-9]{20}\.supabase\.co/.test(bundle.toString('latin1'))
      ? null
      : 'The address of the server is missing: EXPO_PUBLIC_SUPABASE_URL was not set in .env (docs/RELEASING.md).',
  ].filter(Boolean);
}

function main([tag = '', option, file]) {
  const changelog = read('CHANGELOG.md');
  const problems =
    option === '--apk' && file
      ? apkProblems(file)
      : [
          ...versionProblems({
            tag,
            app: JSON.parse(read('app.json')).expo.version,
            pkg: JSON.parse(read('package.json')).version,
            changelog,
          }),
          ...legalProblems(read('.env')),
        ];
  if (problems.length > 0) {
    console.error(problems.join('\n'));
    process.exitCode = 1;
    return;
  }
  if (option !== '--apk') console.log(newsOf(changelog, tag.slice(1)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
