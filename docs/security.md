# Security

This is a local test bed, not a production setup.

| Part | Protection | Gap |
| --- | --- | --- |
| Node-RED editor and API | password | plain HTTP, no rate limit, one admin role |
| Mosquitto | passwords, topic rules, TLS on 8883 | 1883 and 9001 are unencrypted |
| InfluxDB | password and token | Node-RED uses the admin token; plain HTTP |
| Kafka | none | no authentication or TLS |
| Kuksa | none | `--insecure` |

All ports are bound to `127.0.0.1`. Before exposing anything to a network: add TLS in front of
Node-RED and InfluxDB, enable SASL/TLS on Kafka (the Node-RED Kafka nodes would need matching
options), secure the databroker, remove ports 1883 and 9001, and use a scoped InfluxDB token.

Anyone with the Node-RED editor password can run code in that container.
Do not commit `.env` or `certs/`.
