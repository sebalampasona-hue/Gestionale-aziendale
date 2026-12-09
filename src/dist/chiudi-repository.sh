#!/bin/sh
trovata=0
for p in 8090 8091 8092 8093 8094 8095 8096 8097 8098 8099; do
  if [ "$(curl -s -m 1 "http://127.0.0.1:$p/api/ping" 2>/dev/null)" = "repository" ]; then
    curl -s -m 5 -X POST -H "X-Repository-Action: shutdown" "http://127.0.0.1:$p/api/shutdown" >/dev/null
    echo "Repository sulla porta $p chiuso."
    trovata=1
  fi
done
[ "$trovata" = "0" ] && echo "Repository non risulta in esecuzione."
exit 0
