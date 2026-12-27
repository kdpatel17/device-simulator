# Mosquitto (MQTT)

| Port | Protocol |
| --- | --- |
| 1883 | MQTT, plain (localhost only) |
| 8883 | MQTT over TLS |
| 9001 | MQTT over WebSocket, without TLS |

Anonymous access is off. Passwords come from `.env`; `entrypoint.sh` writes the password file at
each start. `acl` limits topics:

| User | Rights |
| --- | --- |
| `nodered` | all of `sim/#` |
| `bridge` | read telemetry, write commands |
| `operator` | read `sim/#`, write commands |

    mosquitto_sub --cafile certs/ca.crt -h localhost -p 8883 -u operator -P "$PASS" -t 'sim/+/telemetry'
    mosquitto_pub --cafile certs/ca.crt -h localhost -p 8883 -u operator -P "$PASS" \
      -t sim/motor-001/cmd -q 1 -m '{"id":"1","type":"set","params":{"load":0.8}}'

All devices share the `nodered` login because one process simulates them. Per-device logins would
need one MQTT client per device.

To renew certificates, delete `certs/`, run `./setup.sh` and restart Mosquitto.
