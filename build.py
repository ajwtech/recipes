#!/usr/bin/env python3
"""Build the recipe site: one page per data/*.json, index.html, menu.json.

Nutrition comes from per-100 g values in two files:
- verified-foods.json: label values for the exact products bought (brand, store, UPC,
  label serving in grams, per-100 g values, source page, date checked). Used first.
- foods.json: generic USDA FoodData Central estimates, used only where no verified
  entry exists. Look up a product only when it is new; never re-check a verified one
  unless the product or brand changes.
New labels go in labels-raw/*.json (per-serving, as printed) and tools/merge_labels.py
turns them into verified-foods.json. tools/off_lookup.py reads a barcode from Open Food
Facts (API v2). Anything not verified is listed on the prep page as "Scan these"."""
import json, glob, os, html, datetime
ROOT=os.path.dirname(os.path.abspath(__file__))
BASE="https://ajwtech.github.io/recipes/"
K=["kcal","fat","sat","trans","chol","na","carb","fib","sug","add","pro","vd","ca","fe","k"]
F=json.load(open(os.path.join(ROOT,"foods.json")))          # USDA estimates
VF=json.load(open(os.path.join(ROOT,"verified-foods.json")))  # label values, exact products
VERIFIED=set()
for k,v in VF.items():
    if k.startswith("_"): continue
    if v.get("verified") or v.get("use"): F[k]=[v["per100"].get(x) or 0 for x in K]   # best available is used too
    if v.get("verified"): VERIFIED.add(k)   # only label-checked products count as verified on the page
DV=dict(fat=78,sat=20,chol=300,na=2300,carb=275,fib=28,add=50,pro=50,vd=20,ca=1300,fe=18,k=4700)
def rnd(v,s): return round(v/s)*s
def fat(x): return rnd(x,0.5) if x<5 else round(x)
FLOOR=30  # g protein per meal (Morgan's rule)
def raw(r):
    items=[i for i in r["ingredients"] if i.get("food")]+r.get("extra",[])
    return [sum(F[i["food"]][j]*i["g"]/100 for i in items)/r["servings"] for j in range(len(K))]
def boostraw(b): return [F[b["food"]][j]*b["g"]/100 for j in range(len(K))]
def nutrition(r,boost=False):
    t=raw(r)
    if boost: t=[a+b for a,b in zip(t,boostraw(r["boost"]))]
    d=dict(zip(K,t))
    return dict(kcal=int(rnd(d["kcal"],10)),fat=fat(d["fat"]),sat=fat(d["sat"]),trans=fat(d["trans"]),chol=int(rnd(d["chol"],5)),
      na=int(rnd(d["na"],10)),carb=round(d["carb"]),fib=round(d["fib"]),sug=round(d["sug"]),add=round(d["add"]),pro=round(d["pro"]),
      vd=round(d["vd"],1),ca=int(rnd(d["ca"],10)),fe=round(d["fe"],1),k=int(rnd(d["k"],10)))
def num(v): return f"{v:,}" if isinstance(v,int) else f"{v:g}"
def pct(v,k): return f"{round(100*v/DV[k])}%"
def panel(n,servings):
    row=lambda lab,amt,dv="",cls="":f'<div class="r {cls}"><span>{lab} {amt}</span><b>{dv}</b></div>'
    return ('<section class="nf" aria-label="Nutrition Facts"><h2>Nutrition Facts</h2>'
     f'<div class="r sm">{servings} servings per recipe</div><div class="r sz"><b>Serving size</b><b>1/{servings} recipe</b></div>'
     f'<div class="r cal"><span>Amount per serving<br><b>Calories</b></span><b>{num(n["kcal"])}</b></div><div class="r dvh"><b>% Daily Value*</b></div>'
     +row("<b>Total Fat</b>",f'{num(n["fat"])} g',pct(n["fat"],"fat"))+row("Saturated Fat",f'{num(n["sat"])} g',pct(n["sat"],"sat"),"i")
     +row("<i>Trans</i> Fat",f'{num(n["trans"])} g',"","i")+row("<b>Cholesterol</b>",f'{num(n["chol"])} mg',pct(n["chol"],"chol"))
     +row("<b>Sodium</b>",f'{num(n["na"])} mg',pct(n["na"],"na"))+row("<b>Total Carbohydrate</b>",f'{n["carb"]} g',pct(n["carb"],"carb"))
     +row("Dietary Fiber",f'{n["fib"]} g',pct(n["fib"],"fib"),"i")+row("Total Sugars",f'{n["sug"]} g',"","i")
     +row(f'Includes {n["add"]} g Added Sugars',"",pct(n["add"],"add"),"ii")+row("<b>Protein</b>",f'{n["pro"]} g',"","thick")
     +row("Vitamin D",f'{num(n["vd"])} mcg',pct(n["vd"],"vd"))+row("Calcium",f'{num(n["ca"])} mg',pct(n["ca"],"ca"))
     +row("Iron",f'{num(n["fe"])} mg',pct(n["fe"],"fe"))+row("Potassium",f'{num(n["k"])} mg',pct(n["k"],"k"))
     +'<p>* The % Daily Value tells you how much a nutrient in a serving adds to a daily diet; 2,000 calories a day is used for general advice. Values are estimates from USDA nutrient data and package labels.</p></section>')
CSS=open(os.path.join(ROOT,"style.css")).read()
def page(title,body,ld=None,desc=""):
    ldj=f'<script type="application/ld+json">{json.dumps(ld,ensure_ascii=False)}</script>' if ld else ""
    return (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<title>{html.escape(title)}</title><meta name="description" content="{html.escape(desc)}">{ldj}<style>{CSS}</style></head><body><main>{body}</main></body></html>')
recipes=[]
for f in sorted(glob.glob(os.path.join(ROOT,"data","*.json"))):
    r=json.load(open(f)); r["slug"]=os.path.basename(f)[:-5]; r["nut"]=nutrition(r); r["url"]=BASE+r["slug"]+"/"
    if r.get("boost"):
        r["bnut"]=nutrition(r,True); ba=boostraw(r["boost"]); r["badds"]=dict(kcal=int(rnd(ba[0],10)),pro=round(ba[10]))
    recipes.append(r)
recipes.sort(key=lambda r:(r["batch"]==0,r["batch"],r["order"]))
for r in recipes:
    n=r["nut"]; steps=r["ahead"]+r["dinner"]
    ld={"@context":"https://schema.org","@type":"Recipe","name":r["name"],"description":r["description"],"url":r["url"],
        "recipeYield":f'{r["servings"]} servings',"recipeCategory":"Dinner","recipeCuisine":"American",
        "recipeIngredient":[i["line"] for i in r["ingredients"]],
        "recipeInstructions":[{"@type":"HowToStep","text":s} for s in steps],
        "nutrition":{"@type":"NutritionInformation","servingSize":f'1/{r["servings"]} recipe',"calories":f'{n["kcal"]} calories',
          "fatContent":f'{n["fat"]} g',"saturatedFatContent":f'{n["sat"]} g',"transFatContent":f'{n["trans"]} g',
          "cholesterolContent":f'{n["chol"]} mg',"sodiumContent":f'{n["na"]} mg',"carbohydrateContent":f'{n["carb"]} g',
          "fiberContent":f'{n["fib"]} g',"sugarContent":f'{n["sug"]} g',"proteinContent":f'{n["pro"]} g'}}
    if r.get("adapted"): ld["isBasedOn"]=r["adapted"]
    ing="".join(f'<li>{html.escape(i["line"])}</li>' for i in r["ingredients"])
    ahead=f'<h2>Make ahead</h2><ol>{"".join(f"<li>{html.escape(s)}</li>" for s in r["ahead"])}</ol>' if r["ahead"] else ""
    dn=f'<h2>{"At dinner" if r["ahead"] else "Steps"}</h2><ol start="{len(r["ahead"])+1}">{"".join(f"<li>{html.escape(s)}</li>" for s in r["dinner"])}</ol>'
    bst=""
    if r.get("boost"):
        b=r["boost"]; low=n["pro"]<FLOOR
        bst=(f'<h2>Optional protein boost</h2><p><b>{html.escape(b["name"])}:</b> {html.escape(b["line"])}. Adds {r["badds"]["pro"]} g protein and {r["badds"]["kcal"]} calories to the plate it goes on. {html.escape(b["how"])}</p>'
             f'<p>Per serving: <b>{n["pro"]} g protein</b> and {n["kcal"]:,} calories as written; <b>{r["bnut"]["pro"]} g protein</b> and {r["bnut"]["kcal"]:,} calories with a boost pack.'
             +(f' Under {FLOOR} g protein on its own, so add a boost pack to reach {FLOOR} g.' if low else '')+'</p>'
             '<p class="mute">The boost is not part of the recipe, and the Nutrition Facts show the recipe without it.</p>')
    used=sorted({i["food"] for i in r["ingredients"] if i.get("food")})
    nv=[f for f in used if f in VERIFIED]
    nu=[f for f in used if f in VF and f not in VERIFIED and VF[f].get("use")]
    nm=lambda f: html.escape(VF[f]["brand"]+" "+VF[f]["product"])
    rest=len(used)-len(nv)-len(nu)
    srcn=(f'<p class="mute">Nutrition uses package labels for {len(nv)} of {len(used)} ingredients'
          +(f' ({", ".join(nm(f) for f in nv)})' if nv else '')+'.'
          +(f' {", ".join(nm(f) for f in nu)}: best available numbers until the label is checked.' if nu else '')
          +(f' The other {rest} are USDA estimates.' if rest else '')+'</p>')
    src=srcn+(f'<p class="mute">Adapted from <a href="{html.escape(r["adapted"])}">the original recipe</a>.</p>' if r.get("adapted") else "")
    body=(f'<p class="crumb"><a href="../">All recipes</a></p><h1>{html.escape(r["name"])}</h1><p class="lede">{html.escape(r["description"])}</p>'
          f'<p class="meta"><b>{r["servings"]} servings</b> · {html.escape(r["method"])} · amounts by weight, with cups and spoons in brackets</p>'
          f'<div class="cols"><div><h2>Ingredients</h2><ul>{ing}</ul>{ahead}{dn}{bst}{src}</div>{panel(n,r["servings"])}</div>')
    os.makedirs(os.path.join(ROOT,r["slug"]),exist_ok=True)
    open(os.path.join(ROOT,r["slug"],"index.html"),"w").write(page(r["name"],body,ld,r["description"]))
groups={}
for r in recipes: groups.setdefault(r["batch"],[]).append(r)
lis=""
for b,rs in groups.items():
    lis+=f'<h2>{"Batch "+str(b) if b else "More recipes"}</h2><ul class="list">'+"".join(
        f'<li><a href="{r["slug"]}/">{html.escape(r["name"])}</a><span>{r["nut"]["kcal"]:,} cal · {r["nut"]["pro"]} g protein per serving{(" · "+str(r["bnut"]["pro"])+" g with a boost pack") if r.get("bnut") else ""}</span></li>' for r in rs)+"</ul>"
open(os.path.join(ROOT,"index.html"),"w").write(page("Recipes",'<h1>Recipes</h1><p class="lede">Meal-prep dinners with ingredients by weight and estimated nutrition per serving.</p>'+lis,desc="Meal-prep recipes"))
# menu.json: dates (America/New_York) -> recipe, for the mirror card
menu=json.load(open(os.path.join(ROOT,"menu-dates.json")))
bys={r["slug"]:r for r in recipes}
out={"updated":datetime.date.today().isoformat(),"timezone":"America/New_York","days":{}}
for day,slug in menu.items():
    r=bys[slug]; e={"name":r["name"],"url":r["url"],"servings":r["servings"],"perServing":r["nut"],"proteinFloor":FLOOR,"belowFloor":r["nut"]["pro"]<FLOOR}
    if r.get("boost"): e["boost"]={"name":r["boost"]["name"],"adds":r["badds"],"perServing":r["bnut"]}
    out["days"][day]=e
json.dump(out,open(os.path.join(ROOT,"menu.json"),"w"),indent=1)
open(os.path.join(ROOT,".nojekyll"),"w").write("")
print("built",len(recipes),"recipes")
