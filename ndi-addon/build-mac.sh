#!/bin/bash
# Builds the NDI sender for this Mac. Needs Xcode's command line tools, not the NDI SDK.
set -e
cd "$(dirname "$0")"
NODE="$(node -p 'require("path").resolve(process.execPath,"../../include/node")')"
[ -f "$NODE/node_api.h" ] || { echo "node_api.h not found in $NODE"; exit 1; }
OUT="build/darwin-$(node -p process.arch)"; mkdir -p "$OUT"
clang++ -std=c++17 -O2 -fPIC -bundle -undefined dynamic_lookup -DNAPI_DISABLE_CPP_EXCEPTIONS -DNAPI_VERSION=8 \
  -I"$NODE" -I../node_modules/node-addon-api src/ndi_sender.cc -o "$OUT/ndi_sender.node"
echo "Built $OUT/ndi_sender.node"
