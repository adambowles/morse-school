#!/usr/bin/env bash
set -euo pipefail
image=${1:?Provide the locally built image}
version=${2:?Provide expected version}
cid=$(docker run -d --read-only --cap-drop ALL --security-opt no-new-privileges:true -p 127.0.0.1::3000 "$image")
trap 'docker logs "$cid"; docker rm -fv "$cid" >/dev/null' EXIT
url="http://$(docker port "$cid" 3000/tcp)"
ready() {
  curl -fsS --retry 8 --retry-delay 1 --retry-all-errors "$url/api/health" |
    jq -e --arg version "$version" '.ok and .version == $version'
}
ready
test "$(docker exec "$cid" id -u)" != 0
curl -fsS "$url/" | grep -q 'Morse School'
payload=$(curl -fsS "$url/api/state" | jq '{revision,settings} | .settings.goal = 7')
curl -fsS -H 'Content-Type: application/json' -d "$payload" "$url/api/settings" >/dev/null
docker restart "$cid"
url="http://$(docker port "$cid" 3000/tcp)"
ready
curl -fsS "$url/api/state" | jq -e '.settings.goal == 7 and .revision == 1'
