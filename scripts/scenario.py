#!/usr/bin/env python3
"""Run a timed list of commands against the simulator. Standard library only.

  python3 scripts/scenario.py scenarios/demo.json
"""
import base64
import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

URL = os.getenv("SIM_URL", "http://localhost:1880")


def env():
    values = {}
    file = Path(__file__).resolve().parent.parent / ".env"
    if file.exists():
        values = dict(l.split("=", 1) for l in file.read_text().splitlines() if "=" in l and not l.startswith("#"))
    values.update({k: v for k, v in os.environ.items() if k.startswith("UI_")})
    return values


def request(path, body=None):
    e = env()
    auth = base64.b64encode(f"{e.get('UI_USER', 'admin')}:{e['UI_PASSWORD']}".encode()).decode()
    req = urllib.request.Request(URL + path, data=None if body is None else json.dumps(body).encode(),
                                 headers={"Authorization": f"Basic {auth}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=10) as res:
            return res.status, json.load(res)
    except urllib.error.HTTPError as err:
        text = err.read().decode()
        try:
            return err.code, json.loads(text)
        except ValueError:
            return err.code, {"detail": text}


def main(file):
    steps = json.loads(Path(file).read_text())
    start, failures = time.monotonic(), 0
    for step in steps:
        time.sleep(max(0.0, start + step["at"] - time.monotonic()))
        _, ack = request(f"/api/devices/{step['device']}/cmd", step["command"])
        expected = step.get("expect", "applied")
        ok = ack.get("status") == expected
        failures += not ok
        print(f"t={step['at']:>4}s {step['device']:<12} {'ok  ' if ok else 'FAIL'} {ack.get('status')} {ack.get('detail', '')}")
    print(f"{len(steps) - failures}/{len(steps)} steps as expected")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "scenarios/demo.json"))
