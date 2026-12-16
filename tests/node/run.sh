#!/bin/bash
cd "$(dirname "$0")"
mkdir -p out
bad=0
run() {
  local name="$1"; shift
  "$@" > "out/$name.log" 2>&1
  local code=$? fails=$(grep -c '^FAIL' "out/$name.log")
  echo "$name | exit $code | FAIL lines $fails | $(tail -1 "out/$name.log" | cut -c1-110)"
  if [ "$code" != 0 ] || [ "$fails" != 0 ]; then bad=1; fi
}
for t in t_new t_edit t_std t_spine t_jaw t_own t_balls t_flesh_spine t_feet; do run $t node $t.js; done
for t in t_paths t_flesh equiv_rig; do run $t env LEGACY_TABLE=1 SEAMS=1 node $t.js; done
run check_refs node check_refs.js
exit $bad
