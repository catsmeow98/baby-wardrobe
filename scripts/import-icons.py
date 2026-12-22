#!/usr/bin/env python3
"""
Imports hand-drawn item icons from an Inkscape SVG into src/lib/drawn-icons.ts.

Usage:  python3 scripts/import-icons.py full  path/to/icons.svg
        python3 scripts/import-icons.py small path/to/icons-small.svg

Each icon is labelled with a text object under it naming the item type in any word order ("bodysuit, short sleeve" or
"Short-sleeve bodysuit"). Every visible path, circle, ellipse, rect or line above a label belongs to that icon. Each icon
is scaled so its larger side fills 20 of the 24 grid units and centred, so where it sits on the page and how big it was
drawn don't matter. Line widths in the file are ignored: the app draws them (see ItemIcon). Icons already imported for
the other set are kept.
"""
import json, math, re, sys
import xml.etree.ElementTree as ET

ROOT = __file__.rsplit('/scripts/', 1)[0]
OUT = f'{ROOT}/src/lib/drawn-icons.ts'
SVG = '{http://www.w3.org/2000/svg}'

def names():
    src = open(f'{ROOT}/src/lib/domain/survey.ts').read()
    block = src[src.index('CATEGORY_NAMES'):]
    block = block[:block.index('};')]
    return dict(re.findall(r"^\s+(\w+): '([^']+)'", block, re.M))

def words(s):
    return tuple(sorted(w for w in re.split(r'[^a-z]+', s.lower().replace('long-sleeve', 'long sleeve').replace('short-sleeve', 'short sleeve')) if w and w != 'small'))

# --- transforms ---
def mul(a, b):
    return (a[0]*b[0]+a[2]*b[1], a[1]*b[0]+a[3]*b[1], a[0]*b[2]+a[2]*b[3], a[1]*b[2]+a[3]*b[3], a[0]*b[4]+a[2]*b[5]+a[4], a[1]*b[4]+a[3]*b[5]+a[5])
def parse_tf(s):
    m = (1, 0, 0, 1, 0, 0)
    for name, args in re.findall(r'(\w+)\(([^)]*)\)', s or ''):
        v = [float(x) for x in re.findall(r'[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?', args)]
        if name == 'translate': t = (1, 0, 0, 1, v[0], v[1] if len(v) > 1 else 0)
        elif name == 'scale': t = (v[0], 0, 0, v[1] if len(v) > 1 else v[0], 0, 0)
        elif name == 'matrix': t = tuple(v)
        elif name == 'rotate':
            a = math.radians(v[0]); c, s_ = math.cos(a), math.sin(a)
            t = (c, s_, -s_, c, 0, 0)
            if len(v) == 3: t = mul(mul((1, 0, 0, 1, v[1], v[2]), t), (1, 0, 0, 1, -v[1], -v[2]))
        else: continue
        m = mul(m, t)
    return m
def ap(m, x, y): return (m[0]*x+m[2]*y+m[4], m[1]*x+m[3]*y+m[5])

# --- path data to absolute segments: ('M',[x,y]) ('L',[x,y]) ('C',[x1,y1,x2,y2,x,y]) ('Z',[]) ---
TOK = re.compile(r'[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?')
NARG = {'M': 2, 'L': 2, 'H': 1, 'V': 1, 'C': 6, 'S': 4, 'Q': 4, 'T': 2, 'A': 7, 'Z': 0}
def arc_to_cubic(x1, y1, rx, ry, phi, fa, fs, x2, y2):
    if rx == 0 or ry == 0: return [('L', [x2, y2])]
    phi = math.radians(phi); cp, sp = math.cos(phi), math.sin(phi)
    dx, dy = (x1-x2)/2, (y1-y2)/2
    x1p, y1p = cp*dx+sp*dy, -sp*dx+cp*dy
    rx, ry = abs(rx), abs(ry); lam = x1p**2/rx**2+y1p**2/ry**2
    if lam > 1: rx *= math.sqrt(lam); ry *= math.sqrt(lam)
    num = rx*rx*ry*ry-rx*rx*y1p*y1p-ry*ry*x1p*x1p; den = rx*rx*y1p*y1p+ry*ry*x1p*x1p
    co = math.sqrt(max(0, num/den)) * (-1 if fa == fs else 1)
    cxp, cyp = co*rx*y1p/ry, -co*ry*x1p/rx
    cx, cy = cp*cxp-sp*cyp+(x1+x2)/2, sp*cxp+cp*cyp+(y1+y2)/2
    ang = lambda ux, uy, vx, vy: math.atan2(ux*vy-uy*vx, ux*vx+uy*vy)
    t1 = ang(1, 0, (x1p-cxp)/rx, (y1p-cyp)/ry); dt = ang((x1p-cxp)/rx, (y1p-cyp)/ry, (-x1p-cxp)/rx, (-y1p-cyp)/ry)
    if not fs and dt > 0: dt -= 2*math.pi
    if fs and dt < 0: dt += 2*math.pi
    n = max(1, math.ceil(abs(dt)/(math.pi/2))); d = dt/n; k = 4/3*math.tan(d/4); out = []
    for i in range(n):
        a1, a2 = t1+i*d, t1+(i+1)*d
        p = lambda a: (cx+rx*math.cos(a)*cp-ry*math.sin(a)*sp, cy+rx*math.cos(a)*sp+ry*math.sin(a)*cp)
        dp = lambda a: (-rx*math.sin(a)*cp-ry*math.cos(a)*sp, -rx*math.sin(a)*sp+ry*math.cos(a)*cp)
        P1, P2 = p(a1), p(a2); D1, D2 = dp(a1), dp(a2)
        out.append(('C', [P1[0]+k*D1[0], P1[1]+k*D1[1], P2[0]-k*D2[0], P2[1]-k*D2[1], P2[0], P2[1]]))
    return out
def absolute(d):
    t = TOK.findall(d); i = 0; cmd = None; cx = cy = sx = sy = 0; out = []; last_c = None; last_q = None
    while i < len(t):
        if t[i].isalpha(): cmd = t[i]; i += 1
        C = cmd.upper(); rel = cmd.islower(); n = NARG[C]
        if C == 'Z': out.append(('Z', [])); cx, cy = sx, sy; last_c = last_q = None; continue
        a = [float(x) for x in t[i:i+n]]; i += n
        if C in 'MLT':
            if rel: a = [a[0]+cx, a[1]+cy]
        elif C == 'H': a = [a[0]+(cx if rel else 0), cy]
        elif C == 'V': a = [cx, a[0]+(cy if rel else 0)]
        elif C in 'CSQ':
            if rel: a = [v+(cx if k % 2 == 0 else cy) for k, v in enumerate(a)]
        elif C == 'A':
            if rel: a[5] += cx; a[6] += cy
        if C == 'M':
            out.append(('M', a)); cx, cy = a; sx, sy = a; cmd = 'l' if rel else 'L'; last_c = last_q = None; continue
        if C in 'LHV': out.append(('L', a)); cx, cy = a; last_c = last_q = None
        elif C == 'C': out.append(('C', a)); last_c = a[2:4]; cx, cy = a[4:]; last_q = None
        elif C == 'S':
            r = [2*cx-last_c[0], 2*cy-last_c[1]] if last_c else [cx, cy]
            out.append(('C', r+a)); last_c = a[0:2]; cx, cy = a[2:]; last_q = None
        elif C in 'QT':
            if C == 'T': q = [2*cx-last_q[0], 2*cy-last_q[1]] if last_q else [cx, cy]; end = a
            else: q = a[:2]; end = a[2:]
            out.append(('C', [cx+2/3*(q[0]-cx), cy+2/3*(q[1]-cy), end[0]+2/3*(q[0]-end[0]), end[1]+2/3*(q[1]-end[1])]+end))
            last_q = q; cx, cy = end; last_c = None
        elif C == 'A':
            out += arc_to_cubic(cx, cy, a[0], a[1], a[2], int(a[3]), int(a[4]), a[5], a[6]); cx, cy = a[5], a[6]; last_c = last_q = None
    return out
def ellipse(cx, cy, rx, ry):
    k = 0.5523
    return [('M', [cx+rx, cy]), ('C', [cx+rx, cy+k*ry, cx+k*rx, cy+ry, cx, cy+ry]), ('C', [cx-k*rx, cy+ry, cx-rx, cy+k*ry, cx-rx, cy]),
            ('C', [cx-rx, cy-k*ry, cx-k*rx, cy-ry, cx, cy-ry]), ('C', [cx+k*rx, cy-ry, cx+rx, cy-k*ry, cx+rx, cy]), ('Z', [])]
def tf_segs(segs, m):
    out = []
    for c, a in segs:
        out.append((c, [v for k in range(0, len(a), 2) for v in ap(m, a[k], a[k+1])]))
    return out
def points(segs):
    P = []; cur = None
    for c, a in segs:
        if c in 'ML': P.append(a); cur = a
        elif c == 'C':
            for k in range(1, 9):
                t = k/8; u = 1-t
                P.append([u**3*cur[0]+3*u*u*t*a[0]+3*u*t*t*a[2]+t**3*a[4], u**3*cur[1]+3*u*u*t*a[1]+3*u*t*t*a[3]+t**3*a[5]])
            cur = a[4:]
    return P

def hidden(el): return 'display:none' in (el.get('style') or '').replace(' ', '') or el.get('display') == 'none'

def collect(path):
    root = ET.parse(path).getroot(); shapes = []; labels = []
    def walk(el, m):
        if hidden(el): return
        m = mul(m, parse_tf(el.get('transform')))
        tag = el.tag.replace(SVG, '')
        if tag == 'text':
            txt = ' '.join(''.join(el.itertext()).split())
            x = float(el.get('x') or 0); y = float(el.get('y') or 0)
            fs = float((re.search(r'font-size:([\d.]+)', el.get('style') or '') or [0, 16])[1])
            labels.append((txt, ap(m, x + len(txt)*fs*0.25, y))); return
        segs = None
        if tag == 'path' and el.get('d'): segs = absolute(el.get('d'))
        elif tag in ('circle', 'ellipse'):
            r = float(el.get('r') or 0)
            segs = ellipse(float(el.get('cx') or 0), float(el.get('cy') or 0), float(el.get('rx') or r), float(el.get('ry') or r))
        elif tag == 'rect':
            x, y, w, h = (float(el.get(k) or 0) for k in ('x', 'y', 'width', 'height'))
            segs = [('M', [x, y]), ('L', [x+w, y]), ('L', [x+w, y+h]), ('L', [x, y+h]), ('Z', [])]
        elif tag == 'line':
            segs = [('M', [float(el.get('x1')), float(el.get('y1'))]), ('L', [float(el.get('x2')), float(el.get('y2'))])]
        elif tag in ('polyline', 'polygon'):
            v = [float(x) for x in re.findall(r'[-+]?(?:\d+\.?\d*|\.\d+)', el.get('points') or '')]
            segs = [('M', v[:2])] + [('L', v[k:k+2]) for k in range(2, len(v), 2)] + ([('Z', [])] if tag == 'polygon' else [])
        if segs and tag not in ('defs',):
            dot = tag in ('circle', 'ellipse') and 'fill:none' not in (el.get('style') or '').replace(' ', '')
            shapes.append((tf_segs(segs, m), dot)); return
        if tag in ('defs', 'image', 'namedview', 'metadata'): return
        for ch in el: walk(ch, m)
    walk(root, (1, 0, 0, 1, 0, 0))
    return shapes, labels

def main(which, path):
    keys = {words(v): k for k, v in names().items()}
    shapes, labels = collect(path)
    found = {}
    for txt, pos in labels:
        k = keys.get(words(txt))
        if not k: print(f'  ! no item type called "{txt}": skipped'); continue
        found[k] = {'pos': pos, 'shapes': []}
    for segs, dot in shapes:
        P = points(segs); cx = sum(p[0] for p in P)/len(P); cy = sum(p[1] for p in P)/len(P)
        below = [(k, v) for k, v in found.items() if v['pos'][1] > cy - 5]
        if not below: continue
        k, v = min(below, key=lambda kv: (kv[1]['pos'][1]-cy) + 2*abs(kv[1]['pos'][0]-cx))
        v['shapes'].append((segs, dot))
    F = lambda v: ('%.2f' % v).rstrip('0').rstrip('.').replace('-0', '0') if abs(v) >= 0.005 else '0'
    result = {}
    for k, v in found.items():
        if not v['shapes']: print(f'  ! {k}: label found but nothing drawn above it'); continue
        P = [p for s, _ in v['shapes'] for p in points(s)]
        x0, y0 = min(p[0] for p in P), min(p[1] for p in P); x1, y1 = max(p[0] for p in P), max(p[1] for p in P)
        s = 20/max(x1-x0, y1-y0); ox = 12-(x0+x1)/2*s; oy = 12-(y0+y1)/2*s
        ds = []
        for segs, dot in v['shapes']:
            d = ''
            for c, a in segs:
                if c == 'Z': d += 'Z'; continue
                pts = ' '.join(f'{F(a[i]*s+ox)} {F(a[i+1]*s+oy)}' for i in range(0, len(a), 2))
                d += c + pts
            ds.append(('*' if dot else '') + d)
        result[k] = ds
        print(f'  {k}: {len(ds)} shape(s)')
    cur = {'full': {}, 'small': {}}
    try:
        m = re.search(r'/\* DATA (.*) DATA \*/', open(OUT).read(), re.S)
        if m: cur = json.loads(m.group(1))
    except FileNotFoundError: pass
    cur[which].update(result)
    body = json.dumps(cur, separators=(',', ':'))
    ts = f"""// Generated by scripts/import-icons.py from the hand-drawn icon files. Don't edit by hand: re-run the script.
/* DATA {body} DATA */
const data: {{ full: Record<string, string[]>; small: Record<string, string[]> }} = {body};

/** Hand-drawn icons, full detail: shown at 40 px and up. Paths on the 24×24 grid; a leading * marks a filled dot. */
export const DRAWN_FULL = data.full;
/** Hand-drawn icons with the small details left out: shown under 40 px (the full one stands in until drawn). */
export const DRAWN_SMALL = data.small;
"""
    open(OUT, 'w').write(ts)
    print(f'wrote {OUT}: {len(cur["full"])} full, {len(cur["small"])} small')

if __name__ == '__main__':
    if len(sys.argv) != 3 or sys.argv[1] not in ('full', 'small'): sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
