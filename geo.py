"""Small delivery map (UAE, Oman and the area around them) drawn as inline SVG at build time.

Outlines are simplified by hand from coast-town and border coordinates (lon, lat). Good enough for a
small, quiet map; not for navigation. To show a new country later, add its outline to SHAPES with the
same code used in content/site.json regions[].map, and it lights up when that region is live.
"""
from math import cos, radians
from html import escape

LON0, LON1, LAT0, LAT1 = 49.6, 60.4, 15.9, 28.2   # frame
K = 40                                            # px per degree of latitude
CX = cos(radians((LAT0 + LAT1) / 2))
W, H = round((LON1 - LON0) * CX * K), round((LAT1 - LAT0) * K)

COAST_UAE = [(51.6, 24.25), (51.75, 24.05), (52.2, 23.95), (52.73, 24.12), (53.2, 24.15), (53.9, 24.2), (54.4, 24.5), (54.7, 24.85),
             (55.15, 25.15), (55.4, 25.35), (55.6, 25.55), (55.95, 25.8), (56.08, 26.0)]
MUSANDAM = [(56.08, 26.0), (56.2, 26.2), (56.38, 26.38), (56.48, 26.25), (56.42, 25.95), (56.3, 25.62), (56.15, 25.65)]
EAST_UAE = [(56.15, 25.65), (56.3, 25.62), (56.35, 25.1), (56.37, 24.95)]
UAE_OMAN = [(56.37, 24.95), (56.05, 24.85), (55.8, 24.25), (55.6, 23.4), (55.2, 22.7)]
COAST_OMAN = [(56.37, 24.95), (56.47, 24.75), (56.75, 24.35), (57.3, 23.9), (57.9, 23.7), (58.5, 23.6), (58.8, 23.5), (59.5, 22.55), (59.8, 22.4),
              (59.6, 21.9), (59.2, 21.3), (58.7, 20.6), (58.2, 20.4), (57.8, 19.9), (57.7, 19.6), (57.85, 19.0), (56.65, 18.15), (56.0, 17.9),
              (55.3, 17.45), (54.7, 16.98), (54.1, 17.0), (53.6, 16.75), (52.95, 16.65)]
OMAN_INLAND = [(52.95, 16.65), (52.0, 19.0), (55.0, 20.0), (55.67, 22.0), (55.2, 22.7)]

SHAPES = {
    # the Arabian Peninsula as one quiet background shape (Saudi Arabia, Yemen...); UAE and Oman are drawn on top
    "land": [[(44, 31), (48.0, 31), (48.0, 29.35), (48.2, 28.9), (48.6, 28.1), (49.3, 27.4), (49.65, 27.0), (50.1, 26.4), (50.2, 25.8), (50.6, 25.2),
              (50.8, 24.75), (51.25, 24.6)] + COAST_UAE + MUSANDAM[1:] + EAST_UAE[1:] + COAST_OMAN[1:] + [(52.2, 16.15), (51.5, 15.5), (50.5, 15.0), (44, 13)],
             # Iran's coast across the water
             [(50.2, 31), (50.3, 29.9), (50.5, 29.55), (50.8, 28.95), (51.1, 28.5), (51.3, 28.0), (51.8, 27.75), (52.6, 27.4), (53.4, 26.85), (54.3, 26.65),
              (54.9, 26.55), (55.5, 26.75), (55.9, 27.0), (56.3, 27.15), (56.9, 27.05), (57.15, 26.2), (57.5, 25.75), (57.8, 25.65), (58.5, 25.55),
              (59.5, 25.4), (60.6, 25.25), (62, 25), (62, 31)]],
    "QA": [[(50.8, 24.75), (50.75, 25.5), (50.95, 26.0), (51.25, 26.15), (51.6, 25.75), (51.6, 25.3), (51.5, 24.9), (51.25, 24.6)]],
    "BH": [[(50.45, 26.25), (50.62, 26.25), (50.62, 25.8), (50.5, 25.8)]],
    "AE": [COAST_UAE + MUSANDAM[-1:] + EAST_UAE[1:] + UAE_OMAN[1:] + [(52.58, 22.94)]],
    "OM": [COAST_OMAN + OMAN_INLAND[1:] + UAE_OMAN[::-1][1:-1], MUSANDAM, [(58.6, 20.15), (58.95, 20.55), (58.95, 20.7), (58.75, 20.45)]],
}
LABEL_AT = {"AE": (53.7, 23.45), "OM": (57.2, 21.2)}
AJMAN = (55.51, 25.41)
def xy(lon, lat): return round((lon - LON0) * CX * K, 1), round((LAT1 - lat) * K, 1)
def path(polys): return " ".join("M" + " L".join("%s,%s" % xy(*p) for p in poly) + "Z" for poly in polys)

def svg(regions, L, t):
    """regions: site.json regions (with 'map' and 'live'); L/t: the page's language helpers."""
    out = [f'<svg class="dmap" viewBox="0 0 {W} {H}" role="img" aria-labelledby="dmap-t"><title id="dmap-t">{escape(t("map_head"))}</title>',
           '<defs><pattern id="dmap-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
           '<line x1="0" y1="0" x2="0" y2="6" class="h"/></pattern>'
           f'<clipPath id="dmap-clip"><rect width="{W}" height="{H}"/></clipPath></defs><g clip-path="url(#dmap-clip)">',
           f'<path class="land" d="{path(SHAPES["land"])}"/>',
           f'<path class="other" d="{path(SHAPES["QA"] + SHAPES["BH"])}"/>']
    labels = []
    ax, ay = xy(*AJMAN)
    for r in regions:
        code = r.get("map")
        if not code or code not in SHAPES: continue
        out.append(f'<path class="{"live" if r["live"] else "soon"}" data-map="{code}" d="{path(SHAPES[code])}"/>')
        if code in LABEL_AT:
            x, y = xy(*LABEL_AT[code])
            sub = "" if r["live"] else f'<tspan x="{x}" dy="15" class="sub">{escape(t("map_soon"))}</tspan>'
            labels.append(f'<text x="{x}" y="{y}" class="lbl">{escape(L(r["name"]))}{sub}</text>')
    # reach: a soft light that spreads out from the Ajman store. It is clipped to the regions that are live, so it
    # never shows delivery into a country that is still "coming soon". motion.js plays it; without it the map is simply lit.
    live = [p for r in regions if r["live"] and r.get("map") in SHAPES for p in SHAPES[r["map"]]]
    if live:
        far = max(((x - ax) ** 2 + (y - ay) ** 2) ** 0.5 for poly in live for x, y in (xy(*p) for p in poly))
        rad = round(far + 4, 1)
        out.append(f'<clipPath id="dmap-live"><path d="{path(live)}"/></clipPath><g class="reach" clip-path="url(#dmap-live)">'
                   f'<circle class="reach-fill" cx="{ax}" cy="{ay}" r="{rad}"/><circle class="reach-ring" cx="{ax}" cy="{ay}" r="{rad}"/></g>')
    out += labels
    out.append(f'<circle class="pulse" cx="{ax}" cy="{ay}" r="6"/><circle class="dot" cx="{ax}" cy="{ay}" r="3.2"/>')
    out.append(f'<text x="{round(ax - 10, 1)}" y="{round(ay - 9, 1)}" class="store">{escape(t("map_store"))}</text>')
    out.append('</g></svg>')
    return "".join(out)
