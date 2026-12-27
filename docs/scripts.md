# Scripts and scenarios

## `setup.sh`
Creates `.env` and `certs/`. Never overwrites existing ones.

## `scripts/scenario.py`
Sends timed commands through the HTTP API and checks each result.

    python3 scripts/scenario.py scenarios/demo.json

Step format: `at` (seconds from start), `device`, `command`, and optional `expect`
(`applied` by default, or `rejected`). The exit code is 1 if any step differs, so it works in CI.

## `scripts/smoke_test.py`
Checks a running stack: API and command, InfluxDB data, Kafka telemetry, a command through
Kafka, and the Kuksa bridge connection.
