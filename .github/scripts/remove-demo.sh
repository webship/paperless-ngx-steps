#!/usr/bin/env bash
# Remove the demo of a line (its containers, its network, its files):   bash .github/scripts/remove-demo.sh <line>
set -uo pipefail
LINE="${1:-3.5.1}"
case "${LINE}" in 3.5.1|3.4.2) ;; *) echo "No line ${LINE}: the demo has 3.5.1 and 3.4.2." ; exit 1 ;; esac
ROOT="$(cd "$(dirname "$0")/../.." && pwd)" ; TAG="${LINE//./-}" ; NAME="paperless-ngx-steps-${TAG}"
docker rm -f "${NAME}" "${NAME}-redis" > /dev/null 2>&1 ; docker network rm "${NAME}-net" > /dev/null 2>&1
rm -rf "${ROOT}/demo-app/${TAG}"
echo "The demo of the document manager ${LINE} is removed."
