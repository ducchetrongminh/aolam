#!/bin/bash
cd /home/user/eval
python3 -c "import json;[print(' '.join(w)) for w in json.load(open('mapping.json'))['waves'][1:]]" | while read -a w; do
  for rid in "${w[@]}"; do
    read cond task < <(python3 -c "import json;m=json.load(open('mapping.json'))['map']['$rid'];print(m['cond'],m['task'])")
    python3 run.py $rid $cond $task > runs/$rid.log 2>&1 < /dev/null &
  done
  wait
  echo "wave done: ${w[*]} $(date +%T)"
done
