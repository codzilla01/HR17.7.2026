#!/bin/sh
# Configure .env and preserve data/private.pem before installing this service.
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
ENV_FILE="$ROOT/.env"
KEY_FILE="$ROOT/data/private.pem"

if [ ! -f "$ENV_FILE" ]; then
  echo "Missing $ENV_FILE. Copy .env.example to .env and configure secrets." >&2
  exit 1
fi
if [ ! -f "$KEY_FILE" ]; then
  echo "Missing existing signing key: $KEY_FILE" >&2
  echo "Do not generate a new key during migration; restore the production key securely." >&2
  exit 1
fi
if ! grep -q '^DATABASE_URL=postgresql://' "$ENV_FILE"; then
  echo "DATABASE_URL must point to the restricted hrms_license PostgreSQL login." >&2
  exit 1
fi
if ! grep -q '^ADMIN_API_KEY=.' "$ENV_FILE"; then
  echo "ADMIN_API_KEY must be configured in .env." >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "Node.js 22+ and npm are required; install them before running this script." >&2
  exit 1
fi
(cd "$ROOT" && npm install --omit=dev --no-audit --no-fund)

chmod 600 "$ENV_FILE" "$KEY_FILE"
cat > /etc/systemd/system/hrms-license.service <<EOF
[Unit]
Description=HRMS License Server
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$(id -un)
WorkingDirectory=$ROOT
EnvironmentFile=$ENV_FILE
ExecStart=$(command -v node) server.js
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=$ROOT/data

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable hrms-license
systemctl restart hrms-license
systemctl --no-pager --full status hrms-license
