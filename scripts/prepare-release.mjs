// Usage: node scripts/prepare-release.mjs 1.2.3
// Sets the version everywhere it is stored and turns "Unreleased" in CHANGELOG.md into that version.
import { readFileSync, writeFileSync } from 'node:fs';

const [version = ''] = process.argv.slice(2);
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`"${version}" is not a version like 1.2.3`);

function edit(file, ...changes) {
  let text = readFileSync(file, 'utf8');
  for (const [pattern, replacement] of changes) {
    if (!pattern.test(text)) throw new Error(`${file}: ${pattern} not found`);
    text = text.replace(pattern, replacement);
  }
  writeFileSync(file, text);
}

const today = new Date().toISOString().slice(0, 10);
if (readFileSync('CHANGELOG.md', 'utf8').includes(`## ${version} `)) throw new Error(`CHANGELOG.md already has ${version}`);
edit('CHANGELOG.md', [/^## Unreleased$/m, `## Unreleased\n\n## ${version} (${today})`]);
// tauri.conf.json reads its version from package.json
edit('package.json', [/^( {2}"version": ")[^"]*/m, `$1${version}`]);
edit('package-lock.json', [/^( {2}"version": ")[^"]*/m, `$1${version}`], [/^( {6}"version": ")[^"]*/m, `$1${version}`]);
edit('src-tauri/Cargo.toml', [/^version = "[^"]*"/m, `version = "${version}"`]);
edit('src-tauri/Cargo.lock', [/(name = "drive-manager"\r?\nversion = ")[^"]*/, `$1${version}`]);
