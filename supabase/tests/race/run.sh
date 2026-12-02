#!/usr/bin/env bash
# Runs every two-session race test against the local stack that is already
# running (CI starts one). It never touches a hosted project: the address is
# fixed to this machine in lib.sh.

here="$(cd "$(dirname "$0")" && pwd)"
status=0
for script in "$here"/tc_*.sh; do
  bash "$script" || status=1
done
exit "$status"
