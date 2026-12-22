// Regenerate after official data or scoring changes with node scripts/seed-history.mjs
import { readdirSync, writeFileSync } from 'node:fs';
import { field, root } from './official-field.mjs';
import { pathToFileURL } from 'node:url';

export function seedHistory() {
  const seasons = {};
  for (const file of readdirSync(new URL('data/csvs/', root)).sort()) {
    const year = /^mi_(\d{4})_official\.csv$/.exec(file)?.[1];
    if (!year) continue;
    const { teams } = field(year);
    const seeds = seasons[year] = {};
    for (const team of teams) {
      if (!Number.isFinite(team.mi_base)) throw Error('Invalid baseline for ' + team.name);
      (seeds[team.seed] ??= []).push(team.mi_base);
    }
  }
  return { version: 2, source_metric: 'mi_base', window_mode: 'prior_seasons', seasons };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = new URL('data/metadata/seed_displacement_benchmarks.json', root);
  writeFileSync(path, JSON.stringify(seedHistory(), null, 2) + '\n');
}
