const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { Engine, telemetryLine, commandLine } = require('../nodered/lib/engine');
const file = path.join(__dirname, '..', 'config', 'devices.json');
const make = () => Engine.fromFile(file, { seed: 1 });
const run = (e, s, from = 1000) => { let r; for (let i = 0; i < s; i++) r = e.tick(1, from + i * 1000); return r; };
const get = (r, id) => r.find(x => x.device === id);
let n = 0; const cmd = (o) => ({ id: `c${++n}`, ...o });

test('creates a fleet from the config', () => {
  assert.deepStrictEqual([...make().devices.keys()], ['temp-001', 'temp-002', 'motor-001', 'vehicle-001']);
});
test('a parameter change moves the signals, including linked ones', () => {
  const e = make(); const before = get(run(e, 120), 'motor-001').values;
  assert.strictEqual(e.command('motor-001', cmd({ type: 'set', params: { setSpeed: 3000, load: 1 } })).status, 'applied');
  const after = get(run(e, 120), 'motor-001');
  assert.ok(after.values.rpm > 2900 && after.values.rpm < 3100);
  assert.ok(after.values.temperature > before.temperature + 30);
  assert.strictEqual(after.mode, 'fault');            // above alarmAbove
});
test('invalid commands are rejected and change nothing', () => {
  const e = make();
  for (const params of [{ setSpeed: 99999 }, { setSpeed: '1' }, { power: 1 }, { nope: 1 }, { constructor: 1 }, { setSpeed: 10, load: 5 }, {}]) {
    assert.strictEqual(e.command('motor-001', cmd({ type: 'set', params })).status, 'rejected', JSON.stringify(params));
  }
  assert.strictEqual(e.state('motor-001').params.setSpeed, 1500);
  assert.strictEqual(e.command('motor-001', null).status, 'rejected');
  assert.strictEqual(e.command('motor-001', { type: 'reset' }).status, 'rejected');   // no id
  assert.strictEqual(e.command('ghost', cmd({ type: 'reset' })).status, 'rejected');
  assert.strictEqual(e.command('motor-001', cmd({ type: 'reset', expiresAt: 5 }), 10).status, 'rejected');
});
test('a repeated command id is not applied twice', () => {
  const e = make(); const c = { id: 'same', type: 'set', params: { setSpeed: 100 } };
  e.command('motor-001', c);
  const again = e.command('motor-001', { ...c, params: { setSpeed: 200 } });
  assert.strictEqual(again.duplicate, true);
  assert.strictEqual(e.state('motor-001').params.setSpeed, 100);
});
test('stuck and dropout faults work and expire', () => {
  const e = make(); run(e, 3);
  e.command('temp-001', cmd({ type: 'fault', signal: 'temperature', fault: 'stuck', duration: 5 }), 4000);
  e.command('temp-002', cmd({ type: 'fault', signal: 'temperature', fault: 'dropout' }), 4000);
  const a = run(e, 1, 4000), b = run(e, 1, 5000);
  assert.strictEqual(get(a, 'temp-001').values.temperature, get(b, 'temp-001').values.temperature);
  assert.strictEqual('temperature' in get(a, 'temp-002').values, false);
  assert.strictEqual(get(run(e, 1, 10000), 'temp-001').mode, 'running');
  e.command('temp-002', cmd({ type: 'clear_fault' }));
  assert.ok('temperature' in get(run(e, 1, 11000), 'temp-002').values);
});
test('the same seed gives the same data', () => {
  assert.deepStrictEqual(run(make(), 30), run(make(), 30));
});
test('a bad config keeps the old devices', () => {
  const e = make();
  assert.throws(() => e.load({ types: {}, devices: [{ id: 'x', type: 'none' }] }));
  assert.strictEqual(e.devices.size, 4);
});
test('line protocol is escaped', () => {
  const e = make(); const [r] = e.tick(1, 5);
  assert.match(telemetryLine(r), /^telemetry,device=temp-001,type=temperature_sensor temperature=[\d.]+,param_power=true,param_ambient=21,mode="running" 5$/);
  assert.match(commandLine({ device: 'a b', status: 'rejected', id: 'x"\n', type: 'set', detail: '', ts: 1 }), /^commands,device=a\\ b,status=rejected id="x\\" ",/);
});
