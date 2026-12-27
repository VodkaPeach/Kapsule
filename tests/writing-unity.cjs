'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const fixture = path.join(__dirname, '../docs/ai/writing-unity');
const tool = path.join(__dirname, '../assets/scan-writing-unity.py');
function scan(root, revision = 'r1', ...opts) {
  const proc = spawnSync(
    'python3',
    [tool, root, '--project', 'ship', '--scope', 'dive', '--revision', revision, '--build', 'pc', ...opts],
    { encoding: 'utf8' }
  );
  assert.equal(proc.status, 0, proc.stderr);
  return JSON.parse(proc.stdout);
}
function run() {
  const tmp = fs.mkdtempSync(path.join(__dirname, '.writing-scan-')),
    root = path.join(tmp, 'Unity');
  try {
    fs.cpSync(fixture, root, { recursive: true });
    const assets = path.join(root, 'Assets'),
      script = path.join(assets, 'Scripts/Dive.cs'),
      raw = fs.readFileSync(script, 'utf8');
    fs.writeFileSync(path.join(assets, 'UI/label.png'), Buffer.from([2, 0, 255]));
    fs.writeFileSync(path.join(assets, 'Prefabs/Binary.prefab'), Buffer.from([2, 0, 255]));
    fs.writeFileSync(path.join(assets, 'strange.asset'), 'unsupported');
    fs.writeFileSync(path.join(tmp, 'secret.cs'), 'msg.text = "outside";');
    fs.symlinkSync(path.join(tmp, 'secret.cs'), path.join(assets, 'Scripts/Outside.cs'));
    fs.writeFileSync(path.join(assets, 'Scripts/Words.cs'), String.raw`hud.Hint.text = "\uD83D\uDE00";`);
    const first = scan(root);
    assert.equal(first.type, 'kapsule-writing-report');
    assert.equal(first.version, 1);
    assert.equal(first.project, 'ship');
    assert.equal(first.revision, 'r1');
    assert.deepEqual(first, scan(root));
    const hits = first.findings;
    const matches = (k, s) => hits.some((v) => v.kind === k && v.text.includes(s));
    assert.ok(matches('literal', '背包空间不足'));
    assert.ok(matches('literal', '上浮'));
    assert.ok(matches('literal', '😀'));
    assert.ok(matches('internal', '仅用于调试'));
    assert.ok(matches('dynamic', 'count'));
    assert.ok(matches('temporary', 'TODO'));
    assert.ok(hits.some((v) => v.entryId === 'door' && v.kind === 'reference'));
    assert.equal(hits.filter((v) => v.text === '确认').length, 2);
    assert.equal(hits.find((v) => v.text === 'Open hatch').lang, 'en');
    assert.ok(
      hits.some((v) => v.object === 'OxygenWarning' && v.usageId === 'hud-oxygen' && v.entryId === 'oxygen')
    );
    assert.ok(first.problems.some((v) => v.source === 'image'));
    assert.ok(first.problems.some((v) => v.path.endsWith('Binary.prefab')));
    assert.ok(first.problems.some((v) => v.path.endsWith('strange.asset')));
    assert.ok(first.problems.some((v) => v.path.endsWith('Outside.cs')));
    assert.ok(first.problems.some((v) => v.source === 'runtime'));
    assert.equal(
      hits.some((v) => /已删除的草稿|outside/.test(v.text)),
      false
    );
    assert.equal(new Set(hits.map((v) => v.id)).size, hits.length);
    assert.equal(JSON.stringify(first).includes(tmp), false);
    assert.equal(fs.readFileSync(script, 'utf8'), raw);
    assert.notEqual(
      spawnSync('python3', [tool, root, '--project', 'ship', '--revision', 'r', '--output', script]).status,
      0
    );
    assert.equal(fs.readFileSync(script, 'utf8'), raw);
    const old = path.join(tmp, 'old.json');
    fs.writeFileSync(old, JSON.stringify(first));
    const scene = path.join(assets, 'Scenes/Wreck.unity');
    fs.renameSync(scene, scene + '.moved.unity');
    fs.renameSync(scene + '.meta', scene + '.moved.unity.meta');
    fs.writeFileSync(
      script,
      '// inserted before\\n'.replace('\\n', '\n') +
        raw.replace('背包空间不足，无法拾取该物品。', '请先腾出背包空间。').replace(/.*Debug\.Log.*/, '')
    );
    const next = scan(root, 'r2', '--previous', old);
    const oldId = hits.find((v) => v.kind === 'literal' && v.source === 'script').id;
    assert.ok(next.changes.changed.includes(oldId));
    assert.ok(next.changes.removed.includes(hits.find((v) => v.kind === 'internal').id));
    assert.equal(
      next.findings.find((v) => v.entryId === 'oxygen').id,
      hits.find((v) => v.entryId === 'oxygen').id
    );
    const partial = scan(root, 'r2', '--include', 'Assets/Scenes/**');
    assert.equal(partial.partial, true);
    assert.deepEqual([...new Set(partial.findings.map((v) => v.source))], ['scene']);
    console.log(
      'PASS read-only Unity scan, stable identifiers, localization, opaque sources and incremental report'
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
if (require.main === module) run();
module.exports = { scan, fixture };
