#!/usr/bin/env python3
"""Check a running Docker Compose stack service by service.  python3 scripts/smoke_test.py"""
import json
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from scenario import env, request

ROOT = Path(__file__).resolve().parent.parent


def compose(*args, timeout=60):
    return subprocess.run(["docker", "compose", *args], cwd=ROOT, capture_output=True, text=True, timeout=timeout).stdout


def node_red():
    status, devices = request("/api/devices")
    assert status == 200 and len(devices) >= 1, devices
    status, ack = request("/api/devices/motor-001/cmd", {"type": "set", "params": {"load": 0.4}})
    assert ack.get("status") == "applied", ack


def influxdb():
    flux = 'from(bucket:"devices") |> range(start:-1m) |> filter(fn:(r)=> r._measurement=="telemetry") |> limit(n:1)'
    req = urllib.request.Request(
        "http://localhost:8086/api/v2/query?org=simulator", data=flux.encode(),
        headers={"Authorization": f"Token {env()['INFLUX_TOKEN']}", "Content-Type": "application/vnd.flux"})
    assert b"telemetry" in urllib.request.urlopen(req, timeout=10).read(), "no telemetry in the last minute"


def kafka():
    out = compose("exec", "-T", "kafka", "/opt/kafka/bin/kafka-console-consumer.sh", "--bootstrap-server",
                  "localhost:9092", "--topic", "sim.telemetry", "--max-messages", "1", "--timeout-ms", "20000")
    assert "device" in json.loads(out.strip().splitlines()[0])


def kafka_command():
    cmd = json.dumps({"device": "motor-001", "id": f"smoke-{time.time()}", "type": "set", "params": {"setSpeed": 1234}})
    subprocess.run(["docker", "compose", "exec", "-T", "kafka", "/opt/kafka/bin/kafka-console-producer.sh",
                    "--bootstrap-server", "localhost:9092", "--topic", "sim.commands"],
                   cwd=ROOT, input=cmd + "\n", text=True, check=True, timeout=60)
    time.sleep(3)
    motor = next(d for d in request("/api/devices")[1] if d["device"] == "motor-001")
    assert motor["params"]["setSpeed"] == 1234, motor["params"]


def kuksa():
    logs = compose("logs", "kuksa-bridge")
    assert "Kuksa connected: 2 sensors, 3 actuators" in logs, "see: docker compose logs kuksa-bridge"


failed = 0
for check in (node_red, influxdb, kafka, kafka_command, kuksa):
    try:
        check()
        print(f"ok    {check.__name__}")
    except Exception as exc:
        failed += 1
        print(f"FAIL  {check.__name__}: {exc!r}")
sys.exit(1 if failed else 0)
