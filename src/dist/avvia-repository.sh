#!/bin/sh
cd "$(dirname "$0")" || exit 1
if ! command -v java >/dev/null 2>&1; then
  echo "Java 17 o superiore non trovato. Installa un JRE/JDK (es. https://adoptium.net)."
  exit 1
fi
mkdir -p "$HOME/.repository"
nohup java -jar repository.jar >/dev/null 2>&1 &
echo "Repository in avvio..."
if command -v curl >/dev/null 2>&1; then
  i=0
  while [ "$i" -lt 60 ]; do
    for p in 8090 8091 8092 8093 8094 8095 8096 8097 8098 8099; do
      if [ "$(curl -s -m 1 "http://127.0.0.1:$p/api/ping" 2>/dev/null)" = "repository" ]; then
        echo "Repository pronto: http://localhost:$p"
        exit 0
      fi
    done
    i=$((i + 1))
    sleep 1
  done
  echo "Repository non risponde dopo 60 secondi. Controlla il log: $HOME/.repository/repository.log"
  exit 1
fi
