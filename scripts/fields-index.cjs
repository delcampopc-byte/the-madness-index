// Rebuild the cross-season school finder from the same validated school names used by Courtside.
const vm = require('node:vm'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const read = (p) => fs.readFileSync(p, 'utf8');
const data = {};
for (const f of fs.readdirSync('data/csvs').sort()) {
  if (!/^mi_\d{4}_official\.csv$/.test(f)) continue;
  const y = Number(f.slice(3, 7));
  const ctx = vm.createContext({
    location: { search: '?year=' + y },
    URLSearchParams,
    bench: JSON.parse(read('data/metadata/seed_displacement_benchmarks.json')),
    brand: JSON.parse(read('data/branding/team_branding.json')),
    csv: read('data/csvs/' + f),
  });
  const run = (s) => vm.runInContext(s, ctx);
  for (const file of [
    'madness_index.js',
    'courtside/branding.js',
    'courtside/field.js',
    'courtside/model.js',
  ])
    run(read(file));
  const [field] = run(
    'MI_SEED_DISPLACEMENT_BENCHMARKS=bench; MI_TEAM_BRANDING=brand; Courtside.prepare(csv)'
  );
  data[y] = Object.entries(field[0]).map(([name, t]) => [name, t[0], t[1]]);
  assert.equal(data[y].length, run('Courtside.format.teamCount'));
}
const path = 'courtside/fields.json',
  index = JSON.stringify(data) + '\n';
if (process.argv.includes('--write')) fs.writeFileSync(path, index);
else assert.equal(read(path), index, 'Refresh the school finder with node scripts/fields-index.cjs --write');
console.log(Object.keys(data).length + ' tournament fields checked.');
