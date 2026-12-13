#!/usr/bin/env bash
# Starts a local SeaweedFS S3 server for CI on port 8333, with the dummy
# credentials in .github/s3-ci.json, and waits until it answers.
set -euo pipefail

docker run -d --name s3 -p 8333:8333 \
  -v "$PWD/.github/s3-ci.json:/etc/seaweedfs/s3.json:ro" \
  chrislusf/seaweedfs:4.47 server -dir=/data -s3 -s3.port=8333 -s3.config=/etc/seaweedfs/s3.json

for _ in $(seq 1 60); do
  if curl -s -o /dev/null http://localhost:8333; then
    echo "S3 server is up."
    exit 0
  fi
  sleep 1
done
echo "::error::The S3 server did not start in 60 seconds."
docker logs s3 || true
exit 1
