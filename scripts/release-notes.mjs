// Usage: node scripts/release-notes.mjs 1.2.3
// Prints that version's section of CHANGELOG.md.
import { readFileSync } from 'node:fs';

const [version = ''] = process.argv.slice(2);
const sections = readFileSync('CHANGELOG.md', 'utf8').split(/^## /m);
const notes = sections.find((section) => section.startsWith(`${version} `))?.split('\n').slice(1).join('\n').trim();
if (!notes) throw new Error(`CHANGELOG.md has no notes for ${version}`);
console.log(notes);
