// Optional one-time repository administration. Never imported by the replay.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';

const { values: { apply } } = parseArgs({ options: { apply: { type: 'boolean' } } });
const repo = 'delcampopc-byte/the-madness-index';
const sha = '7b1f14512bec20ac4aafe49bdebbb74c7581d7ad';
const tag = 'MI_CONTROL_2026';
const ref = 'refs/tags/' + tag;
const spec = {
  name: 'Protect ' + tag, target: 'tag', enforcement: 'active',
  conditions: { ref_name: { include: [ref], exclude: [] } },
  rules: [{ type: 'update' }, { type: 'deletion' }], bypass_actors: []
};

function api(path, data) {
  const args = ['api', '--hostname', 'github.com', path];
  if (data) args.push('--method', 'POST', '--input', '-');
  return JSON.parse(execFileSync('gh', args, { input: JSON.stringify(data), encoding: 'utf8' }));
}
function verifyRuleset(id) {
  const current = api(root + '/rulesets/' + id);
  assert.equal(current.target, 'tag');
  assert.equal(current.enforcement, 'active');
  assert.deepEqual(current.conditions.ref_name, spec.conditions.ref_name);
  assert.deepEqual(current.bypass_actors, []);
  for (const rule of spec.rules) assert(current.rules.some(r => r.type === rule.type), rule.type);
}
const root = 'repos/' + repo;
assert.equal(api('user').login, 'delcampopc-byte', 'Use the Madness Index owner account');
assert(api(root).permissions.admin);
assert.equal(api(root + '/git/commits/' + sha).tree.sha, '4963b997c60d234878bd12058f237437b7f9bd80');
const lookup = () => api(root + '/git/matching-refs/tags/' + tag).find(t => t.ref === ref);
const existing = lookup();
if (existing) assert.equal(existing.object.sha, sha, 'Refusing to move an existing tag');
const rulesets = api(root + '/rulesets?per_page=100');
assert(rulesets.length < 100, 'Review paginated rulesets manually');
const saved = rulesets.filter(r => r.name === spec.name);
assert(saved.length <= 1, 'Ambiguous protection rules');
if (saved.length) verifyRuleset(saved[0].id);
console.log({ repo, ref, sha, createTag: !existing, createRuleset: !saved.length });
if (apply) {
  if (!existing) api(root + '/git/refs', { ref, sha });
  assert.equal(lookup()?.object.sha, sha);
  const ruleset = saved[0] ?? api(root + '/rulesets', spec);
  verifyRuleset(ruleset.id);
  assert.equal(lookup()?.object.sha, sha);
  console.log('Verified the remote tag and active update and deletion restrictions.');
} else console.log('Read-only check. Use --apply to create missing resources.');
