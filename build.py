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
Facts (API v2). off-products.json records which barcodes have a matching Open Food Facts
product page; only those ingredients link to it.

Meal-prep batches live in data/batches/<slug>.json and render to batches/<slug>/: the
recipes in cooking order (Dinner 1, 2, ...), shopping list, equipment, prep steps by
station with tick boxes, and a printable kit card per recipe. A recipe names its batch by
slug ("batch": "<slug>")."""
import json, glob, os, re, html, datetime, shutil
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
OFFP=json.load(open(os.path.join(ROOT,"off-products.json")))

# Meal photos: images/meals/<slug>.png (made on the owner's PC and committed there; never
# edit that folder here). Where Pillow is installed, the build writes small WebP copies to
# images/web/ (1200 px hero, 480 px thumbnail) and the pages use them; without Pillow they
# use committed WebP copies if present, else the PNG. No photo: the page has no image.
import struct
try:
    from PIL import Image
except ImportError:
    Image=None
def _pngsize(fp):
    with open(fp,"rb") as fh: h=fh.read(24)
    return struct.unpack(">II",h[16:24]) if h[:8]==b"\x89PNG\r\n\x1a\n" else (1200,900)
def _webp(src,dst,w):
    if Image and (not os.path.exists(dst) or os.path.getmtime(dst)<os.path.getmtime(src)):
        os.makedirs(os.path.dirname(dst),exist_ok=True)
        im=Image.open(src).convert("RGB")
        if im.width>w: im=im.resize((w,round(im.height*w/im.width)),Image.LANCZOS)
        im.save(dst,"WEBP",quality=80,method=6)
    if os.path.exists(dst):
        if Image:
            with Image.open(dst) as im: return im.size
        return None
    return None
PHOTOS={}
def photo(slug):
    """{"hero":(path,w,h),"thumb":(path,w,h)} with paths relative to the site root, or None."""
    if slug in PHOTOS: return PHOTOS[slug]
    src=os.path.join(ROOT,"images","meals",slug+".png"); out=None
    if os.path.exists(src):
        out={}
        for kind,w in (("hero",1200),("thumb",480)):
            rel=f"images/web/{slug}{'' if kind=='hero' else '-thumb'}.webp"
            sz=_webp(src,os.path.join(ROOT,rel),w)
            if sz is None and os.path.exists(os.path.join(ROOT,rel)): sz=(w,w)   # committed copy, no Pillow to measure it
            if sz: out[kind]=(rel,)+tuple(sz)
            else:
                pw,ph=_pngsize(src); out[kind]=(f"images/meals/{slug}.png",pw,ph)
    PHOTOS[slug]=out; return out
def img(slug,kind,root,alt,cls,lazy=True):
    p=photo(slug)
    if not p: return ""
    rel,w,h=p[kind]
    return (f'<img class="{cls}" src="{root}{rel}" width="{w}" height="{h}" alt="{html.escape(alt)}" decoding="async"'
            +(' loading="lazy"' if lazy else ' fetchpriority="high"')+'>')
def off_url(food):
    e=OFFP.get(food) if food else None
    return f"https://world.openfoodfacts.org/product/{e['code']}" if e and e.get("found") is True else None
def prodnote(food):
    """Barcode and Open Food Facts status for the exact product bought, shown under an ingredient."""
    v=VF.get(food) if food else None
    if not v or not isinstance(v,dict) or not v.get("brand"): return ""
    upc=v.get("upc"); e=OFFP.get(food,{})
    if not upc: t="No barcode on file yet: scan the package"
    else:
        code=str(upc).zfill(13); t=f"UPC {code}"
        if e.get("found") is True: return f' <span class="upc">{t}</span>{offlink(food)}'
        t+=" · barcode doesn't match on Open Food Facts, check it on the package" if e.get("found") is False else " · not confirmed on Open Food Facts"
    return f' <span class="upc">{html.escape(t)}</span>'
def bought(food):
    v=VF.get(food) if food else None
    return f'<span class="pk">{html.escape(v["brand"]+" "+v["product"])}</span>' if isinstance(v,dict) and v.get("brand") else ""
def trk(i):
    """The common product a food log matches, when it differs from what we buy."""
    t=i.get("track")
    if not t: return ""
    m=re.match(r"^[\d.]+ g \([^)]*\) ",t); t=t[m.end():] if m else t
    return f' <span class="upc">· logs as {html.escape(t.split(",")[0])}</span>'
def offlink(food):
    u=off_url(food)
    return f' <a class="off" href="{u}" title="Product page on Open Food Facts">Open Food Facts</a>' if u else ""
DV=dict(fat=78,sat=20,chol=300,na=2300,carb=275,fib=28,add=50,pro=50,vd=20,ca=1300,fe=18,k=4700)
def rnd(v,s): return round(v/s)*s
def fat(x): return rnd(x,0.5) if x<5 else round(x)
FLOOR=30  # g protein per meal: the household floor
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
FONTS=('<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
       '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Unbounded:wght@600;700&family=Manrope:wght@400;600;700;800&display=swap">')
def page(title,body,ld=None,desc="",mode="plan",root=""):
    ldj=f'<script type="application/ld+json">{json.dumps(ld,ensure_ascii=False)}</script>' if ld else ""
    site=(f'<div class="aura" aria-hidden="true"></div><header class="site noprint"><a class="brand" href="{root or "./"}"><i></i>Recipes<span>.</span></a>'
          f'<nav aria-label="Site"><a href="{root}#plans">Plans</a><a href="{root}agents/">For AI agents</a></nav></header>')
    return (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<meta name="color-scheme" content="light dark"><meta name="theme-color" content="#120f0d" media="(prefers-color-scheme: dark)"><meta name="theme-color" content="#fbfaf7" media="(prefers-color-scheme: light)">'
            f'<title>{html.escape(title)}</title><meta name="description" content="{html.escape(desc)}">{ldj}{FONTS}<style>{CSS}</style></head><body data-mode="{mode}">{site}<main>{body}</main></body></html>')
batches=[]
for f in sorted(glob.glob(os.path.join(ROOT,"data","batches","*.json"))):
    b=json.load(open(f)); b["slug"]=os.path.basename(f)[:-5]; b["url"]=BASE+"batches/"+b["slug"]+"/"; batches.append(b)
BY={b["slug"]:b for b in batches}
recipes=[]
for f in sorted(glob.glob(os.path.join(ROOT,"data","*.json"))):
    r=json.load(open(f)); r["slug"]=os.path.basename(f)[:-5]; r["nut"]=nutrition(r); r["url"]=BASE+r["slug"]+"/"
    if r.get("boost"):
        r["bnut"]=nutrition(r,True); ba=boostraw(r["boost"]); r["badds"]=dict(kcal=int(rnd(ba[0],10)),pro=round(ba[10]))
    recipes.append(r)
for r in recipes:
    b=r.get("batch")
    if b and b not in BY: raise SystemExit(f'{r["slug"]}: batch "{b}" has no data/batches/{b}.json')
    if b and r["slug"] not in BY[b]["recipes"]: raise SystemExit(f'{r["slug"]} names batch {b} but is not in its recipes list')
    r["dinner_no"]=BY[b]["recipes"].index(r["slug"])+1 if b else None
for b in batches:
    for s in b["recipes"]:
        if not any(r["slug"]==s for r in recipes): raise SystemExit(f'batch {b["slug"]}: no recipe {s}')
BORDER={b["slug"]:i for i,b in enumerate(batches)}
# Scan these: every product the batch uses that has no barcode on file in verified-foods.json
# gets its own prep step, so future batches pick it up automatically.
def scan_stage(b):
    used=[]
    for s in b["recipes"]:
        for i in next(r for r in recipes if r["slug"]==s)["ingredients"]:
            f=i.get("food")
            if f and f in VF and not VF[f].get("upc") and not VF[f].get("no_scan") and f not in used: used.append(f)
    if not used: return None
    steps=[]
    for f in used:
        v=VF[f]; name=(v.get("brand","")+" "+v.get("product","")).replace(" (raw)","").strip()
        steps.append([f"Scan the {name.split(',')[0]}", f"Photo the barcode and the Nutrition Facts panel of the {name}, and upload them in this chat."])
    return {"name":"Scan these","note":"These products have no barcode on file yet. One photo of the barcode and one of the Nutrition Facts panel for each.","steps":steps}
for b in batches:
    sc=scan_stage(b)
    if sc and not any(st["name"]=="Scan these" for st in b["stages"]): b["stages"].insert(1,sc)
recipes.sort(key=lambda r:(r.get("batch") is None,BORDER.get(r.get("batch"),0),r["dinner_no"] or 0,r["name"]))
for r in recipes:
    n=r["nut"]; steps=r["ahead"]+r["dinner"]
    ld={"@context":"https://schema.org","@type":"Recipe","name":r["name"],"description":r["description"],"url":r["url"],
        "recipeYield":f'{r["servings"]} servings',"recipeCategory":"Dinner","recipeCuisine":"American",
        "recipeIngredient":[i.get("track",i["line"]) for i in r["ingredients"]],   # "track" = a widely listed product, so food-log importers match it
        "recipeInstructions":[{"@type":"HowToStep","text":s} for s in steps],
        "nutrition":{"@type":"NutritionInformation","servingSize":f'1/{r["servings"]} recipe',"calories":f'{n["kcal"]} calories',
          "fatContent":f'{n["fat"]} g',"saturatedFatContent":f'{n["sat"]} g',"transFatContent":f'{n["trans"]} g',
          "cholesterolContent":f'{n["chol"]} mg',"sodiumContent":f'{n["na"]} mg',"carbohydrateContent":f'{n["carb"]} g',
          "fiberContent":f'{n["fib"]} g',"sugarContent":f'{n["sug"]} g',"proteinContent":f'{n["pro"]} g'}}
    if r.get("adapted"): ld["isBasedOn"]=r["adapted"]
    ing="".join(f'<li>{html.escape(i["line"])}{prodnote(i.get("food"))}{trk(i)}</li>' for i in r["ingredients"])
    ahead=f'<h2>Make ahead</h2><ol>{"".join(f"<li>{html.escape(s)}</li>" for s in r["ahead"])}</ol>' if r["ahead"] else ""
    eqh=f'<h2>What you\'ll need</h2><ul class="eq">{"".join(f"<li>{html.escape(x)}</li>" for x in r.get("equipment",[]))}</ul>' if r.get("equipment") else ""
    dn=eqh+f'<h2>{"At dinner" if r["ahead"] else "Steps"}</h2><ol start="{len(r["ahead"])+1}">{"".join(f"<li>{html.escape(s)}</li>" for s in r["dinner"])}</ol>'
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
    inb=""
    if r.get("batch"):
        bb=BY[r["batch"]]
        inb=f'<p class="inbatch">{"Proposed: dinner" if bb.get("proposed") else "Dinner"} {r["dinner_no"]} of <a href="../batches/{bb["slug"]}/">{html.escape(bb["name"])}</a>, a {len(bb["recipes"])}-dinner meal-prep plan</p>'
    body=(f'<p class="crumb"><a href="../">All recipes</a></p>{inb}<h1>{html.escape(r["name"])}</h1>'+img(r["slug"],"hero","../",r["name"],"hero-photo",False)+f'<p class="lede">{html.escape(r["description"])}</p>'
          f'<p class="meta"><b>{r["servings"]} servings</b> · {html.escape(r["method"])} · amounts by weight, with cups and spoons in brackets</p>'
          f'<ul class="stats rstats noprint"><li><b>{n["pro"]} g</b>protein per serving</li><li><b>{n["kcal"]:,}</b>calories per serving</li>'
          +(f'<li><b>{r["bnut"]["pro"]} g</b>protein with a boost pack</li>' if r.get("bnut") else '')
          +f'<li><b>{len(r["ingredients"])}</b>ingredients</li><li><b>{len(steps)}</b>steps</li></ul>'
          f'<div class="cols"><div><h2>Ingredients</h2><ul>{ing}</ul>{ahead}{dn}{bst}{src}</div>{panel(n,r["servings"])}</div>')
    os.makedirs(os.path.join(ROOT,r["slug"]),exist_ok=True)
    open(os.path.join(ROOT,r["slug"],"index.html"),"w").write(page(r["name"],body,ld,r["description"],"cook","../"))
E=html.escape
BYR={r["slug"]:r for r in recipes}
JS="""<script>(()=>{const KEY="prep:"+document.body.dataset.batch;let d={};try{d=JSON.parse(localStorage.getItem(KEY)||"{}")}catch(e){}
const bx=[...document.querySelectorAll(".steps input")],cnt=document.getElementById("cnt"),bar=document.getElementById("bar"),nx=document.getElementById("nextup");
function upd(){let n=0;bx.forEach(b=>{b.checked=!!d[b.id];b.closest("li").classList.toggle("done",b.checked);if(b.checked)n++});cnt.textContent=n+" / "+bx.length;bar.style.width=(100*n/bx.length)+"%";
const k=bx.find(b=>!b.checked);nx.textContent=k?"Next: "+k.dataset.t:"All done. Kits in the fridge, meat where its card says."}
document.addEventListener("change",e=>{if(!e.target.matches(".steps input"))return;d[e.target.id]=e.target.checked;try{localStorage.setItem(KEY,JSON.stringify(d))}catch(_){}upd()});
document.getElementById("reset").onclick=()=>{d={};try{localStorage.removeItem(KEY)}catch(_){}upd()};
document.querySelectorAll("[data-print]").forEach(b=>b.onclick=()=>{document.body.dataset.only=b.dataset.print;window.print()});
window.addEventListener("afterprint",()=>{delete document.body.dataset.only});upd()})()</script>"""
def rich(t):
    # Detail text: one line per paragraph, lines starting "- " become a list.
    out=[];ul=[]
    for ln in t.split("\n"):
        ln=ln.strip()
        if not ln: continue
        if ln.startswith("- "): ul.append(f"<li>{E(ln[2:])}</li>"); continue
        if ul: out.append("<ul class=dl>"+"".join(ul)+"</ul>"); ul=[]
        out.append(f"<span class={'dh' if ln.endswith(':') else 'dp'}>{E(ln)}</span>")
    if ul: out.append("<ul class=dl>"+"".join(ul)+"</ul>")
    return "".join(out)
DAYN={"Mon":"Monday","Tue":"Tuesday","Wed":"Wednesday","Thu":"Thursday","Fri":"Friday","Sat":"Saturday","Sun":"Sunday"}
WK=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"]
def night_before(dy):
    return WK[WK.index(dy)-1] if dy in WK else None
def first_sentence(t):
    m=re.match(r'(.+?[.!?])(\s|$)',t.strip()); return m.group(1) if m else t
def batch_page(b):
    rs=[BYR[x] for x in b["recipes"]]; n=len(rs)
    avgp=round(sum(r["nut"]["pro"] for r in rs)/n); avgk=int(rnd(sum(r["nut"]["kcal"] for r in rs)/n,10))
    nsteps=sum(len(st["steps"]) for st in b["stages"])
    days=b.get("days") or [f"Dinner {i}" for i in range(1,n+1)]; dates=b.get("dates") or days
    proposed=bool(b.get("proposed"))
    menu=""
    for i,r in enumerate(rs,1):
        bp=f' · {r["bnut"]["pro"]} g with a boost pack' if r.get("bnut") else ""
        menu+=(f'<li class="course{" has-photo" if photo(r["slug"]) else ""}"><a href="../../{r["slug"]}/">'+img(r["slug"],"hero","../../",r["name"],"course-photo")
               +f'<span class="cday">{E(dates[i-1])}</span><h3>{E(r["name"])}</h3><p>{E(first_sentence(r["description"]))}</p>'
               f'<p class="cnut">{r["nut"]["kcal"]:,} cal · {r["nut"]["pro"]} g protein per plate{bp}</p></a></li>')
    shop=""
    for sec in b["shopping"]:
        rows="".join(f'<tr><td>{E(it[0])}{bought(it[3] if len(it)>3 else "")}{offlink(it[3] if len(it)>3 else "")}</td><td class="w">{E(it[1])}</td><td>{E(it[2])}</td></tr>' for it in sec["items"])
        shop+=f'<div class="shopsec"><h3>{E(sec["section"])}{" <span class=tag>optional</span>" if sec.get("optional") else ""}</h3><table><tr><th>Item</th><th>Amount</th><th>For</th></tr>{rows}</table></div>'
    stages=""; k=0
    for si,st in enumerate(b["stages"]):
        lis=""
        for t,dsc in st["steps"]:
            k+=1; sid=f"s{si}-{E(t.lower().replace(' ','-'))[:30]}"
            lis+=f'<li><label><input type="checkbox" id="{sid}" data-t="{E(t)}"><span class="t"><b>{E(t)}</b>{f"<span class=d>{rich(dsc)}</span>" if dsc else ""}</span></label></li>'
        tags=(' <span class="tag raw">raw meat</span>' if st.get("raw") else "")+(' <span class="tag">optional</span>' if st.get("optional") else "")
        note=f'<p class="mute">{E(st["note"])}</p>' if st.get("note") else ""
        stages+=f'<div class="stage"><h3>{si+1}. {E(st["name"])}{tags}</h3>{note}<ol class="steps">{lis}</ol></div>'
    kits=""
    for i,r in enumerate(rs,1):
        kt=b["kits"][r["slug"]]; fz=kt["meat"]=="freezer"
        parts="".join(f'<li><span class="n">{j}</span><span>{E(p[0])}<span class="pk">{E(p[1])}{", stored outside the kit" if j==1 else ", in the kit"}</span></span></li>' for j,p in enumerate(kt["parts"],1))
        nxt=rs[i] if i<n else None
        nb=night_before(days[i]) if nxt else None
        after=(f'<p class="after">After dinner: move Dinner {i+1}\'s meat bag from the freezer to the fridge.</p>' if nxt and b["kits"][nxt["slug"]]["meat"]=="freezer" and (nb is None or nb==days[i-1]) else
               f'<p class="after">{E(DAYN.get(nb,nb))} night: move Dinner {i+1}\'s meat bag from the freezer to the fridge.</p>' if nxt and b["kits"][nxt["slug"]]["meat"]=="freezer" else "")
        bst=f'<p class="bst">Optional: stir in a protein boost pack (+{r["badds"]["pro"]} g protein, +{r["badds"]["kcal"]} cal per plate).</p>' if r.get("badds") else ""
        eqk=f'<div class="kiteq"><strong>What you\'ll need</strong><ul>{"".join(f"<li>{E(x)}</li>" for x in r.get("equipment",[]))}</ul></div>' if r.get("equipment") else ""
        kits+=(f'<article class="kit" id="kit{i}"><div class="kh"><div><span class="dno">Dinner {i}</span><h3><a href="../../{r["slug"]}/">{E(r["name"])}</a></h3></div>'
               f'<span class="where {"fz" if fz else "fr"}">{"Meat: freezer, thaw overnight in the fridge" if fz else "Meat: fridge"}</span></div>'
               f'<div class="kb"><div><ul class="bags">{parts}</ul><div class="label"><strong>Label: Dinner {i}, {E(r["name"])}</strong><ol>{"".join(f"<li>{E(x)}</li>" for x in kt["steps"])}</ol>{bst}{after}</div>{eqk}'
               f'<button type="button" class="pbtn noprint" data-print="kit{i}">Print this card</button></div>{panel(r["nut"],r["servings"])}</div></article>')
    boost=""
    br=next((r for r in rs if r.get("badds")),None)
    if br:
        bb=br["boost"]
        boost=(f'<section><h2>Optional protein boost</h2><p>{E(bb["name"])}: {E(bb["line"])}. Each pack adds about {br["badds"]["pro"]} g protein and {br["badds"]["kcal"]} calories to one plate. {E(bb["how"])}</p>'
               '<p class="mute">The boost is never part of a recipe. Nutrition Facts on the kit cards show each dinner without it.</p></section>')
    hl="".join(f"<li>{E(x)}</li>" for x in b.get("highlights",[]))
    head=(f'<p class="crumb noprint"><a href="../../">All recipes</a></p>'
      f'<header class="hero noprint"><p class="eyebrow">{"Proposed menu, not yet approved" if proposed else "Meal-prep plan"}</p><h1>{E(b["name"])}</h1><p class="lede big">{E(b["tagline"])}</p></header>'
      f'<section class="noprint"><h2>{"On the menu" if not proposed else "Proposed dinners"}</h2><ol class="courses">{menu}</ol>'
      f'<ul class="stats"><li><b>{n}</b>dinners</li><li><b>{b["servings"]}</b>plates each</li><li><b>{avgp} g</b>protein per plate, on average</li><li><b>{avgk:,}</b>calories per plate, on average</li>'
      +("" if proposed else f'<li><b>{nsteps}</b>prep steps</li>')+'</ul></section>')
    if proposed:
        body=head+(f'<section class="noprint"><p>{E(b["description"])}</p><p class="mute">This menu is a proposal. The shopping list, prep steps and kit cards appear here once it is approved.</p></section>')
        out=page(b["name"]+" (proposed menu)",body,None,b["tagline"],"prep","../../")
        os.makedirs(os.path.join(ROOT,"batches",b["slug"]),exist_ok=True)
        open(os.path.join(ROOT,"batches",b["slug"],"index.html"),"w").write(out); return
    body=(head+f'<section class="noprint"><p>{E(b["description"])}</p><ul class="ticks">{hl}</ul></section>'
      f'<section class="noprint"><h2>What you need</h2><div class="two"><div><h3>Equipment</h3><ul>{"".join(f"<li>{E(x)}</li>" for x in b["equipment"])}</ul></div>'
      f'<div><h3>Bags and containers</h3><ul>{"".join(f"<li>{E(x)}</li>" for x in b["packaging"])}</ul></div></div></section>'
      f'<section class="noprint"><h2>Shopping list</h2><p class="mute">Totals for the whole plan. Weights first, cups and spoons in brackets.</p><div class="shop">{shop}</div></section>'
      f'<section class="noprint"><h2>Prep</h2><div class="prepgrid"><div>{stages}</div><aside class="side"><div class="cnt" id="cnt"></div><div class="prog"><i id="bar"></i></div>'
      f'<p class="mute" id="nextup"></p><button class="pbtn" id="reset" type="button">Clear all ticks</button><p class="mute">Ticks are saved in this browser only.</p></aside></div></section>'
      f'<section id="kits"><h2 class="noprint">Kit cards</h2><p class="mute noprint">One card per dinner, each prints on its own page. Write the number on every bag and container in marker. Bags are numbered in the order they go in the pan.</p>'
      f'<button type="button" class="pbtn noprint" data-print="all">Print all kit cards</button> <a class="pbtn noprint" href="labels/">Print bag tags</a>{kits}</section>'
      f'{boost}<section class="noprint"><h2>Storage</h2><ul>{"".join(f"<li>{E(x)}</li>" for x in b["storage"])}</ul></section>')
    ld={"@context":"https://schema.org","@type":"ItemList","name":b["name"],"description":b["tagline"],"url":b["url"],
        "itemListElement":[{"@type":"ListItem","position":i,"url":r["url"],"name":r["name"]} for i,r in enumerate(rs,1)]}
    out=page(b["name"]+" meal-prep plan",body,ld,b["tagline"],"prep","../../").replace("<body ",f'<body data-batch="{E(b["slug"])}" ',1).replace("</main>","</main>"+JS)
    os.makedirs(os.path.join(ROOT,"batches",b["slug"]),exist_ok=True)
    open(os.path.join(ROOT,"batches",b["slug"],"index.html"),"w").write(out)
# Readability check on the steps as they render on the page (the kitchen page renders the same text the same way).
# A prep step's paragraph (any line that is not a "- " list item) may hold one sentence and at most 30 words;
# more than that has to be a list, one action per line. Kit-card and recipe steps are list items already,
# so each may hold up to 3 sentences and 50 words. Stage notes: 2 sentences. The build fails on any miss.
SENT=re.compile(r'(?<=[.!?])\s+(?=[A-Z0-9"(])')
def _n(x): return len(SENT.split(x.strip())), len(x.split())
def lint_steps(b):
    errs=[]
    for s in b["stages"]:
        if s.get("note") and _n(s["note"])[0]>2: errs.append(f'stage "{s["name"]}" note: more than 2 sentences')
        for t,d in s["steps"]:
            for p in re.findall(r'<span class=d[ph]>(.*?)</span>',rich(d)):
                p=html.unescape(p); k,w=_n(p)
                if k>1 or w>30: errs.append(f'"{t}": a paragraph with {k} sentences / {w} words renders as a wall; make it a "- " list: {p[:70]}')
    for slug,k in b["kits"].items():
        for st in k["steps"]:
            n,w=_n(st)
            if n>3 or w>50: errs.append(f'kit {slug}: card step too long ({n} sentences / {w} words): {st[:60]}')
    for slug in b["recipes"]:
        for st in BYR[slug]["ahead"]+BYR[slug]["dinner"]:
            n,w=_n(st)
            if n>3 or w>50: errs.append(f'recipe {slug}: step too long ({n} sentences / {w} words): {st[:60]}')
    return errs
_le=[e for b in batches for e in lint_steps(b)]
if _le: raise SystemExit("Step readability check failed:\n- "+"\n- ".join(_le))
for b in batches: batch_page(b)

# Bag tags: letter paper, black on white, dashed cut lines. RAW tags 4 to a page, kit tags 2 to a page.
def labels_page(b):
    days=b.get("days") or [str(i) for i in range(1,len(b["recipes"])+1)]
    raw=[]; kit=[]
    for i,s in enumerate(b["recipes"]):
        r=BYR[s]; k=b["kits"][s]; dy=days[i]; prev=(night_before(dy) or days[i-1]) if i else "prep"
        meat=k["parts"][0][0]
        if k["meat"]=="fridge": where=f"<p class=big>FRIDGE</p><p>Cook {E(DAYN.get(dy,dy))}.</p>"
        else: where=f"<p class=big>FREEZER</p><p>Move to the fridge {E(DAYN.get(prev,prev))} night. Thaw in the fridge, never on the counter.</p>"
        raw.append(f'<div class="tag raw"><p class=no>RAW {i+1} · {E(dy)}</p><p class=nm>{E(r["name"])}</p><p class=big>{E(meat)}</p>{where}<p class=sm>Raw meat. Keep out of the kit bag.</p></div>')
        parts="".join(f"<li><b>{j}</b> {E(x[0])} <span>({E(x[1])})</span></li>" for j,x in enumerate(k["parts"],1))
        parts=parts.replace("<li><b>1</b> ","<li><b>1</b> RAW bag: ",1)
        steps="".join(f"<li>{E(x)}</li>" for x in k["steps"])
        kit.append(f'<div class="tag kit"><p class=no>{i+1} · {E(dy)}</p><p class=nm>{E(r["name"])}</p><div class=cols><div><h4>Inside</h4><ol class=parts>{parts}</ol></div><div><h4>Cook night: skillet{", plus a pot" if "pot" in " ".join(k["steps"]).lower() else ""}</h4><ol>{steps}</ol></div></div></div>')
    pages=[raw[i:i+4] for i in range(0,len(raw),4)]+[kit[i:i+2] for i in range(0,len(kit),2)]
    body="".join(f'<section class="sheet {"r" if "raw" in pg[0][:20] else "k"}">{"".join(pg)}</section>' for pg in pages)
    css="""*{box-sizing:border-box}body{margin:0;font:16px/1.3 Arial,Helvetica,sans-serif;color:#000;background:#fff}
.bar{padding:12px 16px;border-bottom:1px solid #000}.bar a,.bar button{font:inherit;margin-right:12px}
.sheet{width:8.5in;height:11in;padding:.35in;display:grid;gap:0;margin:0 auto;page-break-after:always;break-after:page}
.sheet.r{grid-template:1fr 1fr/1fr 1fr}.sheet.k{grid-template:1fr 1fr/1fr}
.tag{border:2px dashed #000;margin:-1px 0 0 -1px;padding:.25in;overflow:hidden}
.no{font-size:40px;font-weight:700;margin:0}.nm{font-size:22px;font-weight:700;margin:.05in 0 .12in}
.big{font-size:24px;font-weight:700;margin:.1in 0}.sm{font-size:14px}p{margin:.06in 0}
.cols{display:grid;grid-template-columns:1fr 1.35fr;gap:.25in}h4{margin:0 0 .06in;font-size:16px;text-transform:uppercase}
ol{margin:0;padding-left:1.2em;font-size:15px}.parts{list-style:none;padding:0}.parts li{margin:.04in 0}.parts b{display:inline-block;width:1.4em}.parts span{font-size:13px}
.kit ol li{margin-bottom:.06in}
@media print{.bar{display:none}.sheet{margin:0}}@page{size:letter;margin:0}"""
    html_=(f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bag tags: {E(b["name"])}</title><style>{css}</style></head><body>'
           f'<div class="bar"><a href="../">Back to {E(b["name"])}</a><button onclick="window.print()">Print</button> Letter paper, 100% scale. Cut on the dashed lines.</div>{body}</body></html>')
    os.makedirs(os.path.join(ROOT,"batches",b["slug"],"labels"),exist_ok=True)
    open(os.path.join(ROOT,"batches",b["slug"],"labels","index.html"),"w").write(html_)
for b in batches:
    if not b.get("proposed"): labels_page(b)
lis=""
if batches:
    lis+='<h2 id="plans">Meal-prep plans</h2><ul class="plans">'+"".join(
        f'<li><a class="pl" href="batches/{b["slug"]}/">{E(b["name"])}</a>{" <span class=tag>proposed</span>" if b.get("proposed") else ""}<p>{E(b["tagline"])}</p><p class="mute">{len(b["recipes"])} dinners: '
        +", ".join(f'<a href="{s}/">{E(BYR[s]["name"])}</a>' for s in b["recipes"])+'</p></li>' for b in batches)+"</ul>"
loose=[r for r in recipes if not r.get("batch")]
def rli(r):
    ph=img(r["slug"],"hero","",r["name"],"rc-photo") or '<span class="rc-photo rc-none">Photo coming</span>'
    bp=f' · {r["bnut"]["pro"]} g with a boost pack' if r.get("bnut") else ""
    return (f'<li class="rcard"><a href="{r["slug"]}/">'+ph+f'<b>{E(r["name"])}</b>'
            f'<span>{r["nut"]["kcal"]:,} cal · {r["nut"]["pro"]} g protein per plate{bp}</span></a></li>')
lis+='<h2>All recipes</h2><ul class="rcards">'+"".join(rli(r) for r in recipes)+"</ul>"
open(os.path.join(ROOT,"index.html"),"w").write(page("Recipes",'<header class="hero"><p class="eyebrow">Meal prep, done in one afternoon</p><h1>Recipes</h1><p class="lede">Turnkey meal-prep plans and the dinners in them, with ingredients by weight and estimated nutrition per serving.</p><p class="mute">AI agent helping someone use these plans? <a href="agents/">Start here</a>.</p></header>'+lis,desc="Meal-prep plans and recipes"))
# agents/: start page for AI agents, versioned (agents-src/version.json, changelog.json).
# Writes agents/ and agents/v<major>/ (stable copy of the latest of that major; older majors stay as committed).
VER=json.load(open(os.path.join(ROOT,"agents-src","version.json")))
LOG=json.load(open(os.path.join(ROOT,"agents-src","changelog.json")))
if LOG[0]["version"]!=VER["spec"]: raise SystemExit("agents-src: changelog.json's newest entry must match version.json")
def vsub(t): return t.replace("{SPEC}",VER["spec"]).replace("{SCHEMA}",VER["schema"]).replace("{RELEASED}",VER["released"])
TPL=json.loads(vsub(open(os.path.join(ROOT,"agents-src","plan-sheet-template.json")).read()))
tables="".join(f'<h3>{E(t["name"])}</h3><p class="mute">One row per {E(t["one_row_per"])}.</p><table><tr><th>Column</th><th>Holds</th><th>Notes</th></tr>'
  +"".join(f'<tr><td class="w">{E(c["header"])}</td><td>{E(c["type"])}</td><td>{E(c.get("note",""))}</td></tr>' for c in t["columns"])+"</table>" for t in TPL["tabs"])
def clog_html(e):
    h=f'<h3>{E(e["version"])} ({E(e["date"])}, {E(e["kind"])}{", schema "+E(e["schema"]) if e.get("schema") else ""})</h3><ul>'+"".join(f"<li>{E(x)}</li>" for x in e["changes"])+"</ul>"
    if e["breaking"]: h+='<p><b>Breaking changes:</b></p><ul>'+"".join(f"<li>{E(x)}</li>" for x in e["breaking"])+"</ul>"
    if e.get("upgrade"): h+=f'<p><b>To upgrade:</b> {E(e["upgrade"])}</p>'
    return h
def clog_md(e):
    m=f'## {e["version"]} ({e["date"]}, {e["kind"]}{", schema "+e["schema"] if e.get("schema") else ""})\n\n'+"".join(f"- {x}\n" for x in e["changes"])
    if e["breaking"]: m+="\n**Breaking changes:**\n\n"+"".join(f"- {x}\n" for x in e["breaking"])
    if e.get("upgrade"): m+=f'\n**To upgrade:** {e["upgrade"]}\n'
    return m+"\n"
def agents_out(sub,root):
    d=os.path.join(ROOT,*sub); os.makedirs(d,exist_ok=True)
    bl='<ul>'+"".join(f'<li><a href="{root}batches/{b["slug"]}/">{E(b["name"])}</a>: {len(b["recipes"])} dinners. Data: <a href="{root}data/batches/{b["slug"]}.json">{b["slug"]}.json</a></li>' for b in batches)+'</ul>'
    body=vsub(open(os.path.join(ROOT,"agents-src","page.html")).read()).replace("{TABLES}",tables).replace("{BATCHES}",bl).replace("{CHANGELOG}","".join(clog_html(e) for e in LOG)).replace("{ROOT}",root)
    open(os.path.join(d,"index.html"),"w").write(page(f'For AI agents: start here (spec {VER["spec"]})',body,desc="How an AI agent sets up and runs a household meal-prep plan with these recipes, solo or shared with a partner",mode="agents",root=root))
    json.dump(TPL,open(os.path.join(d,"plan-sheet-template.json"),"w"),indent=1,ensure_ascii=False)
    open(os.path.join(d,"supabase-schema.sql"),"w").write(vsub(open(os.path.join(ROOT,"agents-src","supabase-schema.sql")).read()))
    json.dump(dict(VER,major=int(VER["spec"].split(".")[0]),page=BASE+"agents/",changelog=BASE+"agents/CHANGELOG.md"),open(os.path.join(d,"version.json"),"w"),indent=1)
    open(os.path.join(d,"CHANGELOG.md"),"w").write("# Changelog: agents spec\n\nSemantic versioning: major = a household must change something, minor = additions a plan can ignore, patch = wording and fixes.\n\n"+"".join(clog_md(e) for e in LOG))
agents_out(["agents"],"../")
agents_out(["agents","v"+VER["spec"].split(".")[0]],"../../")
# menu.json: dates (America/New_York) -> recipe, for the mirror card
menu=json.load(open(os.path.join(ROOT,"menu-dates.json")))
bys={r["slug"]:r for r in recipes}
out={"updated":datetime.date.today().isoformat(),"timezone":"America/New_York","days":{}}
for day,slug in menu.items():
    r=bys[slug]; e={"name":r["name"],"url":r["url"],"servings":r["servings"],"perServing":r["nut"],"proteinFloor":FLOOR,"belowFloor":r["nut"]["pro"]<FLOOR}
    if r.get("boost"): e["boost"]={"name":r["boost"]["name"],"adds":r["badds"],"perServing":r["bnut"]}
    if photo(slug): e["photo"]=BASE+photo(slug)["hero"][0]; e["thumb"]=BASE+photo(slug)["thumb"][0]
    out["days"][day]=e
json.dump(out,open(os.path.join(ROOT,"menu.json"),"w"),indent=1)
open(os.path.join(ROOT,".nojekyll"),"w").write("")
print("built",len(recipes),"recipes,",len(batches),"batches,",sum(1 for k,v in OFFP.items() if not k.startswith("_") and v.get("found") is True),"Open Food Facts links available")
