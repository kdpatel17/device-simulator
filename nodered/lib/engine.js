'use strict';
// Device engine: pure logic, no network. Node-RED flows call tick() and command().
const fs = require('fs');

const FAULTS = ['stuck', 'noise', 'drift', 'dropout'];
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

function rng(seed) {                       // mulberry32: repeatable random numbers
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function evaluate(expr, scope) {
  if (typeof expr === 'number' || typeof expr === 'boolean') return expr;
  if (expr && 'ref' in expr) {
    if (!scope.has(expr.ref)) throw new Error(`unknown ref "${expr.ref}"`);
    return scope.get(expr.ref);
  }
  if (expr && expr.sum) return expr.sum.reduce((s, e) => s + Number(evaluate(e, scope)), 0);
  if (expr && expr.mul) return expr.mul.reduce((s, e) => s * Number(evaluate(e, scope)), 1);
  if (expr && 'if' in expr) return evaluate(evaluate(expr.if, scope) ? expr.then : expr.else, scope);
  throw new Error(`bad expression ${JSON.stringify(expr)}`);
}

class Engine {
  constructor(config, { seed = 42 } = {}) {
    this.seed = seed;
    this.load(config);
  }

  static fromFile(path, opts) {
    const e = new Engine(JSON.parse(fs.readFileSync(path, 'utf8')), opts);
    e.path = path;
    return e;
  }

  reload() { this.load(JSON.parse(fs.readFileSync(this.path, 'utf8'))); }

  // Build everything first, swap at the end: a bad file leaves the old devices running.
  load(config) {
    const devices = new Map();
    for (const d of config.devices) {
      const type = config.types[d.type];
      if (!type) throw new Error(`unknown device type "${d.type}"`);
      for (let i = 1; i <= (d.count || 1); i++) {
        const id = `${d.id}-${String(i).padStart(3, '0')}`;
        if (!ID_RE.test(id)) throw new Error(`bad device id "${id}"`);
        if (devices.has(id)) throw new Error(`duplicate device id "${id}"`);
        devices.set(id, this.create(id, d.type, type));
      }
    }
    for (const dev of devices.values()) this.step(dev, 0);   // validates expressions
    this.devices = devices;
    this.rand = rng(this.seed);
    this.seen = new Map();                                  // command id -> ack
  }

  create(id, typeName, type) {
    const params = {}, values = {};
    for (const [n, p] of Object.entries(type.params)) params[n] = p.default;
    for (const [n, s] of Object.entries(type.signals)) values[n] = s.initial;
    return { id, type: typeName, def: type, params, values, reported: { ...values }, faults: {}, t: 0 };
  }

  step(dev, dt) {
    const scope = new Map([...Object.entries(dev.params), ...Object.entries(dev.values)]);
    dev.t += dt;
    for (const [name, s] of Object.entries(dev.def.signals)) {
      let v = dev.values[name];
      if (s.model === 'approach') {
        const target = Number(evaluate(s.target, scope));
        v += (target - v) * (1 - Math.exp(-dt / s.tau));
      } else if (s.model === 'sine') {
        v = s.amplitude * Math.sin((2 * Math.PI * dev.t) / s.period);
      } else {
        throw new Error(`unknown model "${s.model}"`);
      }
      if (s.min !== undefined) v = Math.max(s.min, v);
      if (s.max !== undefined) v = Math.min(s.max, v);
      dev.values[name] = v;
      scope.set(name, v);
    }
  }

  gauss() {
    const u = 1 - this.rand(), v = this.rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  // Advance all devices by dt seconds and return one telemetry record per device.
  tick(dt, now = Date.now()) {
    const out = [];
    for (const dev of this.devices.values()) {
      this.step(dev, dt);
      const values = {};
      for (const [name, s] of Object.entries(dev.def.signals)) {
        let f = dev.faults[name];
        if (f && f.until !== undefined && now >= f.until) { delete dev.faults[name]; f = undefined; }
        if (f && f.fault === 'dropout') continue;
        let v = dev.values[name] + (s.noise || 0) * this.gauss();
        if (s.min !== undefined) v = Math.max(s.min, v);
        if (f && f.fault === 'stuck') v = f.value;
        if (f && f.fault === 'noise') v += f.amount * this.gauss();
        if (f && f.fault === 'drift') v += f.amount * ((now - f.since) / 1000);
        values[name] = Math.round(v * 1000) / 1000;
        dev.reported[name] = values[name];
      }
      out.push({ device: dev.id, type: dev.type, ts: now, mode: this.mode(dev), values, params: { ...dev.params } });
    }
    return out;
  }

  mode(dev) {
    const alarm = Object.entries(dev.def.signals)
      .some(([n, s]) => s.alarmAbove !== undefined && dev.values[n] > s.alarmAbove);
    if (alarm || Object.keys(dev.faults).length) return 'fault';
    return dev.params.power === false ? 'off' : 'running';
  }

  state(id) {
    const d = this.devices.get(id);
    return d && { device: d.id, type: d.type, mode: this.mode(d), params: { ...d.params },
      values: { ...d.reported }, faults: JSON.parse(JSON.stringify(d.faults)) };
  }

  list() { return [...this.devices.keys()].map(id => ({ ...this.state(id), schema: this.devices.get(id).def.params })); }

  // Apply one command and always answer with an acknowledgement.
  command(deviceId, cmd, now = Date.now()) {
    const id = cmd && typeof cmd.id === 'string' && cmd.id.length <= 128 ? cmd.id : null;
    const ack = (status, detail) => ({ id, device: deviceId, type: cmd && cmd.type, status, detail, ts: now });
    if (!cmd || typeof cmd !== 'object') return ack('rejected', 'command must be a JSON object');
    if (!id) return ack('rejected', 'missing "id" (string)');
    const key = `${deviceId}/${id}`;
    if (this.seen.has(key)) return { ...this.seen.get(key), duplicate: true };
    const problem = this.apply(deviceId, cmd, now);
    const result = problem ? ack('rejected', problem) : ack('applied', '');
    this.seen.set(key, result);
    if (this.seen.size > 1000) this.seen.delete(this.seen.keys().next().value);
    return result;
  }

  apply(deviceId, cmd, now) {             // returns an error text, or null on success
    const dev = this.devices.get(deviceId);
    if (!dev) return 'unknown device';
    if (cmd.expiresAt !== undefined && !(now <= cmd.expiresAt)) return 'command expired';
    const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    if (cmd.type === 'set') {
      const entries = Object.entries(cmd.params || {});
      if (!entries.length) return '"params" is empty';
      for (const [n, v] of entries) {      // validate all before changing any
        if (!has(dev.def.params, n)) return `unknown parameter "${n}"`;
        const p = dev.def.params[n];
        if (p.type === 'boolean' && typeof v !== 'boolean') return `"${n}" must be true or false`;
        if (p.type === 'number') {
          if (typeof v !== 'number' || !Number.isFinite(v)) return `"${n}" must be a number`;
          if (v < p.min || v > p.max) return `"${n}" must be between ${p.min} and ${p.max}`;
        }
      }
      for (const [n, v] of entries) dev.params[n] = v;
      return null;
    }
    if (cmd.type === 'fault') {
      if (!FAULTS.includes(cmd.fault)) return `fault must be one of ${FAULTS.join(', ')}`;
      if (!has(dev.def.signals, cmd.signal)) return `unknown signal "${cmd.signal}"`;
      if ((cmd.fault === 'noise' || cmd.fault === 'drift') && !Number.isFinite(cmd.amount)) return '"amount" is required';
      if (cmd.duration !== undefined && !(cmd.duration > 0)) return '"duration" must be above 0 seconds';
      dev.faults[cmd.signal] = { fault: cmd.fault, amount: cmd.amount, since: now, value: dev.reported[cmd.signal],
        until: cmd.duration ? now + cmd.duration * 1000 : undefined };
      return null;
    }
    if (cmd.type === 'clear_fault') {
      if (cmd.signal === undefined) dev.faults = {};
      else if (has(dev.def.signals, cmd.signal)) delete dev.faults[cmd.signal];
      else return `unknown signal "${cmd.signal}"`;
      return null;
    }
    if (cmd.type === 'reset') {
      this.devices.set(deviceId, this.create(dev.id, dev.type, dev.def));
      return null;
    }
    return 'type must be set, fault, clear_fault or reset';
  }
}

// InfluxDB line protocol
const esc = s => String(s).replace(/[,= ]/g, '\\$&');
const field = v => typeof v === 'number' ? String(v) : typeof v === 'boolean' ? String(v)
  : `"${String(v).replace(/["\\]/g, '\\$&').replace(/[\r\n]+/g, ' ')}"`;
const line = (m, tags, fields, ts) =>
  `${m},${Object.entries(tags).map(([k, v]) => `${k}=${esc(v)}`).join(',')} ` +
  `${Object.entries(fields).map(([k, v]) => `${esc(k)}=${field(v)}`).join(',')} ${ts}`;

const telemetryLine = r => line('telemetry', { device: r.device, type: r.type },
  { ...r.values, ...Object.fromEntries(Object.entries(r.params).map(([k, v]) => [`param_${k}`, v])), mode: r.mode }, r.ts);
const commandLine = a => line('commands', { device: a.device || 'unknown', status: a.status },
  { id: a.id || '', type: a.type || '', detail: a.detail || '' }, a.ts);

module.exports = { Engine, evaluate, telemetryLine, commandLine, ID_RE };
