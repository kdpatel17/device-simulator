"""Bridge between MQTT (simulator) and the Kuksa databroker (vehicle signals).

telemetry from MQTT   -> current values in Kuksa
actuation in Kuksa    -> "set" command on MQTT
"""
import json
import logging
import os
import queue
import threading
import time
import uuid

import paho.mqtt.client as mqtt
from kuksa.val.v2 import types_pb2, val_pb2
from kuksa_client.grpc import Datapoint, VSSClient

log = logging.getLogger("kuksa-bridge")


def kuksa_client():
    ca = os.getenv("KUKSA_CA")
    return VSSClient(os.getenv("KUKSA_HOST", "localhost"), int(os.getenv("KUKSA_PORT", "55555")),
                     token=os.getenv("KUKSA_TOKEN") or None, root_certificates=ca or None)


def inspect_paths(client, mapping):
    """Keep only mapped paths the databroker knows. Returns (sensors, actuators)."""
    found = {"sensors": {}, "actuators": {}}
    for group in found:
        for name, spec in mapping[group].items():
            path = spec["path"]
            try:
                meta = client.client_stub_v2.ListMetadata(
                    val_pb2.ListMetadataRequest(root=path),
                    metadata=client.generate_metadata_header(None)).metadata
            except Exception as exc:  # unknown path is reported as an RPC error
                log.warning("skipping %s: %s", path, getattr(exc, "details", lambda: exc)())
                continue
            if len(meta) != 1:
                log.warning("skipping %s: not a single signal", path)
                continue
            if group == "actuators" and meta[0].entry_type != types_pb2.ENTRY_TYPE_ACTUATOR:
                log.warning("skipping %s: not an actuator", path)
                continue
            found[group][name] = spec
    return found["sensors"], found["actuators"]


def current_values(record, sensors, actuators):
    updates = {}
    for name, spec in sensors.items():
        if name in record["values"]:  # missing during a dropout fault
            value = record["values"][name]
            updates[spec["path"]] = Datapoint(round(value) if spec.get("integer") else value)
    for name, spec in actuators.items():
        if name in record["params"]:
            updates[spec["path"]] = Datapoint(record["params"][name])
    return updates


def to_command(request, actuators, path_of):
    """Turn one Kuksa actuate request into a simulator 'set' command."""
    path = request.signal_id.path or path_of.get(request.signal_id.id)
    kind = request.value.WhichOneof("typed_value")
    for name, spec in actuators.items():
        if spec["path"] == path and kind:
            return {"id": f"kuksa-{uuid.uuid4()}", "type": "set", "params": {name: getattr(request.value, kind)}}
    return None


def serve_actuators(client, actuators, publish_command):
    """Register as actuation provider and keep the stream open (blocks)."""
    header = client.generate_metadata_header(None)
    path_of = {}
    for spec in actuators.values():
        meta = client.client_stub_v2.ListMetadata(val_pb2.ListMetadataRequest(root=spec["path"]),
                                                  metadata=header).metadata
        path_of[meta[0].id] = spec["path"]

    outgoing = queue.Queue()
    outgoing.put(val_pb2.OpenProviderStreamRequest(
        provide_actuation_request=val_pb2.ProvideActuationRequest(
            actuator_identifiers=[types_pb2.SignalID(id=i) for i in path_of])))
    try:
        # iter(get, None) keeps the request side open until the stream ends.
        for response in client.client_stub_v2.OpenProviderStream(iter(outgoing.get, None), metadata=header):
            if response.HasField("batch_actuate_stream_request"):
                for request in response.batch_actuate_stream_request.actuate_requests:
                    command = to_command(request, actuators, path_of)
                    if command:
                        publish_command(command)
    finally:
        outgoing.put(None)


def main():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    with open(os.getenv("KUKSA_MAPPING", "config/kuksa_mapping.json")) as f:
        mapping = json.load(f)
    device = mapping["device"]
    records = queue.Queue(maxsize=10)

    mq = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    mq.username_pw_set("bridge", os.environ["MQTT_BRIDGE_PASSWORD"])

    def on_connect(c, _userdata, _flags, reason, _props):
        log.info("MQTT connect: %s", reason)
        c.subscribe(f"sim/{device}/telemetry")

    def on_message(_c, _userdata, message):
        try:
            records.put_nowait(json.loads(message.payload))
        except queue.Full:
            pass  # Kuksa is slow or down: drop old data rather than grow without limit

    mq.on_connect, mq.on_message = on_connect, on_message
    mq.connect_async(os.getenv("MQTT_HOST", "localhost"), int(os.getenv("MQTT_PORT", "1883")))
    mq.loop_start()

    def publish_command(command):
        log.info("Kuksa actuation -> %s", command["params"])
        mq.publish(f"sim/{device}/cmd", json.dumps(command), qos=1)

    while True:  # reconnect to Kuksa forever
        try:
            with kuksa_client() as client:
                sensors, actuators = inspect_paths(client, mapping)
                log.info("Kuksa connected: %d sensors, %d actuators", len(sensors), len(actuators))
                failed = threading.Event()

                def provider():
                    try:
                        if actuators:
                            serve_actuators(client, actuators, publish_command)
                        else:
                            return
                    except Exception as exc:
                        log.warning("actuator stream ended: %s", exc)
                    failed.set()

                threading.Thread(target=provider, daemon=True).start()
                while not failed.is_set():
                    try:
                        record = records.get(timeout=1)
                    except queue.Empty:
                        continue
                    updates = current_values(record, sensors, actuators)
                    if updates:
                        client.set_current_values(updates)
        except Exception as exc:
            log.warning("Kuksa not ready: %s", exc)
        time.sleep(3)


if __name__ == "__main__":
    main()
