# Architecture

    panel / API ──► Node-RED (device engine) ──► InfluxDB
                      ▲   │            │
         commands     │   ▼            ▼
    MQTT clients ──► Mosquitto       Kafka ◄── Kafka producers (sim.commands)
                        ▲ │
                        │ ▼
                     kuksa-bridge ◄──► Kuksa databroker

The device engine inside Node-RED is the only owner of device state. Every command path
(panel, HTTP, MQTT, Kafka, Kuksa) ends in the same validation.

## MQTT topics

| Topic | Direction | Content |
| --- | --- | --- |
| `sim/{device}/telemetry` | out | reported values, once per second |
| `sim/{device}/state` | out, retained | parameters, values, faults, mode |
| `sim/{device}/cmd` | in | one command |
| `sim/{device}/ack` | out | result of a command |

## Kafka topics

| Topic | Content | Key |
| --- | --- | --- |
| `sim.telemetry` | telemetry records | device id |
| `sim.acks` | command results | device id |
| `sim.commands` | commands to run (needs a `device` field) | your choice |

## Messages

Telemetry:

    {"device":"motor-001","type":"motor","ts":1798376037265,"mode":"running",
     "values":{"rpm":1498.2,"temperature":55.1},"params":{"power":true,"setSpeed":1500,"load":0.3}}

Command and acknowledgement:

    {"id":"abc-1","type":"set","params":{"setSpeed":2000}}
    {"id":"abc-1","device":"motor-001","type":"set","status":"applied","detail":"","ts":1798376092860}

"Reported" state is `params` and `values` in the state message. The "desired" state is what you
send; compare the two, or read the acknowledgement.
