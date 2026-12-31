import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export const root = new URL('../', import.meta.url);
export const read = path => readFileSync(new URL(path, root), 'utf8');
const script = new vm.Script(read('madness_index.js'));
export function fieldContext(year, benchmarks = null) {
  const app = vm.createContext({ benchmarks, season: Number(year) });
  script.runInContext(app);
  vm.runInContext('MI_SEED_DISPLACEMENT_BENCHMARKS = benchmarks; miSelectSeason(season)', app);
  return app;
}

export function field(year, benchmarks = null) {
  const app = fieldContext(year, benchmarks);
  app.csv = read('data/csvs/mi_' + year + '_official.csv');
  const teams = vm.runInContext(`
    const data = parseCSV(csv);
    buildTeamsFromCSV(data.headers, validateOfficialField(data.headers, data.rows, season).field);
    TEAM_LIST.map(name => TEAMS[name])
  `, app);
  return { app, teams };
}
