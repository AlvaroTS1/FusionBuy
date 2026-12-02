"""
Captura as respostas REAIS de /api/search (produção ou local) para a bateria
de qualidade de busca e grava como fixture. Só lê o JSON — nunca abre link
de compra, então não gera clique de afiliado.

Uso: python scripts/search-quality/capture-fixtures.py https://fusionbuy.atssistemas.ia.br [nome]
Grava fixtures/<nome>-AAAAMMDD.json (padrão: baseline). Nunca sobrescreve um
arquivo existente — acrescenta -2, -3… (em 02/12 a baseline foi sobrescrita).
Guarda também os descartes (qualityDiscarded) e os achados brutos por fonte.
"""
import json, sys, time, urllib.request, pathlib

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000").rstrip("/")
NAME = sys.argv[2] if len(sys.argv) > 2 else "baseline"
HERE = pathlib.Path(__file__).parent
cases = json.loads((HERE / "cases.json").read_text(encoding="utf-8"))
out = {"base": BASE, "capturedAt": time.strftime("%Y-%m-%dT%H:%M:%S%z"), "cases": {}}

KEEP_OFFER = ("id", "store", "connector", "priceBRL", "url", "inStock", "freeShipping", "installments")
for c in cases:
    q = c["q"]
    body = json.dumps({"text": q}).encode("utf-8")
    req = urllib.request.Request(f"{BASE}/api/search", data=body, headers={"content-type": "application/json"})
    t0 = time.time()
    try:
        j = json.load(urllib.request.urlopen(req, timeout=60))
        err = None
    except Exception as e:  # noqa: BLE001
        j, err = {}, str(e)
    ms = int((time.time() - t0) * 1000)
    results = []
    for p in j.get("results", []):
        results.append({
            "id": p["id"], "title": p["title"], "description": "",
            "brand": p.get("brand"), "category": p.get("category"), "imageUrl": "",
            "attributes": p.get("attributes", {}), "rating": p.get("rating", 0),
            "ratingCount": p.get("ratingCount", 0), "popularity": p.get("popularity", 0),
            "offers": [{k: o.get(k) for k in KEEP_OFFER} for o in p.get("offers", [])],
            "_score": p.get("_score"),
        })
    out["cases"][q] = {
        "ms": ms, "error": err, "effectiveQuery": j.get("effectiveQuery"),
        "keywords": (j.get("intent") or {}).get("keywords"), "brand": (j.get("intent") or {}).get("brand"),
        "priceMax": (j.get("intent") or {}).get("priceMax"),
        "shortcuts": {k: bool(j.get(k)) for k in ("amazonSearch", "aliexpressSearch", "mercadolivreSearch")},
        "found": (j.get("sources") or {}).get("found"),
        "discoverMs": (j.get("timings") or {}).get("discoverMs"),
        "shortcutsFirst": j.get("shortcutsFirst"),
        "discarded": j.get("qualityDiscarded") or [],
        "results": results,
    }
    print(f"{len(results):4d}  {ms:6d} ms  {q}", flush=True)

dest = HERE / "fixtures" / f"{NAME}-{time.strftime('%Y%m%d')}.json"
n = 2
while dest.exists():
    dest = HERE / "fixtures" / f"{NAME}-{time.strftime('%Y%m%d')}-{n}.json"
    n += 1
dest.parent.mkdir(exist_ok=True)
dest.write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")
print("salvo:", dest)
