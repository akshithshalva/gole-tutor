#!/bin/sh
# Downloads eSetu's published test vectors (generated from gole-core, kept in the gole-flutter repo).
# Not committed to this repository: we did not verify that file's licence, so we fetch it instead.
set -e
mkdir -p tests/data
curl -sSL -m 30 -o tests/data/gole_vectors.json \
  https://raw.githubusercontent.com/gole-number-system/gole-flutter/main/test_vectors/gole_vectors.json
python3 -c "import json;d=json.load(open('tests/data/gole_vectors.json'));print('official vectors:',len(d['vectors']))"
