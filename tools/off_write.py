#!/usr/bin/env python3
"""Write product fields to Open Food Facts and read them back. Test server unless --live.

  python3 tools/off_write.py 2999999900017 product_name="Write test" nutriment_proteins=5 nutriment_proteins_unit=g

Fields are the product_jqm2.pl form fields (product_name, brands, quantity, serving_size,
nutrition_data_per, nutriment_<name>, nutriment_<name>_unit, ...).

Target: the test server world.openfoodfacts.net (OFF_BASE can name it too). The live
world.openfoodfacts.org is refused unless --live is passed; submit_off rules in the README still
apply, and nothing goes to live without the owner's yes.
The login comes from 1Password through tools/off_auth.py (one approval per run), picked by the
URL of the target server, and is never printed or saved."""
import base64, json, os, sys, time, urllib.error, urllib.parse, urllib.request
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import off_auth
UA="recipes-site-label-check/1.0"
def target(live):
    env=os.environ.get("OFF_BASE")
    base=off_auth.normalize(env)
    s=off_auth.site(base)
    if not s: sys.exit(f"off_write: {base} is not an Open Food Facts server")
    if live:
        if env and s!="openfoodfacts.org": sys.exit("off_write: --live conflicts with OFF_BASE pointing at the test server")
        return off_auth.LIVE
    if s=="openfoodfacts.org": sys.exit("off_write: refusing to write to the live server without --live")
    return base
def call(base,path,fields=None):
    h={"User-Agent":UA}
    if off_auth.site(base)=="openfoodfacts.net": h["Authorization"]="Basic "+base64.b64encode(b"off:off").decode()  # test server gate
    req=urllib.request.Request(base+path,data=urllib.parse.urlencode(fields).encode() if fields else None,
                               method="POST" if fields else "GET",headers=h)
    try:
        with urllib.request.urlopen(req,timeout=60) as r: return r.status,r.read().decode("utf-8","replace")
    except urllib.error.HTTPError as e: return e.code,e.read().decode("utf-8","replace")
def main():
    args=sys.argv[1:]; live="--live" in args; args=[a for a in args if a!="--live"]
    if len(args)<2 or not args[0].isdigit() or any("=" not in a for a in args[1:]):
        sys.exit("usage: off_write.py BARCODE field=value [field=value ...] [--live]")
    code=args[0]; fields=dict(a.split("=",1) for a in args[1:])
    if {"code","user_id","password"} & set(fields): sys.exit("off_write: code, user_id and password are set by the script")
    base=target(live)
    print(f"target: {base}"+("  (LIVE)" if live else "  (test server)"))
    user,pw=off_auth.load_login(base)
    hide=lambda t: t.replace(pw,"[hidden]").replace(user,"[hidden]")
    st,body=call(base,"/cgi/product_jqm2.pl",{"code":code,"user_id":user,"password":pw,
                 "comment":fields.pop("comment","recipes tooling"),**fields})
    try: d=json.loads(body); ok=st==200 and d.get("status")==1; msg=str(d.get("status_verbose"))
    except ValueError: ok=False; msg="Incorrect user name or password" if "Incorrect user name or password" in body else "not saved"
    print(f"write: HTTP {st} | {hide(msg)}")
    if not ok: sys.exit(1)
    time.sleep(2)
    st,body=call(base,f"/api/v2/product/{code}.json?fields=code,{','.join(k for k in fields if not k.startswith('nutriment_'))},nutriments")
    try: p=json.loads(body).get("product") or {}
    except ValueError: p={}
    n=p.get("nutriments",{}); bad=0
    for k,v in fields.items():
        if k.endswith("_unit"): continue
        got=n.get(k[len("nutriment_"):]) if k.startswith("nutriment_") else p.get(k)
        same=str(got)==v
        if not same:
            try: same=float(got)==float(v)
            except (TypeError,ValueError): pass
        bad+=not same
        print(f"read-back {k}: sent {v!r}, server has {got!r} {'ok' if same else 'DIFFERENT'}")
    if st!=200 or bad: sys.exit(1)
if __name__=="__main__": main()
