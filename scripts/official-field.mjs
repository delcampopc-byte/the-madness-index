import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export const root = new URL('../', import.meta.url);
export const read = path => readFileSync(new URL(path, root), 'utf8');
const script = new vm.Script(read('madness_index.js'));
const noop = () => {};
export function fieldContext(year, benchmarks = null) {
  const path = 'data/csvs/mi_' + year + '_official.csv';
  const menu = { value: path, selectedIndex: 0, options: [
    { textContent: String(year), getAttribute: () => path }
  ] };
  const document = {
    readyState: 'loading', addEventListener: noop,
    getElementById: id => id === 'datasetSelect' ? menu : null,
    querySelector: () => null, querySelectorAll: () => [],
    createElement: () => ({ set innerHTML(s) { this.value = s.replaceAll('&amp;', '&'); } })
  };
  const app = vm.createContext({ document, window: { addEventListener: noop },
    navigator: {}, benchmarks, season: Number(year), location: {search: '?year=' + year}, URLSearchParams });
  script.runInContext(app);
  vm.runInContext('MI_SEED_DISPLACEMENT_BENCHMARKS = benchmarks', app);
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
