#!/usr/bin/env bash
# Bu VPS'te, oyuna ayrılan dizinin dışında sunucu dosyası yayımlama.
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 022
base=/srv/apps/yikim-oyun
units="$HOME/.config/systemd/user"
mkdir -p "$base/releases" "$units"
release=$(mktemp -d "$base/releases/$(date -u +%Y%m%d-%H%M%S)-XXXXXX")
chmod 755 "$release"
mkdir "$release"/{relay,www}
# Web kökünü yalnızca istemcinin kullandığı dosyalardan oluştur.
files=(
  LICENSE index.html menu.css hud.css city-map.css city.json istanbul.json manhattan.json
  battle-view.js bosphorus.js bridge-view.js city-map.js city-visibility.js fighters.js
  game-mt.js hero-hitbox.js hero-motion.js impact-fx.js landmarks.js menu.js midtown-streets.js
  midtown.js motion-view.js net-p2p.js net.js ordnance.js resources.js roster.js showcase.js
  sim.js sound-bank.js soundscape.js streets.js terrain.js server/protocol.js
  docs/{menu,capitol-records,istanbul-bogaz,manhattan-midtown}.jpg
  vendor/{BufferGeometryUtils.js,Sky.js,rapier.es.js,three.module.min.js,LICENSE.*}
  assets/mark.svg assets/*.jpg assets/*.png assets/nyc-blocks.bin assets/art/*.webp
  assets/fonts/*.woff2 assets/fonts/LICENSE.* sounds/*.wav
)
install -D -m644 -t "$release/relay" server/{server.js,protocol.js,package.json,package-lock.json}
npm --prefix "$release/relay" ci --omit=dev --no-audit --no-fund --ignore-scripts --prefer-offline
for file in "${files[@]}"; do
  install -Dm644 "$file" "$release/www/$file"
done
sed -i 's|https://aliozzkkan.github.io/yikim-kahramani/|https://vps.appnor.io/oyun/|g' "$release/www/index.html"
install -m644 tools/vps/route.py "$release"
caddy adapt --adapter caddyfile --config tools/vps/game.caddy > "$release/game.json"
caddy validate --config "$release/game.json" >/dev/null
install -m644 tools/vps/yikim-oyun*.service tools/vps/yikim-oyun-route.timer "$units/"
systemctl --user daemon-reload
old=$(readlink "$base/current" || true)
# Statik içerik güncellemelerinde açık maçlara dokunma.
restart=0
for file in server.js protocol.js package.json package-lock.json; do
  cmp -s "$base/current/relay/$file" "$release/relay/$file" || restart=1
done
activate() {
  ln -s "$1" "$base/.next-$$"
  mv -Tf "$base/.next-$$" "$base/current"
}
rollback() {
  if [[ -n "$old" ]]; then
    activate "$old"
    systemctl --user restart yikim-oyun.service
    systemctl --user start yikim-oyun-route.service
  else
    systemctl --user disable --now yikim-oyun-route.timer yikim-oyun.service
    (cd "$release" && python3 route.py remove)
  fi
}
activate "$release"
trap rollback ERR
systemctl --user enable yikim-oyun.service yikim-oyun-route.timer
if [[ $restart == 1 ]]; then
  systemctl --user restart yikim-oyun.service
else
  systemctl --user start yikim-oyun.service
fi
curl -fsS --retry 4 --retry-connrefused --retry-delay 1 http://127.0.0.1:8302/saglik >/dev/null
systemctl --user start yikim-oyun-route.service
curl -fsS --max-time 10 https://vps.appnor.io/oyun/ | cmp - "$release/www/index.html"
curl -fsS --max-time 10 https://vps.appnor.io/oyun/ag/saglik >/dev/null
systemctl --user start yikim-oyun-route.timer
trap - ERR
echo "Yayında https://vps.appnor.io/oyun/ ($release)"
