#!/usr/bin/env python3
"""Look up a product on Open Food Facts by barcode and print a labels-raw entry.

Same source PantryChef uses (its packages/smooth_app/lib/query/product_query.dart calls the
openfoodfacts SDK); this is a small standalone port for the recipe tooling, API v2.

  python3 tools/off_lookup.py 0022655715887 turkey >> /tmp/new.json

Prints per-serving values (as on the label) so the entry can go in labels-raw/*.json and
then through tools/merge_labels.py. Check it against the package before marking verified:
Open Food Facts is crowd-sourced and some entries have per-serving numbers typed as per 100 g.
Needs network access to world.openfoodfacts.org (blocked from the cloud sessions; works on a laptop).
Read-only: this never submits anything to Open Food Facts."""
import json, sys, urllib.request, datetime
FIELDS="code,product_name,brands,quantity,serving_size,serving_quantity,nutriments,ingredients_text"
# our key -> (OFF nutriment, multiplier to our unit)
MAP={"kcal":("energy-kcal",1),"fat":("fat",1),"sat":("saturated-fat",1),"trans":("trans-fat",1),
     "chol":("cholesterol",1000),"na":("sodium",1000),"carb":("carbohydrates",1),"fib":("fiber",1),
     "sug":("sugars",1),"add":("added-sugars",1),"pro":("proteins",1),"vd":("vitamin-d",1e6),
     "ca":("calcium",1000),"fe":("iron",1000),"k":("potassium",1000)}
def lookup(code):
    url=f"https://world.openfoodfacts.org/api/v2/product/{code}.json?fields={FIELDS}"
    req=urllib.request.Request(url,headers={"User-Agent":"recipes-site-label-check/1.0"})
    with urllib.request.urlopen(req,timeout=20) as r: d=json.load(r)
    if d.get("status")!=1: return None
    return d["product"]
def entry(p,key):
    n=p.get("nutriments",{}); sg=p.get("serving_quantity")
    e={"key":key,"brand":p.get("brands",""),"product":(p.get("product_name","")+" "+p.get("quantity","")).strip(),
       "upc":p.get("code"),"serving_label":p.get("serving_size"),"serving_g":float(sg) if sg else None,
       "source_url":f"https://world.openfoodfacts.org/product/{p.get('code')}","source_type":"openfoodfacts",
       "off_used":True,"notes":f"Open Food Facts API read {datetime.date.today()}. Check against the package."}
    for k,(f,m) in MAP.items():
        v=n.get(f+"_serving")
        if v is None and n.get(f+"_100g") is not None and sg: v=n[f+"_100g"]*float(sg)/100
        e[k]=None if v is None else round(v*m,2)
    return e
if __name__=="__main__":
    p=lookup(sys.argv[1])
    if not p: sys.exit("not on Open Food Facts: put it on the prep page's Scan these list")
    print(json.dumps(entry(p,sys.argv[2] if len(sys.argv)>2 else "new"),indent=1))
