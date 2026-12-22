"""Yalnızca oyunun HTTPS kuralını ekle. Ana Caddy yapılandırmasını değiştirme."""
from http.client import HTTPConnection
from pathlib import Path
import json
import sys

ROUTES = "/config/apps/http/servers/srv0/routes/"
HOST = "vps.appnor.io"
ID = "yikim-oyun"


def request(method, path, data=None, etag=None):
    conn = HTTPConnection("localhost", 2019, timeout=5)
    try:
        headers = {"Content-Type": "application/json"}
        if etag:
            headers["If-Match"] = etag
        conn.request(method, path, json.dumps(data) if data else None, headers)
        response = conn.getresponse()
        body = response.read()
        if not 200 <= response.status < 300:
            raise RuntimeError(f"Caddy {response.status} {body[:250]!r}")
        return (json.loads(body) if body else None), response.getheader("ETag")
    finally:
        conn.close()


def main():
    routes, etag = request("GET", ROUTES)
    current = next((r for r in routes if r.get("@id") == ID), None)
    if sys.argv[1:] == ["remove"]:
        if current:
            request("DELETE", "/id/" + ID, etag=etag)
        return
    site = json.loads(Path("game.json").read_text())["apps"]["http"]["servers"]["srv0"]["routes"]
    if len(site) != 1 or site[0]["match"] != [{"host": [HOST]}]:
        raise ValueError("Beklenmeyen site")
    game = site[0]
    game["@id"] = ID
    game["match"] = [
        {"host": [HOST], "path": ["/oyun", "/oyun/*"]},
        {"host": [HOST], "path": ["/"], "method": ["GET", "HEAD"],
         "header": {"Accept": ["*text/html*"]}},
    ]
    if current == game:
        return
    if not etag:
        raise ValueError("Caddy ETag eksik")
    if current:
        request("PATCH", "/id/" + ID, game, etag)
    else:
        # Mevcut alan adı kuralından hemen önce ekle. Erken eşleşen başka
        # bir hizmet veya alan adı varsa sırası değişmesin.
        index = next(i for i, rule in enumerate(routes) if rule.get("match") == [{"host": [HOST]}])
        request("PUT", ROUTES + str(index), game, etag)
    print("Oyun yönlendirmesi güncellendi.")


if __name__ == "__main__":
    main()
