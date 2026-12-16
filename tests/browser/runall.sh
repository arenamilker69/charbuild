#!/bin/bash
cd "$(dirname "$0")"
mkdir -p out/logs
rm -f out/logs/_done.txt
names="$@"
if [ -z "$names" ]; then names="t3 t4 t6 t8 t9 t10 t11 t12 t13 t15 t16 t18 t19 t19b t20 t21 t22 t23 t25 t26 t27 t28 t29 t30 p4"; fi
for t in $names; do
  timeout 600 node $t.mjs > out/logs/$t.log 2>&1
  echo "$t exit $? | FAIL lines $(grep -c '^FAIL' out/logs/$t.log) | $(tail -1 out/logs/$t.log | cut -c1-100)" | tee -a out/logs/_done.txt
done
echo ALLDONE | tee -a out/logs/_done.txt
