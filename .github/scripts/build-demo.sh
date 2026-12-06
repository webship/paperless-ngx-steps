#!/usr/bin/env bash
# The demo of this pack's own suite: the document manager's official image on GHCR, by digest (its web server, its
# task worker, its consumer and its scheduler in one container), with Redis by digest beside it as its task broker, on
# a network of their own, both capped (the app at 1280 MB: it touches 1 GB during its first migrations). Its database is its own SQLite file (PostgreSQL would be one more server for a
# demo of a few documents). Its web server, task worker and consumer are kept to one process each.
# The admin and a reader (one password, from a file only you can read, never on a command line) and the filing come
# from demo/paperless-demo.py; the sample documents are made here by demo/make-documents.py (nothing is fetched from
# anywhere) and consumed by the document manager itself, through its consume folder.
#   PAPERLESS_DEMO_PASSWORD_FILE=… PAPERLESS_DEMO_SECRET_FILE=… bash .github/scripts/build-demo.sh <line>   (3.5.1, 3.4.2)
set -uo pipefail
LINE="${1:-3.5.1}"
case "${LINE}" in
  3.5.1) IMAGE='ghcr.io/paperless-ngx/paperless-ngx@sha256:8508853b8a0f8394074260957d0be186c8c64f346973b24a7583de4580f306b9' ; PORT=8790 ;;
  3.4.2) IMAGE='ghcr.io/paperless-ngx/paperless-ngx@sha256:d704e84f88300eb6ab001ab15720a2330ff99169cf9f94d6b8fcc44b63a84c84' ; PORT=8791 ;;
  *) echo "No line ${LINE}: the demo has 3.5.1 and 3.4.2." ; exit 1 ;;
esac
REDIS='docker.io/library/redis@sha256:c64b96d6536e15e0ab770ad32fd52e8022ba87cd2c3bcc97c031e50a75176ad3'   # 8.4.9-alpine
MEMORY="${PAPERLESS_DEMO_MEMORY:-1280m}"
for f in "${PAPERLESS_DEMO_PASSWORD_FILE:-}" "${PAPERLESS_DEMO_SECRET_FILE:-}" ; do
  [ -n "${f}" ] && [ -s "${f}" ] || { echo "Set PAPERLESS_DEMO_PASSWORD_FILE and PAPERLESS_DEMO_SECRET_FILE to files only you can read (the users' password, 12 characters or more; the app's secret, 50 or more)." ; exit 1 ; }
done
[ "$(wc -c < "${PAPERLESS_DEMO_SECRET_FILE}")" -ge 50 ] || { echo "The app's secret must be 50 characters or more." ; exit 1 ; }
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TAG="${LINE//./-}" ; NAME="paperless-ngx-steps-${TAG}" ; NET="${NAME}-net" ; DIR="${ROOT}/demo-app/${TAG}"
docker rm -f "${NAME}" "${NAME}-redis" > /dev/null 2>&1 ; docker network rm "${NET}" > /dev/null 2>&1
rm -rf "${DIR}" ; mkdir -p "${DIR}/documents" ; chmod 700 "${DIR}"
( umask 077
  { echo 'PAPERLESS_REDIS=redis://redis:6379' ; echo "PAPERLESS_SECRET_KEY=$(tr -d '\n' < "${PAPERLESS_DEMO_SECRET_FILE}")"
    echo "PAPERLESS_URL=http://127.0.0.1:${PORT}" ; echo 'PAPERLESS_TIME_ZONE=UTC' ; echo 'PAPERLESS_OCR_LANGUAGE=eng'
    echo 'PAPERLESS_WEBSERVER_WORKERS=1' ; echo 'PAPERLESS_TASK_WORKERS=1' ; echo 'PAPERLESS_THREADS_PER_WORKER=1'
    echo 'PAPERLESS_CONSUMER_POLLING=5' ; echo 'PAPERLESS_ENABLE_UPDATE_CHECK=false' ; echo 'PAPERLESS_AI_ENABLED=false'
    echo "USERMAP_UID=$(id -u)" ; echo "USERMAP_GID=$(id -g)" ; } > "${DIR}/paperless.env" )
python3 -I "${ROOT}/demo/make-documents.py" "${DIR}/documents" > /dev/null || exit 1
docker network create "${NET}" > /dev/null || exit 1
docker run -d --name "${NAME}-redis" --network "${NET}" --network-alias redis --memory 64m --memory-swap 64m "${REDIS}" > /dev/null || exit 1
docker run -d --name "${NAME}" --network "${NET}" --memory "${MEMORY}" --memory-swap "${MEMORY}" -p "127.0.0.1:${PORT}:8000" \
  --env-file "${DIR}/paperless.env" "${IMAGE}" > /dev/null || exit 1
for i in $(seq 1 180) ; do
  [ "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${PORT}/accounts/login/")" = 200 ] && break ; sleep 2
done
docker cp "${ROOT}/demo/paperless-demo.py" "${NAME}:/tmp/paperless-demo.py" > /dev/null || exit 1
docker exec -i -u paperless "${NAME}" python3 manage.py shell -c "exec(open('/tmp/paperless-demo.py').read())" < "${PAPERLESS_DEMO_PASSWORD_FILE}" 2>&1 | grep -E '^The demo:|Error|error' | sed -E 's/[0-9a-f]{32,}/…/g'
# The sample documents, consumed by the document manager itself: copied into its consume folder, then waited for.
for f in "${DIR}"/documents/*.pdf ; do docker cp "${f}" "${NAME}:/usr/src/paperless/consume/" > /dev/null || exit 1 ; done
docker exec "${NAME}" chown -R paperless:paperless /usr/src/paperless/consume > /dev/null 2>&1
want=$(ls "${DIR}"/documents/*.pdf | wc -l)
for i in $(seq 1 120) ; do
  have=$(docker exec -u paperless "${NAME}" python3 manage.py shell -c "from documents.models import Document; print(Document.objects.count())" 2>/dev/null | tail -1)
  [ "${have:-0}" -ge "${want}" ] && break ; sleep 3
done
echo "The demo: ${have:-0} of ${want} sample documents consumed."
if [ "${have:-0}" -ge "${want}" ] && [ "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${PORT}/accounts/login/")" = 200 ] ; then
  echo "The demo of the document manager ${LINE} is up at http://127.0.0.1:${PORT} (the users admin and reader)." ; exit 0
fi
echo "The demo of the document manager ${LINE} did not come up." ; docker logs --tail 40 "${NAME}" 2>&1 | sed -E 's/[0-9a-f]{32,}/…/g' ; exit 1
