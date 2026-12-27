# Testing and troubleshooting

## Run the tests

    node --test tests/engine.test.js      # engine unit tests, needs only Node.js
    python3 scripts/smoke_test.py         # running Docker stack

## What was tested while building (27 December 2026)

| Part | How | Result |
| --- | --- | --- |
| Device engine | 8 unit tests | pass |
| Mosquitto 2.0.18: users, TLS, WebSocket | real broker | pass |
| Node-RED 5.0.0: flows, API, panel login, reload | real Node-RED on the host | pass |
| Kafka path: telemetry, commands, acks | real Kafka nodes against Tansu, a Kafka-compatible broker | pass |
| InfluxDB writes | stand-in HTTP server that checks the token | requests received; real InfluxDB **not tested** |
| Kuksa bridge | real `kuksa-client` 0.6.0 against a stand-in gRPC server | pass; real databroker **not tested** |
| Demo scenario | 6 steps | pass |
| `docker-compose.yml` | syntax check only | images **not built or run** |

Also not tested: the smoke test script, the panel in a browser, TLS and tokens on Kuksa.
The container images differ slightly from what was tested (Node-RED 5.0.1, Apache Kafka 4.1.2).

## Common problems

| Symptom | Check |
| --- | --- |
| `run ./setup.sh first` | run it in the project folder |
| Node-RED restarts | `docker compose logs nodered`; a missing variable or bad `devices.json` |
| Kafka nodes show `retrying` | normal for the first seconds; then `docker compose logs kafka` |
| `InfluxDB write failed: 401` | `.env` changed after the first start; see InfluxDB page |
| Kuksa signals missing | `docker compose logs kuksa-bridge`; "skipping" lines name unknown paths |
| Bridge says `Kuksa not ready` | is `kuksa-databroker` running? |
| Port already in use | change the left-hand port in `docker-compose.yml` |
| Mosquitto exits at start | `docker compose logs mosquitto`; check that `certs/` exists |
