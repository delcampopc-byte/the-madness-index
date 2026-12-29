import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const noop = () => {};
const app = vm.createContext({
  window: { addEventListener: noop }, navigator: {},
  document: {
    readyState: 'loading', addEventListener: noop,
    getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
    createElement: () => ({ set innerHTML(text) { this.value = text.replaceAll('&amp;', '&'); } })
  }
});
vm.runInContext(read('madness_index.js'), app);
const parse = path => app.parseCSV(read(path));
const files = readdirSync(new URL('data/csvs/', root))
  .filter(name => /^mi_\d{4}_official\.csv$/.test(name)).map(name => 'data/csvs/' + name);

test('the selector, worker and official fields cover the same tournaments', () => {
  const html = read('index.html');
  assert.doesNotMatch(html, /type="file"|csvFile/);
  assert.ok(files.length >= 15);
  vm.runInContext(read('courtside/field.js'), Object.assign(app, { URLSearchParams, location: { search: '' } }));
  const seasons = Array.from(vm.runInContext('Courtside.years', app));
  const archive = JSON.parse(read('courtside/fields.json'));
  assert.deepEqual(seasons.map(y => 'data/csvs/mi_' + y + '_official.csv').sort(), files.sort());
  assert.deepEqual(Object.keys(archive).map(Number).reverse(), seasons);
  const detail = read('detail.html');
  assert.doesNotMatch(detail, /type="file"|csvFile/);
  const menu = [...detail.matchAll(/<option value="(data\/csvs\/[^"]+)"/g)].map(m => m[1]);
  for (const y of vm.runInContext('Object.keys(MI_EXPANDED_BRACKETS)', app)) {
    menu.push('data/csvs/mi_' + y + '_official.csv');
  }
  assert.deepEqual(menu.sort(), files.sort());
  const worker = vm.createContext({ self: { registration: { scope: 'https://example.test/' }, addEventListener: noop }, URL });
  vm.runInContext(read('service-worker.js'), worker);
  const build = vm.runInContext('MI_BUILD', app);
  assert.ok(html.includes('madness_index.js?v=' + build));
  worker.archive = archive;
  const urls = Array.from(vm.runInContext('[...fields, ...expandedFields(archive)]', worker)).sort();
  assert.deepEqual(urls, files.map(path => 'https://example.test/' + path + '?v=' + build));
  for (const path of files) {
    const { headers, rows } = parse(path);
    const season = Number(path.match(/mi_(\d{4})/)[1]);
    assert.equal(app.validateOfficialField(headers, rows, season).field.length, season >= 2027 ? 76 : 64, path);
  }
});

test('reject invalid fields before scoring while allowing empty spreadsheet padding', () => {
  const { headers, rows } = parse('data/csvs/mi_2026_official.csv');
  const validate = (h, r) => app.validateOfficialField(h, r);
  const { field } = validate(headers, rows);
  assert.throws(() => validate(headers.slice(1), rows), /Missing column/);
  assert.throws(() => validate([...headers, 'Seed'], rows), /Duplicate/);
  assert.throws(() => validate(headers, field.slice(1)), /64 teams/);
  assert.throws(() => validate(headers, [field[1], ...field.slice(1)]), /duplicate team/);
  const index = app.makeHeaderIndex(headers);
  for (const [key, value] of [['efg',''], ['otpp','abc'], ['wp','75'], ['q1w','1.5'], ['seed','17'], ['region','unknown']]) {
    const bad = structuredClone(field);
    bad[0][index[key]] = value;
    assert.throws(() => validate(headers, bad), /Invalid/, key);
  }
  const duplicate = structuredClone(field);
  for (const key of ['seed','region']) duplicate[0][index[key]] = duplicate[1][index[key]];
  assert.throws(() => validate(headers, duplicate), /duplicate regional seed/);
  assert.throws(() => app.parseCSV('Team,Seed\n"broken,1'), /Unclosed/);
});

test('older fields require a complete quadrant record before scoring', () => {
  const { headers, rows } = parse('data/csvs/mi_2011_official.csv');
  const index = app.makeHeaderIndex(headers);
  const { field } = app.validateOfficialField(headers, rows);
  field[0][index.q4l] = '';
  assert.throws(() => app.validateOfficialField(headers, field), /Invalid q4l/);
  for (const key of ['q1w','q1l','q2w','q2l','q3w','q3l','q4w','q4l']) field[0][index[key]] = '0';
  assert.throws(() => app.validateOfficialField(headers, field), /Missing quadrant record/);
});
