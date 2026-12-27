#!/bin/sh
# Create the password file from environment variables, then start the broker.
set -eu
d=/mosquitto/data
cp /sim/acl /certs/ca.crt /certs/server.crt /certs/server.key "$d/"
: > "$d/passwd"
mosquitto_passwd -b "$d/passwd" nodered "$MQTT_NODERED_PASSWORD"
mosquitto_passwd -b "$d/passwd" bridge "$MQTT_BRIDGE_PASSWORD"
mosquitto_passwd -b "$d/passwd" operator "$MQTT_OPERATOR_PASSWORD"
chown mosquitto:mosquitto "$d/passwd" "$d/acl" "$d/ca.crt" "$d/server.crt" "$d/server.key"
chmod 600 "$d/passwd" "$d/acl" "$d/server.key"
exec mosquitto -c /sim/mosquitto.conf
