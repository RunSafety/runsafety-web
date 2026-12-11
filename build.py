"""Build runsafety.ae (English + Arabic) into docs/ (GitHub Pages serves /docs).
   python build.py          -> pages + CSS/JS
   python build.py --images -> also regenerate product images from ../studio-photos
Words, prices, contacts: content/*.json (editable in Pages CMS). Layout: templates/. Never edit docs/ by hand.
Prices live ONLY in content/products.json; every page, kit and order total reads them from there."""
import base64, hashlib, json, os, re, shutil, sys
from urllib.parse import quote
from jinja2 import Environment, FileSystemLoader, StrictUndefined
from markupsafe import Markup
import geo

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "docs")
PHOTOS = os.path.join(ROOT, "..", "studio-photos")
FACTORY = os.path.join(ROOT, "..", "factory-photos")  # real factory photos, slots listed in its README.md
FACTORY_SLOTS = ["outside", "cutting", "stitching", "moulding", "quality", "packing", "team", "hands"]
EXTRA = os.path.join(ROOT, "..", "extra-photos")  # made pictures (gloves, goggles, helmets, tools); studio-photos stays untouched
LANGS = ["en", "ar"]

def load(name): return json.load(open(os.path.join(ROOT, "content", name), encoding="utf-8"))
site, cat, kits, std = load("site.json"), load("products.json"), load("kits.json"), load("standards.json")
tools = load("tools.json")["tools"]
LEGAL = load("legal.json")                                                                       # Terms and Privacy pages
FB = site.get("firebase") or {}; FB_ON = bool(FB.get("apiKey"))                                  # login (Firebase): off until the owner pastes the config
GA = site.get("ga4_id") or ""                                                                    # Google Analytics 4: off until set; runs only after "Accept"
FIREBASE_V = "13.4.0"                                                                            # pinned; the hashes below must change with it
FIREBASE_SRI = {"firebase-app.js": "sha384-lx2pK6itftm2b4DO5vUB6/vcxeY6wNtNQMnd1KFm+hkb49Twfl4CLulMaAUrQArt",
                "firebase-auth.js": "sha384-qIt9wBDj9sX7ncuwuRbdqmFsQIPmTlHd1ZFFF4g/5d5BUH4ppRqv8X0/bgHwudAI"}
PARTS3D = load("shoe-parts.json")["parts"]                                                       # names and details of the parts of the 3D shoes (home page)
SHOES3D = ["sgr-34", "srf-666"]                                                                  # the two shoes on the home stage, in order; each needs a look in static/3d/shoes-look.js
S = {r["key"]: {"en": r["en"], "ar": r["ar"]} for r in load("strings.json")["strings"]}          # list in the file (CMS-friendly) -> dict
TEXT = {t["slug"]: t for t in load("product-text.json")["products"]}                             # editable product fields
P = cat["products"]
for p in P:
    assert p["slug"] in TEXT, f"product-text.json has no entry for {p['slug']}"
    p.update({k: v for k, v in TEXT[p["slug"]].items() if k != "slug"})
for k in kits["kits"]:
    k["items"] = {i["slug"]: i["qty"] for i in k["items"]} if isinstance(k["items"], list) else k["items"]
BY = {p["slug"]: p for p in P}; CATS = {c["slug"]: c for c in cat["categories"]}
for p in P:
    p.setdefault("also", []); p.setdefault("cut", None); p.setdefault("printable", False); p.setdefault("compare", []); p.setdefault("uses", [])
    p.setdefault("twin", None); p.setdefault("explain", None); p.setdefault("model3d", False)

SHOE_ORDER = ["ssr-23", "ssr-22", "sgr-34", "smb-48", "sbf", "srf-666", "srf-692", "sgb", "smb", "sgr-79"]  # tie-break only: shoes are listed cheapest first (owner, 2026-11-20)
SPEC_LABEL = {"class": "s_class", "standard": "s_standard", "toe": "s_toe", "midsole": "s_midsole", "upper": "s_upper", "sole": "s_sole", "cut": "s_cut",
              "sizes": "s_sizes", "fabric": "s_fabric", "colours": "s_colours", "material": "s_material", "length": "s_length", "lens": "s_lens",
              "weight": "s_weight", "guarantee": "s_guarantee", "pack": "s_pack", "origin": "s_origin"}
MIN = site["min_order"]
SPEC_SETS = {"shoe": ["class", "standard", "toe", "midsole", "upper", "sole", "cut", "sizes", "weight", "guarantee", "pack", "origin"],
             "garment": ["fabric", "sizes", "colours", "pack", "origin"], "jacket": ["fabric", "colours", "sizes", "pack", "origin"],
             "gloves": ["material", "colours", "length"], "helmet": ["material", "standard", "colours", "sizes", "origin"], "goggles": ["lens", "pack", "origin"], "none": []}
def spec_set(p):  # which spec rows a product shows, so a CMS edit can't add irrelevant empty rows
    if p["cut"]: return "shoe"
    return {"welding-gloves": "gloves", "safety-jacket": "jacket", "safety-goggles": "goggles", "safety-helmet": "helmet"}.get(p["slug"], "garment")
# Square pictures (from extra-photos/) get square cards. extra-photos/ is outside the repo, so the list is saved into docs/
# and a build without that folder (GitHub Action) reads the saved list instead.
SQUARE_LIST = os.path.join(OUT, "img", "p", "square.json")
if os.path.isdir(EXTRA):
    _sq = sorted(p["slug"] for p in P if p["photos"] and all(os.path.exists(os.path.join(EXTRA, ph + ".png")) for ph in p["photos"]))
    os.makedirs(os.path.dirname(SQUARE_LIST), exist_ok=True); json.dump(_sq, open(SQUARE_LIST, "w", encoding="utf-8"))
else:
    _sq = json.load(open(SQUARE_LIST, encoding="utf-8")) if os.path.exists(SQUARE_LIST) else []
for p in P:  # "square": true in products.json also forces it (e.g. the welding-glove flat lays, which are wide)
    p["square"] = bool(p.get("square")) or p["slug"] in _sq
for p in P:
    p["spec_rows"] = [(k, (p.get("specs") or {}).get(k)) for k in SPEC_SETS[spec_set(p)]]

def check_content():
    """Values typed in Pages CMS end up in links: stop the build on anything that is not a plain number, e-mail or https address
    (a typo, or a "javascript:" link, would otherwise reach every visitor)."""
    bad = []
    if not re.fullmatch(r"\d{8,15}", str(site["whatsapp"]["number"])): bad.append("site.whatsapp.number: digits only, e.g. 971503757978")
    ep = site.get("order_endpoint") or ""
    if ep and not re.fullmatch(r"https://script\.google\.com/macros/s/[\w-]+/exec", ep): bad.append("site.order_endpoint: must be the Apps Script web app address ending in /exec")
    if not re.fullmatch(r"https://[a-z0-9.-]+", site["domain"]): bad.append("site.domain: e.g. https://runsafety.ae")
    for ph in site["phones"]:
        if ph.get("tel") and not re.fullmatch(r"\+?\d{6,15}", ph["tel"]): bad.append(f"site.phones: bad number for dialling: {ph['tel']}")
    for em in site["emails"]:
        if not re.fullmatch(r"[^@\s<>\"']+@[^@\s<>\"']+\.[a-zA-Z]{2,}", em.get("address") or ""): bad.append(f"site.emails: bad address: {em.get('address')}")
    for ad in site["addresses"]:
        if ad.get("map") and not ad["map"].startswith("https://"): bad.append(f"site.addresses: map link must start with https:// ({ad['map']})")
    card = site.get("card_payment_link") or ""
    if card and not re.fullmatch(r"https://[\w.-]+(/[\w./?=&%-]*)?", card): bad.append("site.card_payment_link: must be an https:// payment link")
    if GA and not re.fullmatch(r"G-[A-Z0-9]{4,12}", GA): bad.append("site.ga4_id: looks like G-XXXXXXXXXX")
    if FB_ON:
        if not re.fullmatch(r"AIza[\w-]{35}", FB.get("apiKey", "")): bad.append("site.firebase.apiKey: copy it from the Firebase console (starts with AIza)")
        if not re.fullmatch(r"[a-z0-9.-]+\.[a-z]{2,}", FB.get("authDomain", "")): bad.append("site.firebase.authDomain: e.g. your-project.firebaseapp.com")
        if not re.fullmatch(r"[a-z0-9-]{4,40}", FB.get("projectId", "")): bad.append("site.firebase.projectId")
        if not re.fullmatch(r"[\w:.-]{10,80}", FB.get("appId", "")): bad.append("site.firebase.appId")
    for k in kits["kits"]:
        bad += [f"kits.{k['id']}: no product called {slug}" for slug in k["items"] if slug not in BY]
        bad += [f"kits.{k['id']}: quantity of {slug} must be 1 or more" for slug, q in k["items"].items() if not isinstance(q, int) or q < 1]
    for x in tools:  # tool photos go into <img src>: only pictures of this site
        if x.get("photo") and not re.fullmatch(r"/img/[\w/.-]+\.(webp|jpg|jpeg|png)", x["photo"]): bad.append(f"tools: photo must be a picture under /img/ ({x['photo']})")
    # uploads through the CMS land in docs/img: a script-capable file there (SVG, HTML, JS) would run on runsafety.ae itself
    for d, _, files in os.walk(os.path.join(OUT, "img")):
        bad += [f"docs/img: file type not allowed (remove it): {f}" for f in files if not re.search(r"\.(webp|jpg|jpeg|png|json|ico|gif|avif)$", f, re.I)]
    for p in P:
        if p["price"] is not None and (not isinstance(p["price"], (int, float)) or p["price"] < 0): bad.append(f"{p['slug']}: price must be a number (or empty)")
    assert not bad, "\n".join(bad)
check_content()

def money(v):
    v = round(float(v), 2)
    return f"{int(v):,}" if v == int(v) else f"{v:,.2f}"

STATIC = ("css", "js", "3d")  # 3d = the 3D shoes of the home page: builder, stage and the pictures laid on the models

def asset_version():
    """Short hash of css/js, added as ?v= so browsers fetch new files after every change."""
    h = hashlib.sha1()
    for sub in STATIC:
        for d, dirs, files in os.walk(os.path.join(ROOT, "static", sub)):
            dirs.sort()
            for f in sorted(files): h.update(open(os.path.join(d, f), "rb").read())
    return h.hexdigest()[:8]
ASSET_V = asset_version()

def shoe_key(p):  # cheapest first; same price keeps SHOE_ORDER (low twin right after its high model)
    return (p["price"] or 10**6, SHOE_ORDER.index(p["slug"]) if p["slug"] in SHOE_ORDER else 99)
def shoes_by_price(): return sorted([BY[s] for s in SHOE_ORDER], key=shoe_key)

def make_env(lang):
    env = Environment(loader=FileSystemLoader(os.path.join(ROOT, "templates")), autoescape=True, undefined=StrictUndefined, trim_blocks=True, lstrip_blocks=True)
    pre = "" if lang == "en" else "/ar"
    t = lambda k: S[k][lang]
    L = lambda o: (o or {}).get(lang, "") if isinstance(o, dict) else o
    u = lambda path: pre + path if path.startswith("/") else path
    def unit(p, n=1):
        key = p["unit"] + ("s" if n != 1 else "")
        return S["unit_" + key][lang]
    def label(p): b = p.get("brand") or "RUN"; return f"{b} {p['code']} {L(p['name'])}" if p["code"] else f"{b} {L(p['name'])}"  # brand: for products we resell (e.g. Vaultex)
    def wa(msg=None): return f"https://wa.me/{site['whatsapp']['number']}?text={quote(msg or t('wa_hi'))}"
    def img(p, i, w): return f"/img/p/{p['slug']}-{i}-{w}.webp"
    def fac(name): return f"/img/factory/factory-{name}" if os.path.exists(os.path.join(OUT, "img", "factory", f"factory-{name}-1600.webp")) else ""  # built photo in docs/ (works without factory-photos/); "" = slot still empty
    nav = [(u("/safety-shoes.html"), t("nav_shoes")), (u("/workwear.html"), t("nav_workwear")), (u("/welding.html"), t("nav_welding")), (u("/tools.html"), t("nav_tools")), (u("/ppe.html"), t("nav_ppe")),
           (u("/kit.html"), t("nav_kit")), (u("/printing.html"), t("nav_printing")), (u("/about.html"), t("nav_about")), (u("/contact.html"), t("nav_contact"))]
    nav_groups = [(t("side_shop"), nav[:5]), (t("side_plan"), nav[5:7]), (t("side_help"), nav[7:] + [(u("/standards.html"), t("nav_standards"))])]
    live = [r for r in site["regions"] if r["live"]]
    data = {  # what the browser needs: one price list for cart, kit builder and order totals
        "lang": lang, "pre": pre, "wa": site["whatsapp"]["number"], "min": MIN, "vat": site["vat_rate"], "endpoint": site["order_endpoint"],
        "card": site.get("card_payment_link") or "", "ga": GA, "login": FB_ON,
        "fb": {k: FB.get(k, "") for k in ("apiKey", "authDomain", "projectId", "appId")} if FB_ON else None,
        "products": {p["slug"]: {"code": p["code"], "name": L(p["name"]), "price": p["price"], "unit": p["unit"],
                                 "u1": S["unit_" + p["unit"]][lang], "un": S["unit_" + p["unit"] + "s"][lang],
                                 "img": img(p, 1, 640) if p["photos"] else "", "url": u(f"/products/{p['slug']}.html"),
                                 "cat": p["cat"], "also": p["also"]} for p in P},
        "cats": [{"slug": c["slug"], "name": L(c["name"])} for c in cat["categories"]],
        "kits": [{"id": k["id"], "name": L(k["name"]), "items": k["items"]} for k in kits["kits"]],
        "areas": [L(a) for r in live for a in r["areas"]],
        "s": {k: S[k][lang] for k in ["aed", "remove", "o_empty", "o_err_trn", "o_err_req", "o_below_min", "added", "view_order", "list_price", "add_more_pre", "add_more_post",
                                         "bulk_note", "kit_qty_worker", "o_thanks", "o_thanks_sub", "excl_vat", "price_ask", "wa_hi", "o_item", "qty", "all", "kit_add_x",
                                         "o_err_phone", "o_err_email", "unit_pair", "nav_login", "nav_account", "co_show_sum", "co_hide_sum", "lg_hello",
                                         "lg_err", "lg_err_weak", "lg_err_used", "lg_err_many", "lg_err_gen", "lg_reset_sent", "lg_verify_sent", "lg_verify_need",
                                         "lg_go_up", "lg_head", "lg_email", "ck_text", "ck_yes", "ck_no", "nav_privacy"]},
    }
    env.filters["money"] = money
    env.globals.update(asset_v=ASSET_V, site=site, t=t, L=L, u=u, unit=unit, label=label, wa=wa, img=img, fac=fac, nav=nav, nav_groups=nav_groups, lang=lang, pre=pre,
                       fb_on=FB_ON, ga=GA, firebase_v=FIREBASE_V, firebase_sri=FIREBASE_SRI,
                       dir=("rtl" if lang == "ar" else "ltr"), by=BY, cats=CATS, SPEC_LABEL=SPEC_LABEL, live=live, std=std, uses=cat["uses"],
                       run_data=Markup(json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")))  # no "<" inside the JSON <script>: "</script>" or "<!--" in a CMS text can never break out
    return env

def s3d_data(lang):
    """Words for the 3D shoes on the home page (static/3d/js/stage.js reads them). No prices: the stage shows the page's own price tags."""
    t = lambda k: S[k][lang]
    parts = {}
    for p in PARTS3D:
        own = {slug: (p.get(slug.replace("-", "_")) or {}).get(lang, "").strip() for slug in SHOES3D}
        parts[p["id"]] = {"name": p["name"][lang], "details": (p.get("details") or {}).get(lang, "").strip(), "own": {k: v for k, v in own.items() if v}}
    keys = ["soon", "skip", "replay", "step", "start", "start_touch", "open", "open_touch", "closing", "closing_touch", "more", "more_touch", "end", "end_touch",
            "st_start", "st_start_touch", "st_open", "st_open_touch", "st_more", "st_end"]
    return Markup(json.dumps({"shoes": SHOES3D, "parts": parts, "t": {k: t("s3d_" + k) for k in keys}}, ensure_ascii=False).replace("<", "\\u003c"))

# Content-Security-Policy (GitHub Pages cannot send headers, so it goes in a <meta> tag). Only this site's own files run, plus
# the pinned three.js for the 3D stage and the small inline scripts below, each allowed by its exact hash (an edit changes the hash,
# and the build works the new one out). Orders may only be sent to Google Apps Script.
# Google Analytics is allowed only when an ID is set (and it still loads only after "Accept"); Firebase login only on the login
# and order pages, and only when it is set up.
INLINE_JS = re.compile(r'<script(?![^>]*\bsrc=)(?![^>]*application/json)[^>]*>(.*?)</script>', re.S)

def add_csp(html, auth=False):
    hashes = sorted({"'sha256-" + base64.b64encode(hashlib.sha256(m.encode("utf-8")).digest()).decode() + "'" for m in INLINE_JS.findall(html)})
    script = ["'self'"] + hashes + ["https://cdn.jsdelivr.net/npm/three@0.170.0/"]
    ep = site.get("order_endpoint") or ""
    # orders and login reports may go only to OUR order inbox (its exact address), plus the Google host it answers from
    connect = ["'self'"] + ([ep, "https://script.googleusercontent.com"] if ep else [])
    img = ["'self'", "data:", "blob:"]; frame = []
    if GA:
        script += ["https://www.googletagmanager.com"]
        connect += ["https://*.google-analytics.com", "https://*.analytics.google.com", "https://*.googletagmanager.com"]
        img += ["https://*.google-analytics.com", "https://*.googletagmanager.com"]
    if auth and FB_ON:
        script += [f"https://www.gstatic.com/firebasejs/{FIREBASE_V}/", "https://apis.google.com/js/"]
        connect += ["https://identitytoolkit.googleapis.com", "https://securetoken.googleapis.com"]
        frame += [f"https://{FB['authDomain']}", "https://accounts.google.com"]
    csp = (f"default-src 'self'; script-src {' '.join(script)}; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
           f"font-src 'self' https://fonts.gstatic.com; img-src {' '.join(img)}; connect-src {' '.join(connect)}; "
           f"frame-src {' '.join(frame) or chr(39) + 'none' + chr(39)}; media-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests")
    return html.replace("<!--CSP-->", f'<meta http-equiv="Content-Security-Policy" content="{csp}">', 1)

def render(env, lang, tpl, path, **ctx):
    ctx.setdefault("sticky", False); ctx.setdefault("fable", ""); ctx.setdefault("og_image", ""); ctx.setdefault("current", ""); ctx.setdefault("pop", True)
    other = ("/ar" + path) if lang == "en" else path
    ctx.setdefault("kind", ""); ctx.setdefault("noindex", False)
    html = add_csp(env.get_template(tpl).render(path=path, other_url=other, **ctx), auth=ctx["kind"] in ("login", "order"))
    rel = ("" if lang == "en" else "ar/") + ("index.html" if path == "/" else path.lstrip("/"))
    dest = os.path.join(OUT, rel); os.makedirs(os.path.dirname(dest), exist_ok=True)
    open(dest, "w", encoding="utf-8").write(html)
    return rel

def in_cat(slug): return [p for p in P if p["cat"] == slug or slug in p["also"]]

def build_lang(lang):
    env = make_env(lang); t = env.globals["t"]; L = env.globals["L"]; pages = []
    ladder = [{"high": BY[s], "low": BY[BY[s]["twin"]] if BY[s]["twin"] else None} for s in cat["ladder"]]
    heroes = [{"p": BY[s_], "k": f"hero{i}"} for i, s_ in enumerate(SHOES3D, 1)]
    rails = [("safety-shoes", [p["slug"] for p in shoes_by_price()]), ("workwear", ["srd-66", "srd-67", "hd-pant-shirt"]),
             ("welding", ["sgr-79", "welding-coverall-royal-blue", "welding-coverall-navy", "welding-gloves"]),
             ("ppe", ["safety-helmet", "safety-jacket", "safety-goggles", "welding-gloves"])]
    rails = [{"id": s_, "head": L(CATS[s_]["name"]), "line": L(CATS[s_]["line"]), "more": f"/{s_}.html", "prods": [BY[x] for x in items]} for s_, items in rails]
    dmap = Markup(geo.svg(site["regions"], L, t))
    sell = [{"slug": s_, "name": L(CATS[s_]["name"]), "line": L(CATS[s_]["line"]), "p": BY[ph],
             "from": min([p["price"] for p in in_cat(s_) if p["price"]] or [None])} for s_, ph in (("safety-shoes", "sgr-34"), ("workwear", "srd-66"), ("welding", "sgr-79"))]
    pages.append(render(env, lang, "tools.html", "/tools.html", title=t("tools_title"), desc=t("tools_intro"), tools=tools, current=env.globals["u"]("/tools.html")))
    pages.append(render(env, lang, "home.html", "/", title=t("home_title"), desc=t("home_desc"), heroes=heroes, ladder=ladder, rails=rails, tools=tools, sell=sell, dmap=dmap, fable="intro", s3d=s3d_data(lang)))
    for c in cat["categories"]:
        items = in_cat(c["slug"])
        filters = []
        if c["slug"] == "safety-shoes":
            items = sorted(items, key=shoe_key)
            filters = [("all", t("all")), ("high", t("f_high")), ("low", t("f_low"))] + [(k, L(v)) for k, v in cat["uses"].items()]
        pages.append(render(env, lang, "category.html", f"/{c['slug']}.html", title=f"{L(c['name'])} | RUN Safety", desc=L(c["line"]) + " " + t("cat_price_note"),
                            c=c, items=items, filters=filters, current=env.globals["u"](f"/{c['slug']}.html")))
    for p in P:
        c = CATS[p["cat"]]
        row = ladder if any(p["slug"] in (r["high"]["slug"], r["low"]["slug"] if r["low"] else "") for r in ladder) else None
        default_qty = 12 if p["unit"] == "dozen" else 1
        if p["price"] and p["unit"] != "dozen": default_qty = max(1, -(-MIN // p["price"]))
        if p["unit"] == "dozen" and p["price"]: default_qty = max(1, -(-MIN // p["price"]))
        title = f"{env.globals['label'](p)} | {t('aed')} {p['price']} / {env.globals['unit'](p)}" if p["price"] else f"{env.globals['label'](p)} | RUN Safety"
        pages.append(render(env, lang, "product.html", f"/products/{p['slug']}.html", title=title, desc=env.globals["label"](p) + ". " + ", ".join(L(p["features"])[:3]) + ".",
                            p=p, c=c, twin=BY.get(p["twin"] or ""), ladder_row=row, pairs=[BY[s] for s in p["pairs_with"]], sticky=True,
                            current=env.globals["u"](f"/{c['slug']}.html"), default_qty=default_qty, og_image=env.globals["img"](p, 1, 1400) if p["photos"] else ""))
    simple = [("kit", "/kit.html", "kit_title", "nav_kit", "kit_intro"), ("order", "/order.html", "o_title", "o_head", "o_intro"),
              ("printing", "/printing.html", "pr_title", "pr_head", "pr_intro"), ("standards", "/standards.html", "std_title", "std_head", "std_intro"),
              ("about", "/about.html", "ab_title", "ab_head", "ab_intro"), ("contact", "/contact.html", "ct_title", "ct_head", "ct_intro"),
              ("404", "/404.html", "nf_title", "nf_head", "nf_intro"), ("login", "/login.html", "lg_title", "lg_head", "lg_intro"),
              ("terms", "/terms.html", "tc_title", "tc_head", ""), ("privacy", "/privacy.html", "pv_title", "pv_head", "")]
    for kind, path, tk, hk, ik in simple:
        pages.append(render(env, lang, "page.html", path, kind=kind, heading=t(hk), intro=t(ik) if ik else "", title=t(tk), desc=t(ik) if ik else t(hk),
                            current=env.globals["u"](path), pop=kind not in ("order", "404", "login", "terms", "privacy"), noindex=kind in ("login", "404"), legal=LEGAL))
    return pages

def build_images():
    from PIL import Image
    d = os.path.join(OUT, "img", "p"); os.makedirs(d, exist_ok=True)
    for p in P:
        for i, ph in enumerate(p["photos"], 1):
            clean = os.path.join(PHOTOS, "clean", ph + ".png")  # same-background versions from tools/clean_photos.py
            src = next((f for f in (clean, os.path.join(PHOTOS, ph + ".png"), os.path.join(EXTRA, ph + ".png")) if os.path.exists(f)))
            im = Image.open(src).convert("RGB")
            for w in (640, 1400):
                c = im.copy(); c.thumbnail((w, w)); c.save(os.path.join(d, f"{p['slug']}-{i}-{w}.webp"), quality=80, method=6)
    td = os.path.join(OUT, "img", "tools"); os.makedirs(td, exist_ok=True)
    for f in os.listdir(os.path.join(EXTRA, "tools")) if os.path.isdir(os.path.join(EXTRA, "tools")) else []:
        c = Image.open(os.path.join(EXTRA, "tools", f)).convert("RGB"); c.thumbnail((640, 640)); c.save(os.path.join(td, f[:-4] + "-640.webp"), quality=80, method=6)
    fd = os.path.join(OUT, "img", "factory"); os.makedirs(fd, exist_ok=True)
    for s in FACTORY_SLOTS:  # factory photos: only the slots whose photo has arrived
        f = os.path.join(FACTORY, f"factory-{s}.jpg")
        if not os.path.exists(f): continue
        im = Image.open(f).convert("RGB")
        for w in (960, 1600):
            c = im.copy(); c.thumbnail((w, w * 2)); c.save(os.path.join(fd, f"factory-{s}-{w}.webp"), quality=80, method=6)
    logo = Image.open(os.path.join(ROOT, "..", "brand-theme", "logos", "run-safety-logo-white.png")); logo.save(os.path.join(OUT, "img", "run-safety-logo-white.png"))
    fav = Image.new("RGBA", (64, 64), (27, 35, 74, 255)); l = logo.copy(); l.thumbnail((54, 54)); fav.paste(l, ((64 - l.width) // 2, (64 - l.height) // 2), l)
    fav.save(os.path.join(OUT, "img", "favicon.png"))

def check(pages):
    """Self-check: every local link/image exists; no leftover template text; every string key exists in both languages."""
    bad = [f"strings.{k}: missing {lg}" for k, v in S.items() if isinstance(v, dict) for lg in LANGS if not v.get(lg)]
    bad += [f"shoe-parts.{p.get('id')}: missing name ({lg})" for p in PARTS3D for lg in LANGS if not (p.get("name") or {}).get(lg)]
    for rel in pages:
        html = open(os.path.join(OUT, rel), encoding="utf-8").read()
        if re.search(r"\{\{|\{%|\bNone\b|undefined", re.sub(r'<script type="application/json".*?</script>', "", html, flags=re.S)): bad.append(f"{rel}: leftover template text / None")
        for ref in re.findall(r'(?:href|src|data-src)="(/[^"#?]*)', html):
            target = os.path.join(OUT, ref.lstrip("/"))
            if ref.endswith("/"): target = os.path.join(target, "index.html")
            if not os.path.exists(target): bad.append(f"{rel}: missing {ref}")
    assert not bad, "\n".join(sorted(set(bad)))

def main():
    if "--images" in sys.argv or not os.path.isdir(os.path.join(OUT, "img", "p")): build_images()
    for d in (OUT, os.path.join(OUT, "products")):  # clear old pages so removed pages don't linger (images are kept)
        for f in (os.listdir(d) if os.path.isdir(d) else []):
            if f.endswith(".html"): os.remove(os.path.join(d, f))
    shutil.rmtree(os.path.join(OUT, "ar"), ignore_errors=True)
    shutil.rmtree(os.path.join(OUT, "3d"), ignore_errors=True)
    for sub in STATIC: shutil.copytree(os.path.join(ROOT, "static", sub), os.path.join(OUT, sub), dirs_exist_ok=True)
    pages = [r for lg in LANGS for r in build_lang(lg)]
    urls = ["/" + r.replace("index.html", "") for r in pages if not r.endswith(("404.html", "login.html"))]
    # price list for the order inbox (orders/Code.gs): the invoice is worked out from these prices, never from prices sent by a browser
    json.dump({"vat": site["vat_rate"], "products": {p["slug"]: {"code": p["code"], "name": p["name"]["en"], "price": p["price"], "unit": p["unit"]} for p in P}},
              open(os.path.join(OUT, "prices.json"), "w", encoding="utf-8"), ensure_ascii=False)
    open(os.path.join(OUT, "sitemap.xml"), "w").write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(f"<url><loc>{site['domain']}{x}</loc></url>\n" for x in urls) + "</urlset>\n")
    open(os.path.join(OUT, "robots.txt"), "w").write("User-agent: *\n" + ("Disallow: /\n" if site["draft"] else "Allow: /\n") + f"Sitemap: {site['domain']}/sitemap.xml\n")
    open(os.path.join(OUT, "CNAME"), "w").write("runsafety.ae\n")
    open(os.path.join(OUT, ".nojekyll"), "w").write("")
    check(pages)
    print(f"built {len(pages)} pages ({len(pages)//2} per language) -> docs/ (draft={site['draft']})")

if __name__ == "__main__":
    main()
