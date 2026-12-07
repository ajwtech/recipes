#!/usr/bin/env python3
"""Turn label lookups (labels-raw/*.json, one entry per product, per-serving label values)
into verified-foods.json (per-100 g values the build reads).

Rules:
- per 100 g = label value / label serving grams x 100.
- A blank field takes the USDA value from foods.json.
- A printed 0 means "under the label's rounding threshold", so it takes the USDA value,
  capped at that threshold (e.g. under 0.5 g per serving).
- cooked_basis_yield: label printed per cooked weight; multiply by the yield to get raw.
- verified: true only when the numbers come from the product's own label (Open Food Facts
  matching the brand or a store's label, the brand's page, or a label photo).
  Best-available values (third-party sites, a sister product) are still used ("use": true)
  but flagged scan: true, so they go on the prep day's "Scan these" list."""
import json, os, glob
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
K=["kcal","fat","sat","trans","chol","na","carb","fib","sug","add","pro","vd","ca","fe","k"]
# per-serving value below which a label prints 0
THR=dict(kcal=4.9,fat=.49,sat=.49,trans=.49,chol=1.9,na=4.9,carb=.49,fib=.49,sug=.49,add=.49,pro=.49,vd=.39,ca=25,fe=.35,k=93)
USDA=json.load(open(os.path.join(ROOT,"foods.json")))
OUT=os.path.join(ROOT,"verified-foods.json")
old=json.load(open(OUT)) if os.path.exists(OUT) else {}
VERIFIED_TYPES={"openfoodfacts","retailer","brand","label photo"}
def per100(e):
    sg=e["serving_g"]; y=e.get("cooked_basis_yield",1)
    u=dict(zip(K,USDA.get(e["key"],[0]*len(K))))
    p={}
    for k in K:
        if "per100" in e and e["per100"].get(k) is not None: v=e["per100"][k]; lab=v*sg/100
        else:
            lab=e.get(k)
            v=None if lab is None else lab/sg*100*y
        if v is None: v=u[k]
        elif lab==0 and u[k]>0: v=min(u[k],THR[k]/sg*100)
        p[k]=round(v,3)
    return p
out={"_readme":old.get("_readme") or ("Label values for the exact products bought. Key = the food id used in data/*.json. "
     "per100 = per 100 g as bought (raw). verified true = from the product's own label; use true + verified false = best available, "
     "on the prep page's Scan these list until a label photo comes back. submit_off stays false unless the household says yes. "
     "Made by tools/merge_labels.py from labels-raw/*.json.")}
for f in sorted(glob.glob(os.path.join(ROOT,"labels-raw","*.json"))):
    for e in json.load(open(f)):
        k=e["key"]
        if k in old and old[k].get("source_type")=="label photo": out[k]=old[k]; continue  # never overwrite a photo
        ver=bool(e.get("verified", e.get("source_type") in VERIFIED_TYPES))
        out[k]=dict(brand=e["brand"],product=e["product"],store=e.get("store"),upc=e.get("upc"),
            serving_label=e.get("serving_label"),serving_g=e["serving_g"],per100=per100(e),
            source_type=e.get("source_type"),source_url=e.get("source_url"),off_used=e.get("off_used",False),
            verified=ver,use=True,scan=not ver and not e.get("no_scan"),no_scan=bool(e.get("no_scan")),submit_off=False,checked="2026-12-06",notes=e.get("notes",""))
for k,v in old.items():
    if k not in out: out[k]=v
json.dump(out,open(OUT,"w"),indent=1)
print({k:("V" if v["verified"] else "scan") for k,v in out.items() if not k.startswith("_")})
