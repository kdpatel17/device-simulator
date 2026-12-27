# Device engine (`nodered/lib/engine.js`)

Plain JavaScript with no network code. Node-RED calls `tick()` every second and `command()` for
each command. Devices are defined in `config/devices.json`.

## Add devices

- More of one type: raise `count`. Ids are `{id}-001`, `{id}-002` and so on.
- New type: add it under `types`, then add an entry under `devices`.
- Apply without restart: `POST /api/reload`. A faulty file is rejected and the old devices stay.
  A successful reload resets all device state. Reload the panel page afterwards.

## Parameters (writable)

`type` is `boolean` or `number`. Numbers need `min`, `max` and `default`.

## Signals (read only)

| Field | Meaning |
| --- | --- |
| `model` | `approach`: move towards `target` with time constant `tau` (seconds). `sine`: uses `amplitude`, `period` |
| `initial`, `min`, `max`, `unit` | start value, limits, label |
| `noise` | standard deviation added to the reported value |
| `alarmAbove` | device mode becomes `fault` above this value |

A `target` is an expression: a number, `{"ref":name}` (a parameter or signal),
`{"sum":[...]}`, `{"mul":[...]}` or `{"if":x,"then":y,"else":z}`. This links signals: motor
temperature depends on speed and load.

## Commands

| `type` | Fields |
| --- | --- |
| `set` | `params`: all values are checked first; one bad value rejects the whole command |
| `fault` | `signal`, `fault` (`stuck`, `noise`, `drift`, `dropout`), `amount` (noise, drift per second), `duration` in seconds (optional) |
| `clear_fault` | `signal` (optional, default all) |
| `reset` | none |

Every command needs a string `id` (the HTTP API creates one if missing). A repeated id returns
the first result with `duplicate: true`. The last 1000 ids are remembered, until restart.
`expiresAt` (epoch milliseconds) rejects late commands.

## Limits

- Modes are `running`, `off` and `fault`. There is no user-defined state machine yet.
- `SIM_SEED` makes noise repeatable for the same ticks and commands. Wall-clock command timing
  can still shift results by a tick.
- State is in memory. Restarting Node-RED resets all devices.
