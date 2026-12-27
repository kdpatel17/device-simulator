# Kuksa databroker and bridge

The databroker (`ghcr.io/eclipse-kuksa/kuksa-databroker:0.7.1`) holds vehicle signals named after
the COVESA Vehicle Signal Specification. `kuksa-bridge` (Python) connects it to MQTT:

- telemetry of `vehicle-001` is written as current values
- actuation requests from Kuksa clients become `set` commands

## Mapping (`config/kuksa_mapping.json`)

| Simulator | VSS path |
| --- | --- |
| `speed` | `Vehicle.Speed` |
| `steeringAngle` | `Vehicle.Chassis.SteeringWheel.Angle` |
| `cruiseSpeed` | `Vehicle.ADAS.CruiseControl.SpeedSet` |
| `cruiseEnabled` | `Vehicle.ADAS.CruiseControl.IsEnabled` |
| `lowBeam` | `Vehicle.Body.Lights.Beam.Low.IsOn` |

Paths the databroker does not know are skipped with a warning. Restart the bridge after editing.
One vehicle is mapped; run a second bridge with another mapping file for more.

## Try it

    docker run -it --rm --network device-simulator_default \
      ghcr.io/eclipse-kuksa/kuksa-databroker-cli:latest --server kuksa-databroker:55555

    get Vehicle.Speed
    actuate Vehicle.ADAS.CruiseControl.SpeedSet 120

The bridge uses the `kuksa.val.v2` provider stream for actuation. A value outside the device's
range is rejected by the simulator (see the `commands` measurement).

## Securing the databroker

It runs with `--insecure` (no TLS, no tokens), published on localhost only. To secure it, start
it with `--tls-cert`, `--tls-private-key` and `--jwt-public-key`, then give the bridge `KUKSA_CA`
(CA file) and `KUKSA_TOKEN` (the token text). This mode has not been tested here.
