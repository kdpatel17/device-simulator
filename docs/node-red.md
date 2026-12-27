# Node-RED

Image `nodered/node-red:5.0.1-24` plus `kafkajs` and `bcryptjs`. Code lives in `/app` in the
image; after changing anything under `nodered/`, run `docker compose up -d --build nodered`.
Edits made in the web editor are lost when the container is recreated: export the flow and save
it as `nodered/flows.json`.

## Flows

- **Simulator** tab: one-second tick, MQTT commands, Kafka commands.
- **HTTP API and panel** tab: the endpoints below.

## HTTP API (basic authentication)

| Method and path | Purpose |
| --- | --- |
| `GET /panel` | control panel |
| `GET /api/devices` | all devices with state and parameter schema |
| `POST /api/devices/{id}/cmd` | run a command; `200` applied, `400` rejected, `415` not JSON |
| `POST /api/reload` | reload `devices.json` |

    curl -u admin:PASSWORD -H 'Content-Type: application/json' \
      -d '{"type":"set","params":{"setSpeed":2000}}' http://localhost:1880/api/devices/motor-001/cmd

## Kafka nodes (`nodes/sim-kafka.js`)

`sim-kafka-out` sends `msg.payload` to `msg.topic` with key `msg.key`. `sim-kafka-in` outputs
message values as strings. Both retry until Kafka is available. **Messages produced while Kafka
is down are dropped**, not queued. `kafkajs` is widely used but no longer actively developed; for
production, consider a maintained client.

## Settings (`settings.js`)

Reads all secrets from environment variables and refuses to start without them.
