# InfluxDB 2.7

Organisation `simulator`, bucket `devices`, retention 7 days. Set up automatically on first start.

| Measurement | Tags | Fields |
| --- | --- | --- |
| `telemetry` | `device`, `type` | signal values, `param_*`, `mode` |
| `commands` | `device`, `status` | `id`, `type`, `detail` |

In Data Explorer:

    from(bucket: "devices")
      |> range(start: -15m)
      |> filter(fn: (r) => r._measurement == "telemetry" and r.device == "motor-001")
      |> filter(fn: (r) => r._field == "rpm" or r._field == "temperature")

Command history:

    from(bucket: "devices") |> range(start: -1h) |> filter(fn: (r) => r._measurement == "commands")

Node-RED writes through the HTTP API and logs a warning on failure; failed writes are not retried.
The setup variables only apply to an empty volume. If you regenerate `.env`, run
`docker compose down -v` (this deletes stored data).
