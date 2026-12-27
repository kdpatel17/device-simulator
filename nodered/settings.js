'use strict';
const path = require('path');
const bcrypt = require('bcryptjs');
const lib = require('./lib/engine');

function required(name) {
  const v = process.env[name];
  if (!v) throw new Error(`environment variable ${name} is not set (run ./setup.sh)`);
  return v;
}
const user = process.env.UI_USER || 'admin';
const hash = bcrypt.hashSync(required('UI_PASSWORD'), 8);
['MQTT_NODERED_PASSWORD', 'INFLUX_TOKEN'].forEach(required);

const sim = lib.Engine.fromFile(process.env.SIM_CONFIG || path.join(__dirname, '..', 'config', 'devices.json'),
  { seed: Number(process.env.SIM_SEED || 42) });

module.exports = {
  uiPort: Number(process.env.PORT || 1880),
  flowFile: 'flows.json',
  credentialSecret: false,        // flows_cred.json only holds ${ENV} placeholders
  adminAuth: { type: 'credentials', users: [{ username: user, password: hash, permissions: '*' }] },
  httpNodeAuth: { user, pass: hash },
  functionGlobalContext: { sim, simlib: lib },
  telemetryOptOut: true,
  editorTheme: { tours: false },
  logging: { console: { level: 'info' } }
};
