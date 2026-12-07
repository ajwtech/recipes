#!/usr/bin/env python3
"""Look up a product on Open Food Facts by barcode and print a labels-raw entry.

Same source PantryChef uses (its packages/smooth_app/lib/query/product_query.dart calls the
openfoodfacts SDK); this is a small standalone port for the recipe tooling, API v2.

  python3 tools/off_lookup.py 0022655715887 turkey >> /tmp/new.json

Prints per-serving values (as on the label) plus a "per100" block (per 100 g, the units
foods.json uses) so the entry can go in labels-raw/*.json and then through tools/merge_labels.py.
When Open Food Facts has no serving size, the entry falls back to a 100 g serving so the
per-100 g values still come through. Check it against the package before marking verified:
Open Food Facts is crowd-sourced and some entries have per-serving numbers typed as per 100 g.
Needs network access to world.openfoodfacts.org (blocked from the cloud sessions; works on a laptop).
Read-only: this never submits anything to Open Food Facts.
OFF_BASE=https://world.openfoodfacts.net reads the test server instead (basic auth off/off).

  python3 tools/off_lookup.py --check

checks every barcode in verified-foods.json against Open Food Facts and records the result in
off-products.json (found true/false, with the product name OFF shows). The build links an
ingredient to its OFF product page only when found is true. Look over any found entry whose
name doesn't match the product, and set it to false: a barcode can point at the wrong item."""
import base64, json, os, sys, urllib.request, urllib.error, datetime
BASE=os.environ.get("OFF_BASE","https://world.openfoodfacts.org").rstrip("/")
FIELDS="code,product_name,brands,quantity,serving_size,serving_quantity,nutriments,ingredients_text"
# our key -> (OFF nutriment, multiplier to our unit)
MAP={"kcal":("energy-kcal",1),"fat":("fat",1),"sat":("saturated-fat",1),"trans":("trans-fat",1),
     "chol":("cholesterol",1000),"na":("sodium",1000),"carb":("carbohydrates",1),"fib":("fiber",1),
     "sug":("sugars",1),"add":("added-sugars",1),"pro":("proteins",1),"vd":("vitamin-d",1e6),
     "ca":("calcium",1000),"fe":("iron",1000),"k":("potassium",1000)}
def lookup(code):
    url=f"{BASE}/api/v2/product/{code}.json?fields={FIELDS}"
    h={"User-Agent":"recipes-site-label-check/1.0"}
    if BASE.endswith(".net"): h["Authorization"]="Basic "+base64.b64encode(b"off:off").decode()  # test server gate
    try:
        with urllib.request.urlopen(urllib.request.Request(url,headers=h),timeout=20) as r: d=json.load(r)
    except urllib.error.HTTPError as x:
        if x.code==404: return None  # unknown barcode
        raise
    if d.get("status")!=1: return None
    return d["product"]
def entry(p,key):
    n=p.get("nutriments",{}); sg=p.get("serving_quantity")
    e={"key":key,"brand":p.get("brands",""),"product":(p.get("product_name","")+" "+p.get("quantity","")).strip(),
       "upc":p.get("code"),"serving_label":p.get("serving_size"),"serving_g":float(sg) if sg else None,
       "source_url":f"{BASE}/product/{p.get('code')}","source_type":"openfoodfacts",
       "off_used":True,"notes":f"Open Food Facts API read {datetime.date.today()}. Check against the package."}
    if not sg:  # no serving size on Open Food Facts: use 100 g so the values are not lost
        sg=100; e["serving_label"]="100 g"; e["serving_g"]=100.0
        e["notes"]+=" No serving size on Open Food Facts; serving set to 100 g."
    e["per100"]={}
    for k,(f,m) in MAP.items():
        h=n.get(f+"_100g"); v=n.get(f+"_serving")
        if v is None and h is not None: v=h*float(sg)/100
        e[k]=None if v is None else round(v*m,2)
        e["per100"][k]=None if h is None else round(h*m,2)
    return e
def check_all():
    import os
    root=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    vf=json.load(open(os.path.join(root,"verified-foods.json"))); path=os.path.join(root,"off-products.json")
    out=json.load(open(path)) if os.path.exists(path) else {}
    for k,v in vf.items():
        if k.startswith("_") or not v.get("upc"): continue
        code=str(v["upc"]).zfill(13); old=out.get(k,{})
        if old.get("code")==code and old.get("found") is False: continue   # marked wrong by hand; keep it
        try: p=lookup(code)
        except Exception as e: print(k,code,"could not check:",e); continue
        out[k]={"code":code,"found":bool(p),"checked":datetime.date.today().isoformat(),
                "off_name":(p.get("product_name","")+" - "+p.get("brands","")) if p else ""}
        print(k,code,"found" if p else "not on Open Food Facts",out[k]["off_name"])
    json.dump(out,open(path,"w"),indent=1,ensure_ascii=False)
if __name__=="__main__":
    if sys.argv[1:2]==["--check"]: check_all(); sys.exit()
    if len(sys.argv)<2: sys.exit("usage: off_lookup.py BARCODE [food-key] | --check")
    p=lookup(sys.argv[1])
    if not p: sys.exit("not on Open Food Facts: put it on the prep page's Scan these list")
    print(json.dumps(entry(p,sys.argv[2] if len(sys.argv)>2 else "new"),indent=1))
