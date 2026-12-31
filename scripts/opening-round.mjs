// Run with node scripts/opening-round.mjs 2027 once the field is published.
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import { fieldContext, read } from './official-field.mjs';

export function tournament(year) {
  const app = fieldContext(year, JSON.parse(read('data/metadata/seed_displacement_benchmarks.json')));
  Object.assign(app, { URLSearchParams, location: {search: '?year=' + year} });
  for (const path of ['courtside/branding.js', 'courtside/field.js', 'courtside/model.js']) {
    vm.runInContext(read(path), app, {filename: path});
  }
  const courtside = vm.runInContext('Courtside', app);
  return {app, courtside};
}

export function openingRound(year) {
  if (!Number.isInteger(year) || year < 2027) throw Error('Choose a tournament year from 2027 onward.');
  const {courtside} = tournament(year);
  if (!courtside.years.includes(year)) throw Error('No published bracket for ' + year + '.');
  return courtside.openingRound(read('data/csvs/mi_' + year + '_official.csv'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const year = Number(process.argv[2] ?? 2027);
  try {
    console.log(JSON.stringify({year, games: openingRound(year)}, null, 2));
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  }
}
