import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read } from '../scripts/official-field.mjs';

const ui = vm.createContext({
  window: { matchMedia: () => ({ matches: true }) },
  branding: JSON.parse(read('data/branding/team_branding.json')),
});
vm.runInContext(read('courtside/branding.js') + '\nMI_TEAM_BRANDING = branding;', ui);
vm.runInContext(read('courtside/display.js'), ui);
const tracks = { bar: '#e9edf3', darkBar: '#203044' };

function school(name, brand = ui.getTeamBranding(name)) {
  const { primary, secondary, tertiary } = brand;
  return { name, colors: ui.palette([0, '', primary, secondary], tertiary).colors };
}

function checkPair(a, b) {
  const [left, right] = ui.styleColors(a, b);
  const [reverseRight, reverseLeft] = ui.styleColors(b, a);
  for (const [key, track] of Object.entries(tracks)) {
    const detail = a.name + ' vs ' + b.name + ' on ' + track;
    assert.equal(left[key], reverseLeft[key], detail);
    assert.equal(right[key], reverseRight[key], detail);
    assert.notEqual(left[key].toLowerCase(), right[key].toLowerCase(), detail);
    for (const color of [left[key], right[key]]) {
      assert.match(color, /^#[0-9a-f]{6}$/i);
      assert.ok(ui.contrast(color, track) >= 3, detail + ' ' + color);
    }
  }
  return [left, right];
}

test('BYU and Texas keep their light colors and use readable blue and orange in Night Game', () => {
  const [byu, texas] = checkPair(school('BYU'), school('Texas'));
  assert.equal(byu.bar, '#0062B8');
  assert.equal(texas.bar, '#BF5700');
  assert.equal(byu.darkBar, '#4089ca');
  assert.equal(texas.darkBar, '#cf8140');
});

test('near duplicates use secondary and tertiary school colors before generating shades', () => {
  const a = school('A', { primary: '#001144', secondary: '#FFFFFF' });
  const b = school('B', { primary: '#001145', secondary: '#AD4900', tertiary: '#fbfbfb' });
  const [left, right] = checkPair(a, b);
  assert.equal(left.bar, '#001144');
  assert.equal(right.bar, '#AD4900');
  const c = school('C', { primary: '#001144', secondary: '#ffffff', tertiary: '#FFBA42' });
  const [one, two] = checkPair(a, c);
  assert.equal(one.darkBar, '#FFFFFF');
  assert.equal(two.darkBar, '#FFBA42');
});

test('identical, missing and malformed school palettes still give two readable colors', () => {
  for (const primary of ['#000000', '#FFFFFF', '#0080FF', 'invalid', undefined]) {
    const brand = { primary, secondary: primary, tertiary: primary };
    checkPair(school('A', brand), school('B', brand));
  }
});

test('each tournament keeps both teams distinct and readable in either order and theme', () => {
  let pairs = 0;
  for (const rows of Object.values(JSON.parse(read('courtside/fields.json')))) {
    const teams = rows.map(([name]) => school(name));
    for (const [i, a] of teams.entries()) {
      for (const b of teams.slice(i + 1)) {
        checkPair(a, b);
        pairs++;
      }
    }
  }
  assert.ok(pairs >= 30240);
});
