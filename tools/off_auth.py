#!/usr/bin/env python3
"""Get the Open Food Facts login from 1Password, chosen by URL, without printing or saving it.

Keep one Login item per server under the same title: one whose URL is on openfoodfacts.net
(test server) and one on openfoodfacts.org (live). load_login(base) returns the one whose URL
host matches the target, so nothing depends on item IDs.

Which 1Password account, vault and item title to use is a local setting, not part of the repo:
  tools/off_auth.local.json (gitignored):  {"account": "...", "vault": "...", "item": "..."}
  or OFF_OP_ACCOUNT, OFF_OP_VAULT, OFF_OP_ITEM, which take priority over the file.
See the README for a placeholder example.

One shell pipeline per run:
  op.exe item list (that account and vault, Logins)
    | this file --filter <site>      keeps ids of items with that title on that site
    | op.exe item get - --reveal
Only the matching item is fetched, so a test-server run never loads the live password.

Uses the Windows op.exe (1Password app integration) from WSL, never the Linux op, and only the
configured account. The login stays in memory: this file never prints or writes it.

  python3 tools/off_auth.py            check the test-server login can be read (prints no values)
  OFF_BASE=https://world.openfoodfacts.org python3 tools/off_auth.py    same for the live login"""
import json, os, shlex, shutil, subprocess, sys, urllib.parse
CONFIG=os.path.join(os.path.dirname(os.path.abspath(__file__)),"off_auth.local.json")
TEST="https://world.openfoodfacts.net"; LIVE="https://world.openfoodfacts.org"
SITES=("openfoodfacts.net","openfoodfacts.org")
def settings():
    """account, vault and item title from the environment or the gitignored local file."""
    try: cfg=json.load(open(CONFIG)) if os.path.exists(CONFIG) else {}
    except ValueError as e: sys.exit(f"off_auth: tools/off_auth.local.json is not valid JSON: {e}")
    out={}
    for key,env in (("account","OFF_OP_ACCOUNT"),("vault","OFF_OP_VAULT"),("item","OFF_OP_ITEM")):
        out[key]=(os.environ.get(env) or cfg.get(key) or "").strip()
        if not out[key]:
            sys.exit(f'off_auth: 1Password {key} is not set. Set {env} or add "{key}" to tools/off_auth.local.json (see the README).')
    return out
def host(url):
    url=(url or "").strip()
    return (urllib.parse.urlparse(url if "//" in url else "//"+url).hostname or "").lower()
def site(url):
    """'openfoodfacts.net', 'openfoodfacts.org' or None for anything else."""
    h=host(url)
    for s in SITES:
        if h==s or h.endswith("."+s): return s
    return None
def normalize(base):
    base=(base or TEST).strip().rstrip("/")
    return base if "//" in base else "https://"+base
def on_site(item,want):
    return any(site(u.get("href"))==want for u in item.get("urls") or [])
def op_exe():
    exe=os.environ.get("OP_EXE") or shutil.which("op.exe") or "/mnt/c/ProgramData/chocolatey/bin/op.exe"
    if os.path.basename(exe).lower()!="op.exe": sys.exit("off_auth: only the Windows op.exe is allowed, not "+exe)
    if not os.path.exists(exe): sys.exit("off_auth: op.exe not found (install the Windows 1Password CLI, or set OP_EXE)")
    return exe
def filter_ids(want):
    """Pipeline stage: item list JSON on stdin -> [{"id":..}] for the configured items on this site."""
    title=settings()["item"]
    items=[i for i in json.load(sys.stdin) if i.get("title")==title]
    if not items: sys.exit("off_auth: no Login item with the configured title in the configured vault")
    # item list normally carries urls; if an item has none listed, keep it and decide after item get
    keep=[i for i in items if on_site(i,want) or not i.get("urls")]
    if not keep: sys.exit(f"off_auth: none of the {len(items)} matching items has a URL on {want}")
    json.dump([{"id":i["id"]} for i in keep],sys.stdout)
def load_login(base=None):
    """(username, password) for the Open Food Facts site in base. Exits with a message if there is no match."""
    want=site(normalize(base))
    if not want: sys.exit(f"off_auth: {base} is not an Open Food Facts server")
    cfg=settings(); q=shlex.quote; op=q(op_exe()); acct=q(cfg["account"])
    lst=f"{op} item list --account {acct} --vault {q(cfg['vault'])} --categories Login --format json"
    flt=f"{q(sys.executable)} {q(os.path.abspath(__file__))} --filter {want}"
    get=f"{op} item get - --account {acct} --format json --reveal"
    sh=f"set -o pipefail; ids=$({lst} | {flt}) || exit 3; printf '%s' \"$ids\" | {get}"
    r=subprocess.run(["bash","-c",sh],capture_output=True,text=True,timeout=300)
    if r.returncode!=0:  # stderr holds op's or the filter's message, never the login
        sys.exit("off_auth: could not read the login from 1Password: "+(r.stderr or "").replace("\r","").strip()[:500])
    dec=json.JSONDecoder(); s=r.stdout.strip(); items=[]; i=0
    while i<len(s):  # item get - prints one JSON object per item
        o,i=dec.raw_decode(s,i); items+=o if isinstance(o,list) else [o]
        while i<len(s) and s[i] in " \r\n\t,": i+=1
    match=[it for it in items if it.get("title")==cfg["item"] and on_site(it,want)]
    if len(match)!=1:
        sys.exit(f"off_auth: expected one matching item with a URL on {want}, found {len(match)}")
    f={(x.get("purpose") or x.get("id") or "").upper():(x.get("value") or "") for x in match[0].get("fields",[])}
    user=f.get("USERNAME","").strip(); pw=f.get("PASSWORD","").strip("\r\n")
    if not (user and pw): sys.exit(f"off_auth: the {want} item is missing a username or password")
    return user,pw
if __name__=="__main__":
    if len(sys.argv)==3 and sys.argv[1]=="--filter": filter_ids(sys.argv[2])
    else:
        base=normalize(os.environ.get("OFF_BASE"))
        u,p=load_login(base)
        print(f"login for {site(base)} read from 1Password: username present, password present (values not shown)")
