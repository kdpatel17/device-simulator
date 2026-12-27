# Device simulator

Virtual devices that publish data and accept commands, built from Node-RED, MQTT (Mosquitto),
Kafka, InfluxDB and the Eclipse Kuksa databroker.

## Quick start

Needs Docker with Compose, Python 3 and openssl (on Windows, use WSL or Git Bash).

    ./setup.sh                          # passwords in .env, certificates in certs/
    docker compose up -d --build
    python3 scripts/smoke_test.py       # checks each service
    python3 scripts/scenario.py         # runs the demo scenario

| Open | Address | Login |
| --- | --- | --- |
| Control panel | http://localhost:1880/panel | `UI_USER` / `UI_PASSWORD` from `.env` |
| Node-RED editor | http://localhost:1880 | same |
| InfluxDB | http://localhost:8086 | `admin` / `INFLUX_PASSWORD` |

Default devices: `temp-001`, `temp-002`, `motor-001`, `vehicle-001`.

## Documentation

| Page | Covers |
| --- | --- |
| [Architecture](docs/architecture.md) | Data flow, topics, message formats |
| [Device engine](docs/device-engine.md) | Device types, models, commands, faults |
| [Node-RED](docs/node-red.md) | Flows, HTTP API, panel, Kafka nodes |
| [Mosquitto](docs/mosquitto.md) | Listeners, users, TLS, WebSocket |
| [Kafka](docs/kafka.md) | Topics and commands through Kafka |
| [InfluxDB](docs/influxdb.md) | Measurements and queries |
| [Kuksa](docs/kuksa.md) | Databroker, bridge, signal mapping |
| [Scripts and scenarios](docs/scripts.md) | Scenario runner and smoke test |
| [Security](docs/security.md) | What is protected and what is not |
| [Testing and troubleshooting](docs/testing.md) | What was tested, common problems |
