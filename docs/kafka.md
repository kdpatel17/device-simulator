# Kafka

Single broker in KRaft mode (`apache/kafka:4.1.2`). Inside Compose use `kafka:19092`; from the
host use `localhost:9092`. Node-RED creates `sim.telemetry`, `sim.commands`, `sim.acks`.

    docker compose exec kafka /opt/kafka/bin/kafka-console-consumer.sh \
      --bootstrap-server localhost:9092 --topic sim.telemetry

Send a command:

    echo '{"device":"motor-001","id":"k-1","type":"set","params":{"setSpeed":2000}}' |
      docker compose exec -T kafka /opt/kafka/bin/kafka-console-producer.sh \
      --bootstrap-server localhost:9092 --topic sim.commands

Node-RED forwards it to MQTT, so the result appears on `sim/motor-001/ack` and in `sim.acks`.

Notes: no authentication or TLS (see Security). Commands sent while Node-RED is stopped are
delivered when it returns; add `expiresAt` if old commands must not run. No data volume is
configured, so topics are lost when the container is removed.
