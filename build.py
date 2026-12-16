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
SHOES3D = ["sgr-34"]                                                                             # the shoes on the home stage, in order (SRF 666 taken off 2026-12-13: its 3D model was the heavy one); each needs a look in static/3d/shoes-look.js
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
    def qv(p):  # product card over the page (static/js/quick.js): only what the card shows; spec labels come from "s"
        n = sum(1 for i in range(1, len(p["photos"]) + 1) if os.path.exists(os.path.join(OUT, "img", "p", f"{p['slug']}-{i}-640.webp")))
        q = 12 if p["unit"] == "dozen" else 1
        if p["price"]: q = max(1, -(-MIN // p["price"]))
        d = {"n": n, "lbl": label(p), "badge": L(p.get("badge")) or "", "feat": L(p.get("features")) or [], "for": L(p.get("best_for")) or "",
             "spec": [[k, L(v)] for k, v in p["spec_rows"] if v], "q": q}
        if p["twin"]: d.update(twin=p["twin"], cut=p["cut"])
        if p.get("explain"): d["ex"] = L(p["explain"])
        if p["cat"] in ("safety-shoes", "workwear") or p["slug"] in ("sgr-79", "welding-coverall-navy", "welding-coverall-royal-blue", "safety-jacket"): d["sz"] = 1
        if p["printable"]: d["logo"] = 1
        return d
    data = {  # what the browser needs: one price list for cart, kit builder and order totals
        "lang": lang, "pre": pre, "wa": site["whatsapp"]["number"], "min": MIN, "vat": site["vat_rate"], "endpoint": site["order_endpoint"],
        "card": site.get("card_payment_link") or "", "ga": GA, "login": FB_ON,
        "fb": {k: FB.get(k, "") for k in ("apiKey", "authDomain", "projectId", "appId")} if FB_ON else None,
        "products": {p["slug"]: {"code": p["code"], "name": L(p["name"]), "price": p["price"], "unit": p["unit"],
                                 "u1": S["unit_" + p["unit"]][lang], "un": S["unit_" + p["unit"] + "s"][lang],
                                 "img": img(p, 1, 640) if p["photos"] else "", "url": u(f"/products/{p['slug']}.html"),
                                 "cat": p["cat"], "also": p["also"], **qv(p)} for p in P},
        "cats": [{"slug": c["slug"], "name": L(c["name"])} for c in cat["categories"]],
        "kits": [{"id": k["id"], "name": L(k["name"]), "items": k["items"]} for k in kits["kits"]],
        "areas": [L(a) for r in live for a in r["areas"]],
        "s": {k: S[k][lang] for k in ["aed", "remove", "o_empty", "o_err_trn", "o_err_req", "o_below_min", "added", "view_order", "list_price", "add_more_pre", "add_more_post",
                                         "bulk_note", "kit_qty_worker", "o_thanks", "o_thanks_sub", "excl_vat", "price_ask", "wa_hi", "o_item", "qty", "all", "kit_add_x",
                                         "o_err_phone", "o_err_email", "unit_pair", "nav_login", "nav_account", "co_show_sum", "co_hide_sum", "lg_hello",
                                         "lg_err", "lg_err_weak", "lg_err_used", "lg_err_many", "lg_err_gen", "lg_reset_sent", "lg_verify_sent", "lg_verify_need",
                                         "lg_go_up", "lg_head", "lg_email", "ck_text", "ck_yes", "ck_no", "nav_privacy",
                                         "add_to_order", "quick_wa", "best_for", "specifications", "high_x", "low_x", "ankle_height", "wa_quote_for", "wa_qty",
                                         "sizes_label", "sizes_ph", "add_logo", "in_stock", "unit_pairs", "unit_dozen", "photos_soon", "qv_close", "qv_full"] + list(SPEC_LABEL.values())},
    }
    env.filters["money"] = money
    launch_bg = "/img/launch/launch-bg" if os.path.exists(os.path.join(OUT, "img", "launch", "launch-bg-1600.webp")) else ""
    env.globals.update(certs=CERTS, mk_photo=mk_photo, launch_bg=launch_bg, asset_v=ASSET_V, site=site, t=t, L=L, u=u, unit=unit, label=label, wa=wa, img=img, fac=fac, nav=nav, nav_groups=nav_groups, lang=lang, pre=pre,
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
            "st_start", "st_start_touch", "st_open", "st_open_touch", "st_more", "st_end", "upper"]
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
        script += [f"https://www.gstatic.com/firebasejs/{FIREBASE_V}/", "https://apis.google.com/js/", "https://apis.google.com/_/scs/"]  # Google sign-in loads its helper from both paths
        connect += ["https://identitytoolkit.googleapis.com", "https://securetoken.googleapis.com"]
        frame += [f"https://{FB['authDomain']}", "https://accounts.google.com"]
    csp = (f"default-src 'self'; script-src {' '.join(script)}; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
           f"font-src 'self' https://fonts.gstatic.com; img-src {' '.join(img)}; connect-src {' '.join(connect)}; "
           f"frame-src {' '.join(frame) or chr(39) + 'none' + chr(39)}; media-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests")
    return html.replace("<!--CSP-->", f'<meta http-equiv="Content-Security-Policy" content="{csp}">', 1)

def render(env, lang, tpl, path, **ctx):
    ctx.setdefault("sticky", False); ctx.setdefault("fable", ""); ctx.setdefault("og_image", ""); ctx.setdefault("current", ""); ctx.setdefault("pop", True)
    other = ("/ar" + path) if lang == "en" else path
    ctx.setdefault("kind", ""); ctx.setdefault("noindex", False); ctx.setdefault("ld", [])
    ctx["ld"] = [Markup(json.dumps(b, ensure_ascii=False).replace("</", "<\\/")) for b in ctx["ld"]]
    html = add_csp(env.get_template(tpl).render(path=path, other_url=other, **ctx), auth=ctx["kind"] in ("login", "order"))
    rel = ("" if lang == "en" else "ar/") + ("index.html" if path == "/" else path.lstrip("/"))
    dest = os.path.join(OUT, rel); os.makedirs(os.path.dirname(dest), exist_ok=True)
    open(dest, "w", encoding="utf-8").write(html)
    return rel

def in_cat(slug): return [p for p in P if p["cat"] == slug or slug in p["also"]]

# ---- search engines and AI search: structured data (JSON-LD), so Google/ChatGPT/Perplexity read who we are, what we sell and the prices
BIZ_ID = site["domain"] + "/#business"
def shoe_from(): return min(p["price"] for p in in_cat("safety-shoes") if p["price"])

def ld_business(lang, L):
    sh = site["addresses"][0]
    return {"@context": "https://schema.org", "@type": "Store", "@id": BIZ_ID, "name": "RUN Safety",
            "alternateName": ["RUN Safety Shoes", "RUN Safety UAE", "runsafety"],
            "legalName": "Sanaa Building Tools & Materials Trading LLC", "url": site["domain"] + "/",
            "logo": site["domain"] + "/img/run-safety-logo-512.png", "image": site["domain"] + "/css/share/run-safety-share.jpg",
            "description": S["home_desc"][lang].replace("{from}", str(shoe_from())),
            "telephone": site["phones"][0]["tel"], "email": site["emails"][0]["address"],
            "address": {"@type": "PostalAddress", "streetAddress": "Al Lewara 1, near Ajman Bus Stop", "addressLocality": "Ajman", "addressRegion": "Ajman", "addressCountry": "AE"},
            "hasMap": sh.get("map") or None,
            "openingHoursSpecification": [{"@type": "OpeningHoursSpecification", "dayOfWeek": o["days"], "opens": o["from"], "closes": o["to"]} for o in sh.get("open", [])],
            "currenciesAccepted": "AED", "priceRange": "AED " + str(min(p["price"] for p in P if p["price"])) + "+",
            "areaServed": [{"@type": "AdministrativeArea", "name": a["en"]} for r in site["regions"] if r.get("live") for a in r["areas"]],
            "brand": {"@type": "Brand", "name": "RUN"},
            "knowsAbout": ["safety shoes", "steel toe safety shoes", "safety boots", "workwear", "coveralls", "welding gloves", "PPE"],
            "contactPoint": [{"@type": "ContactPoint", "telephone": ph["tel"], "contactType": "sales", "areaServed": "AE", "availableLanguage": ["English", "Arabic"]} for ph in site["phones"] if ph["tel"]]}

def ld_website(lang):
    return {"@context": "https://schema.org", "@type": "WebSite", "@id": site["domain"] + "/#website", "url": site["domain"] + "/", "name": "RUN Safety",
            "inLanguage": "ar-AE" if lang == "ar" else "en-AE", "publisher": {"@id": BIZ_ID}}

def ld_crumbs(lang, items):  # items: [(name, path)]
    pre = "" if lang == "en" else "/ar"
    return {"@context": "https://schema.org", "@type": "BreadcrumbList",
            "itemListElement": [{"@type": "ListItem", "position": i, "name": n, "item": site["domain"] + pre + pth} for i, (n, pth) in enumerate(items, 1)]}

def ld_product(lang, env, p, c, desc):
    g = env.globals; L = g["L"]; pre = "" if lang == "en" else "/ar"
    url = site["domain"] + pre + f"/products/{p['slug']}.html"
    d = {"@context": "https://schema.org", "@type": "Product", "name": g["label"](p), "description": desc, "url": url,
         "brand": {"@type": "Brand", "name": p.get("brand") or "RUN"}, "category": L(c["name"])}
    if p["code"]: d["sku"] = d["mpn"] = p["code"].replace(" ", "")
    if p["photos"]: d["image"] = [site["domain"] + g["img"](p, 1, 1400)]
    if not p.get("brand"): d["manufacturer"] = {"@id": BIZ_ID}
    if p["price"]:
        d["offers"] = {"@type": "Offer", "url": url, "priceCurrency": "AED", "price": p["price"], "availability": "https://schema.org/InStock",
                       "itemCondition": "https://schema.org/NewCondition", "seller": {"@id": BIZ_ID}, "areaServed": "AE",
                       "priceSpecification": {"@type": "UnitPriceSpecification", "price": p["price"], "priceCurrency": "AED", "valueAddedTaxIncluded": False, "unitText": g["unit"](p)}}
    return d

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
    sf = str(shoe_from()); home = t("home")
    faq = [{"q": t(f"faq_q{i}"), "a": t(f"faq_a{i}").replace("{from}", sf).replace("{min}", money(site["min_order"])).replace("{free}", money(site["free_delivery_from"]))} for i in range(1, 8)]
    pages.append(render(env, lang, "tools.html", "/tools.html", title=t("tools_title"), desc=t("tools_intro"), tools=tools, current=env.globals["u"]("/tools.html"),
                        ld=[ld_crumbs(lang, [(home, "/"), (t("nav_tools"), "/tools.html")])]))
    pages.append(render(env, lang, "home.html", "/", title=t("home_title"), desc=t("home_desc").replace("{from}", sf), heroes=heroes, ladder=ladder, rails=rails, tools=tools, sell=sell, dmap=dmap, fable="intro", s3d=s3d_data(lang),
                        faq=faq, ld=[ld_business(lang, L), ld_website(lang)]))
    for c in cat["categories"]:
        items = in_cat(c["slug"])
        filters = []
        if c["slug"] == "safety-shoes":
            items = sorted(items, key=shoe_key)
            filters = [("all", t("all")), ("high", t("f_high")), ("low", t("f_low"))] + [(k, L(v)) for k, v in cat["uses"].items()]
        sk = f"seo_{c['slug']}_"
        ctitle = t(sk + "title") if sk + "title" in S else f"{L(c['name'])} | RUN Safety"
        cdesc = t(sk + "desc").replace("{from}", sf) if sk + "desc" in S else L(c["line"]) + " " + t("cat_price_note")
        pages.append(render(env, lang, "category.html", f"/{c['slug']}.html", title=ctitle, desc=cdesc,
                            c=c, items=items, filters=filters, current=env.globals["u"](f"/{c['slug']}.html"),
                            ld=[ld_crumbs(lang, [(home, "/"), (L(c["name"]), f"/{c['slug']}.html")])]))
    for p in P:
        c = CATS[p["cat"]]
        row = ladder if any(p["slug"] in (r["high"]["slug"], r["low"]["slug"] if r["low"] else "") for r in ladder) else None
        default_qty = 12 if p["unit"] == "dozen" else 1
        if p["price"] and p["unit"] != "dozen": default_qty = max(1, -(-MIN // p["price"]))
        if p["unit"] == "dozen" and p["price"]: default_qty = max(1, -(-MIN // p["price"]))
        title = f"{env.globals['label'](p)} | {t('aed')} {p['price']} / {env.globals['unit'](p)}" if p["price"] else f"{env.globals['label'](p)} | RUN Safety"
        pdesc = env.globals["label"](p) + ". " + ("، " if lang == "ar" else ", ").join(L(p["features"])[:3]) + ". "
        if p["price"]: pdesc += t("prod_desc_price").replace("{price}", str(p["price"])).replace("{unit}", env.globals["unit"](p)) + " "
        pdesc += t("prod_desc_del")
        pages.append(render(env, lang, "product.html", f"/products/{p['slug']}.html", title=title, desc=pdesc,
                            ld=[ld_product(lang, env, p, c, pdesc), ld_crumbs(lang, [(home, "/"), (L(c["name"]), f"/{c['slug']}.html"), (env.globals["label"](p), f"/products/{p['slug']}.html")])],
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

def write_llms():
    """llms.txt: a plain summary of the business for AI search (ChatGPT, Claude, Perplexity, Gemini), with prices and page links."""
    D = site["domain"]; en = lambda v: v["en"] if isinstance(v, dict) else v
    areas = ", ".join(a["en"] for r in site["regions"] if r.get("live") for a in r["areas"])
    out = ["# RUN Safety", "",
           f"> RUN Safety sells wholesale safety shoes, workwear, welding items and PPE to companies in the UAE. Steel toe safety shoes from AED {shoe_from()} a pair. "
           f"Shop and stock in Ajman (Al Lewara 1, near Ajman Bus Stop). Shop hours: " + site["addresses"][0]["hours"]["en"] + " Delivery to all seven emirates in 2–3 days. Prices are on every product page, without VAT.", "",
           "RUN Safety is a brand of Sanaa Building Tools & Materials Trading LLC, Ajman, UAE. RUN shoes are made at the company's factory in Kanpur, India.", "",
           "## Key facts", "",
           f"- Areas served: {areas}",
           f"- Minimum order: AED {money(site['min_order'])}. Free delivery from AED {money(site['free_delivery_from'])}.",
           "- Every RUN safety shoe has a steel toe cap (200 J). High ankle and low ankle models.",
           "- Company logo printing on coveralls, pant-shirts and safety jackets.",
           f"- WhatsApp / phone: {site['whatsapp']['shown']}. Email: {site['emails'][0]['address']}",
           "- Website in English and Arabic (Arabic pages under /ar/).", ""]
    for c in cat["categories"]:
        out += [f"## {en(c['name'])}", "", f"{D}/{c['slug']}.html", ""]
        for p in in_cat(c["slug"]):
            if p["cat"] != c["slug"]: continue
            name = f"{p.get('brand') or 'RUN'} {p['code']} {en(p['name'])}" if p["code"] else f"{p.get('brand') or 'RUN'} {en(p['name'])}"
            price = f"AED {p['price']} per {p['unit']}" if p["price"] else "price on request"
            out.append(f"- [{name}]({D}/products/{p['slug']}.html): {price}. {', '.join(en(p['features'])[:3])}.")
        out.append("")
    out += ["## More pages", "", f"- [Building tools]({D}/tools.html)", f"- [Logo printing]({D}/printing.html)", f"- [Safety standards]({D}/standards.html)",
            f"- [About RUN Safety]({D}/about.html)", f"- [Contact]({D}/contact.html)", ""]
    open(os.path.join(OUT, "llms.txt"), "w", encoding="utf-8", newline="\n").write("\n".join(out))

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
    build_launch()
    logo = Image.open(os.path.join(ROOT, "..", "brand-theme", "logos", "run-safety-logo-white.png")); logo.save(os.path.join(OUT, "img", "run-safety-logo-white.png"))
    fav = Image.new("RGBA", (64, 64), (27, 35, 74, 255)); l = logo.copy(); l.thumbnail((54, 54)); fav.paste(l, ((64 - l.width) // 2, (64 - l.height) // 2), l)
    fav.save(os.path.join(OUT, "img", "favicon.png"))

LAUNCH_SRC = [os.path.join(FACTORY, "graded", "hero", "options", "opt-2-construction-bw.jpg"),  # owner pick: building site, black and white
              os.path.join(FACTORY, "graded", "hero", "launch-bg.jpg"),             # the home page's first screen: teal workshop picture
              os.path.join(FACTORY, "graded", "openart", "factory-stitching.jpg")]  # stand-in until the picture above exists
def build_launch():
    from PIL import Image
    src = next((f for f in LAUNCH_SRC if os.path.exists(f)), None)
    if not src: return
    d = os.path.join(OUT, "img", "launch"); os.makedirs(d, exist_ok=True)
    im = Image.open(src).convert("RGB")
    for w in (960, 1600, 2400):
        c = im.copy(); c.thumbnail((w, w * 2)); c.save(os.path.join(d, f"launch-bg-{w}.webp"), quality=78, method=6)

# ---- Pictures changed in Pages CMS (content/photos.json). An uploaded photo lands in docs/img/...; each build makes the sized
# copies the pages use. The picture it replaces is kept as *-orig-*.webp, so emptying the box brings the old picture back (also on GitHub,
# where the original photo folders do not exist). docs/img/photo-stamps.json remembers which photo made which copies, so the same photo
# is not redone every build (and only picture files ever sit in docs/img).
PHOTO_CFG = load("photos.json") if os.path.exists(os.path.join(ROOT, "content", "photos.json")) else {}
def upload_path(v):
    """'/img/uploads/x.jpg' from the CMS -> file in docs/. Only pictures under /img/, nothing else."""
    v = str(v or "").strip()
    if not v: return None
    if not re.fullmatch(r"/img/[\w\-./ ]+\.(?:jpe?g|png|webp)", v, flags=re.I) or ".." in v: print("photos.json: ignored", v); return None
    f = os.path.join(OUT, v.lstrip("/"))
    if not os.path.exists(f): print("photos.json: file not found", v); return None
    return f
STAMPS_F = os.path.join(OUT, "img", "photo-stamps.json")
STAMPS = json.load(open(STAMPS_F, encoding="utf-8")) if os.path.exists(STAMPS_F) else {}
def apply_photo(src, base, widths, bw=False, square=False):
    """Make base-<w>.webp from src (or put the original back when src is None)."""
    from PIL import Image, ImageOps, ImageEnhance
    name = os.path.relpath(base, OUT).replace(os.sep, "/")
    orig = lambda w: f"{base}-orig-{w}.webp"
    cur = lambda w: f"{base}-{w}.webp"
    if src is None:
        if name in STAMPS:
            for w in widths:
                if os.path.exists(orig(w)): shutil.copyfile(orig(w), cur(w))
            del STAMPS[name]
        return
    key = hashlib.sha1(open(src, "rb").read()).hexdigest() + f"|{bw}|{widths}"
    if STAMPS.get(name) == key: return
    os.makedirs(os.path.dirname(base), exist_ok=True)
    if name not in STAMPS:
        for w in widths:
            if os.path.exists(cur(w)) and not os.path.exists(orig(w)): shutil.copyfile(cur(w), orig(w))
    im = Image.open(src); im = ImageOps.exif_transpose(im).convert("RGB")
    if bw: im = ImageEnhance.Contrast(ImageOps.autocontrast(ImageOps.grayscale(im), 0.5)).enhance(1.12).convert("RGB")
    for w in widths:  # product photos: square on the site's light grey, like the others
        c = ImageOps.pad(im, (w, w), color=(236, 238, 242)) if square else im.copy()
        if not square: c.thumbnail((w, w * 2))
        c.save(cur(w), quality=80, method=6)
    STAMPS[name] = key
def apply_photos():
    lc = PHOTO_CFG.get("launch") or {}
    apply_photo(upload_path(lc.get("image")), os.path.join(OUT, "img", "launch", "launch-bg"), (960, 1600, 2400), bw=lc.get("black_white") is True)
    for i, m in enumerate((PHOTO_CFG.get("making") or [])[:6], 1):
        apply_photo(upload_path((m or {}).get("image")), os.path.join(OUT, "img", "making", f"step-{i}"), (960, 1600))
    want = {str(x.get("slug")): upload_path(x.get("image")) for x in PHOTO_CFG.get("products") or [] if x.get("slug") in BY}
    for p in P:
        if p["photos"]: apply_photo(want.get(p["slug"]), os.path.join(OUT, "img", "p", f"{p['slug']}-1"), (640, 1400), square=True)
    if STAMPS or os.path.exists(STAMPS_F): json.dump(STAMPS, open(STAMPS_F, "w", encoding="utf-8"), indent=1)
CERTS_CFG = load("certificates.json") if os.path.exists(os.path.join(ROOT, "content", "certificates.json")) else {}
CERTS = []   # filled by apply_certs(): [{title, text, thumb, big, big2}]
def apply_certs():
    """Certificates (content/certificates.json): each uploaded page becomes a small card picture and a big one to read."""
    CERTS.clear()
    for i, c in enumerate(CERTS_CFG.get("items") or [], 1):
        src = upload_path(c.get("image"))
        if not src: continue
        base = os.path.join(OUT, "img", "certs", f"cert-{i}"); apply_photo(src, base, (480, 1300))
        big2 = None; src2 = upload_path(c.get("image_2"))
        if src2: apply_photo(src2, base + "b", (1300,)); big2 = f"/img/certs/cert-{i}b-1300.webp"
        CERTS.append({"title": c.get("title") or {}, "text": c.get("text") or {}, "thumb": f"/img/certs/cert-{i}-480.webp", "big": f"/img/certs/cert-{i}-1300.webp", "big2": big2})
    json.dump(STAMPS, open(STAMPS_F, "w", encoding="utf-8"), indent=1)
def mk_photo(n, default):
    """Photo for step n of the making story: the uploaded one if there is one, else the built-in one."""
    return f"/img/making/step-{n}" if f"img/making/step-{n}" in STAMPS else default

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
    elif not os.path.exists(os.path.join(OUT, "img", "launch", "launch-bg-1600.webp")): build_launch()
    apply_photos(); apply_certs()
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
    D = site["domain"]
    def alts(x):  # each page names its English and Arabic version, so Google shows the right language
        en = x[3:] if x.startswith("/ar/") else x
        return (f'<xhtml:link rel="alternate" hreflang="en" href="{D}{en}"/><xhtml:link rel="alternate" hreflang="ar" href="{D}/ar{en}"/>'
                f'<xhtml:link rel="alternate" hreflang="x-default" href="{D}{en}"/>')
    open(os.path.join(OUT, "sitemap.xml"), "w").write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
                                                      + "".join(f"<url><loc>{D}{x}</loc>{alts(x)}</url>\n" for x in urls) + "</urlset>\n")
    # search engines and AI assistants (ChatGPT, Claude, Perplexity, Gemini) may all read the site
    bots = ["Googlebot", "Bingbot", "GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "PerplexityBot", "Google-Extended", "Applebot-Extended"]
    rule = "Disallow: /\n" if site["draft"] else "Allow: /\nDisallow: /login.html\nDisallow: /ar/login.html\n"
    open(os.path.join(OUT, "robots.txt"), "w").write("".join(f"User-agent: {b}\n" for b in ["*"] + bots) + rule + f"\nSitemap: {D}/sitemap.xml\n")
    write_llms()
    open(os.path.join(OUT, "CNAME"), "w").write("runsafety.ae\n")
    open(os.path.join(OUT, ".nojekyll"), "w").write("")
    check(pages)
    print(f"built {len(pages)} pages ({len(pages)//2} per language) -> docs/ (draft={site['draft']})")

if __name__ == "__main__":
    main()
