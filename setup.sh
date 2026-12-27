#!/usr/bin/env bash
# Creates .env (random passwords) and a local certificate authority for MQTT TLS.
# Existing files are kept.
set -euo pipefail
cd "$(dirname "$0")"
command -v openssl >/dev/null || { echo "openssl is required"; exit 1; }
rand() { openssl rand -hex 16; }

if [ ! -f .env ]; then
  (umask 077; cat > .env <<EOF
UI_USER=admin
UI_PASSWORD=$(rand)
MQTT_NODERED_PASSWORD=$(rand)
MQTT_BRIDGE_PASSWORD=$(rand)
MQTT_OPERATOR_PASSWORD=$(rand)
INFLUX_PASSWORD=$(rand)
INFLUX_TOKEN=$(rand)
SIM_SEED=42
EOF
  )
  echo "created .env"
fi

if [ ! -f certs/server.crt ]; then
  mkdir -p certs
  # Windows: stop Git Bash from turning "/CN=..." into a file path, and bring our own
  # config file because some openssl builds (Anaconda) cannot find theirs.
  export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'
  printf '[req]\ndistinguished_name=dn\n[dn]\n' > certs/openssl.cnf
  export OPENSSL_CONF=certs/openssl.cnf
  ssl() {  # quiet, but show the reason when a step fails
    local out
    out=$(openssl "$@" 2>&1) || { echo "openssl failed: $out" >&2; exit 1; }
  }
  ssl req -x509 -newkey rsa:2048 -nodes -days 825 -subj "/CN=simulator-ca" \
    -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign,cRLSign" \
    -keyout certs/ca.key -out certs/ca.crt
  ssl req -newkey rsa:2048 -nodes -subj "/CN=localhost" -keyout certs/server.key -out certs/server.csr
  printf 'subjectAltName=DNS:localhost,DNS:mosquitto,IP:127.0.0.1\nextendedKeyUsage=serverAuth\nauthorityKeyIdentifier=keyid\n' > certs/ext
  ssl x509 -req -in certs/server.csr -CA certs/ca.crt -CAkey certs/ca.key -CAcreateserial \
    -days 825 -extfile certs/ext -out certs/server.crt
  rm certs/server.csr certs/ext certs/openssl.cnf
  echo "created certs/"
fi
echo "Done. Next: docker compose up -d --build"
