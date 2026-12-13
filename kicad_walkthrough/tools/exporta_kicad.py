# Le o esquematico (.kicad_sch) e a placa (.kicad_pcb) do drORT e grava as primitivas de desenho em JSON
# (coordenadas em mm, ja transformadas), para o walkthrough desenhar a tela do KiCad com o projeto real.
# Uso: python3 tools/exporta_kicad.py ../cena1/kicad/Drone.kicad_sch ../cena1/kicad/Drone.kicad_pcb src/
import sys, re, json, math

def parse(s):
    toks = re.findall(r'\(|\)|"(?:[^"\\]|\\.)*"|[^\s()]+', s)
    st = [[]]
    for t in toks:
        if t == '(': st.append([])
        elif t == ')': x = st.pop(); st[-1].append(x)
        else: st[-1].append(t[1:-1].replace('\\"', '"') if t.startswith('"') else t)
    return st[0][0]
def find(n, name): return [c for c in n if isinstance(c, list) and c and c[0] == name]
def one(n, name):
    f = find(n, name); return f[0] if f else None
def flag(n, name):
    f = one(n, name)
    return f is not None and (len(f) == 1 or f[1] in ('yes',))
def num(v): return float(v)
R = lambda v: round(v, 3)

# ============================================================ esquematico
def sch(path):
    root = parse(open(path).read())
    out = {'items': [], 'syms': {}}
    I = out['items']
    paper = one(root, 'paper'); out['paper'] = paper[1]
    tb = one(root, 'title_block')
    out['title'] = one(tb, 'title')[1] if tb and one(tb, 'title') else ''
    out['date'] = one(tb, 'date')[1] if tb and one(tb, 'date') else ''
    libs = {s[1]: s for s in find(one(root, 'lib_symbols'), 'symbol')}

    def effects(n):
        e = one(n, 'effects'); size = 1.27; just = []; hide = False
        if e:
            f = one(e, 'font'); sz = one(f, 'size') if f else None
            if sz: size = num(sz[1])
            j = one(e, 'justify'); just = j[1:] if j else []
            hide = flag(e, 'hide')
        if flag(n, 'hide'): hide = True
        return size, just, hide

    for inst in find(root, 'symbol'):
        lib = one(inst, 'lib_id')[1]
        at = one(inst, 'at'); X, Y = num(at[1]), num(at[2]); rot = num(at[3]) if len(at) > 3 else 0
        mir = one(inst, 'mirror'); mir = mir[1] if mir else None
        props = {p[1]: p for p in find(inst, 'property')}
        ref = props['Reference'][2] if 'Reference' in props else '?'
        a = math.radians(-rot)
        def T(px, py):
            py = -py
            if mir == 'x': py = -py
            if mir == 'y': px = -px
            return [R(X + px * math.cos(a) - py * math.sin(a)), R(Y + px * math.sin(a) + py * math.cos(a))]
        L = libs[lib]
        pn = one(L, 'pin_names'); pn_off = num(one(pn, 'offset')[1]) if pn and one(pn, 'offset') else 0.508
        pn_hide = bool(pn and flag(pn, 'hide'))
        pnum = one(L, 'pin_numbers'); pnum_hide = bool(pnum and flag(pnum, 'hide'))
        power = one(L, 'power') is not None
        grp = 'pwr' if ref.startswith('#') else ref
        xs, ys = [], []
        def add(it):
            it['g'] = grp; I.append(it)
            for p in it.get('pts', []): xs.append(p[0]); ys.append(p[1])
        for unit in find(L, 'symbol'):
            for el in unit[2:]:
                if not isinstance(el, list): continue
                k = el[0]
                fill = one(el, 'fill'); ft = one(fill, 'type')[1] if fill else 'none'
                sw = one(one(el, 'stroke'), 'width') if one(el, 'stroke') else None
                w = num(sw[1]) if sw and num(sw[1]) > 0 else 0.254
                if k == 'rectangle':
                    s, e = one(el, 'start'), one(el, 'end')
                    x0, y0, x1, y1 = num(s[1]), num(s[2]), num(e[1]), num(e[2])
                    add({'t': 'poly', 'pts': [T(x0, y0), T(x1, y0), T(x1, y1), T(x0, y1)], 'close': 1, 'fill': ft, 'w': w})
                elif k == 'polyline':
                    pts = [T(num(p[1]), num(p[2])) for p in find(one(el, 'pts'), 'xy')]
                    add({'t': 'poly', 'pts': pts, 'close': 0, 'fill': ft, 'w': w})
                elif k == 'circle':
                    c = one(el, 'center'); r = num(one(el, 'radius')[1])
                    add({'t': 'circle', 'c': T(num(c[1]), num(c[2])), 'r': r, 'fill': ft, 'w': w, 'pts': [T(num(c[1]) - r, num(c[2]) - r), T(num(c[1]) + r, num(c[2]) + r)]})
                elif k == 'text':
                    tat = one(el, 'at'); size, just, hide = effects(el)
                    if not hide: add({'t': 'text', 'p': T(num(tat[1]), num(tat[2])), 's': size, 'txt': el[1], 'c': 'body', 'just': just, 'rot': 0})
                elif k == 'pin':
                    pat = one(el, 'at'); px, py, pa = num(pat[1]), num(pat[2]), num(pat[3]) if len(pat) > 3 else 0
                    ln = num(one(el, 'length')[1])
                    if flag(el, 'hide'): continue
                    ex, ey = px + ln * math.cos(math.radians(pa)), py + ln * math.sin(math.radians(pa))
                    p0, p1 = T(px, py), T(ex, ey)
                    add({'t': 'pin', 'pts': [p0, p1], 'w': 0.254})
                    name = one(el, 'name')[1]; number = one(el, 'number')[1]
                    dx, dy = (p1[0] - p0[0]) / max(ln, 1e-6), (p1[1] - p0[1]) / max(ln, 1e-6)
                    vert = abs(dy) > 0.5
                    if not pn_hide and name not in ('~', '') and not power:
                        q = [R(p1[0] + dx * pn_off), R(p1[1] + dy * pn_off)]
                        jj = ('left' if (dx > 0 or dy < 0) else 'right')
                        add({'t': 'text', 'p': q, 's': 1.0, 'txt': name, 'c': 'pinname', 'just': [jj], 'rot': 90 if vert else 0, 'mid': 1})
                    if not pnum_hide and not power:
                        m = [R((p0[0] + p1[0]) / 2), R((p0[1] + p1[1]) / 2)]
                        add({'t': 'text', 'p': [m[0] - (0.5 if vert else 0), m[1] - (0 if vert else 0.5)], 's': 1.0, 'txt': number, 'c': 'pinnum', 'just': ['center'], 'rot': 90 if vert else 0})
        # propriedades visiveis (referencia e valor)
        for key in ('Reference', 'Value'):
            p = props.get(key)
            if not p or not p[2]: continue
            pat = one(p, 'at'); size, just, hide = effects(p)
            if hide: continue
            if ref.startswith('#') and key == 'Reference': continue
            # campo: o KiCad monta a caixa do texto no sistema do simbolo (angulo e justificacao do campo),
            # aplica a rotacao/espelho do simbolo e desenha o texto centrado na caixa (ver main.js)
            c1, c0 = T(1, 0), T(0, 0); c2 = T(0, -1)
            M = [R(c1[0] - c0[0]), R(c2[0] - c0[0]), R(c1[1] - c0[1]), R(c2[1] - c0[1])]
            I.append({'t': 'field', 'A': [num(pat[1]), num(pat[2])], 'P': [X, Y], 'M': M, 'fa': num(pat[3]) if len(pat) > 3 else 0,
                      's': size, 'txt': p[2], 'c': 'pwr' if ref.startswith('#') else ('ref' if key == 'Reference' else 'val'), 'just': just, 'g': grp})
        if not ref.startswith('#'):
            out.setdefault('info', {})[ref] = {'val': props['Value'][2] if 'Value' in props else '', 'lib': lib,
                                               'fp': props['Footprint'][2] if 'Footprint' in props else ''}
        if not ref.startswith('#') and xs:
            b = out['syms'].setdefault(ref, [1e9, 1e9, -1e9, -1e9])
            out['syms'][ref] = [min(b[0], min(xs)), min(b[1], min(ys)), max(b[2], max(xs)), max(b[3], max(ys))]

    for w in find(root, 'wire'):
        pts = [[num(p[1]), num(p[2])] for p in find(one(w, 'pts'), 'xy')]
        I.append({'t': 'wire', 'pts': pts, 'w': 0.254, 'g': 'wire'})
    for j in find(root, 'junction'):
        at = one(j, 'at'); I.append({'t': 'dot', 'p': [num(at[1]), num(at[2])], 'r': 0.5, 'g': 'wire'})
    for kind in ('global_label', 'label'):
        for l in find(root, kind):
            at = one(l, 'at'); size, just, hide = effects(l)
            shape = one(l, 'shape'); shape = shape[1] if shape else 'passive'
            I.append({'t': 'glabel' if kind == 'global_label' else 'label', 'p': [num(at[1]), num(at[2])], 'rot': num(at[3]) if len(at) > 3 else 0,
                      's': size, 'txt': l[1], 'shape': shape, 'just': just, 'g': 'label:' + l[1]})
    for tx in find(root, 'text'):
        at = one(tx, 'at'); size, just, hide = effects(tx)
        I.append({'t': 'text', 'p': [num(at[1]), num(at[2])], 's': size, 'txt': tx[1], 'c': 'note', 'just': just, 'rot': 0, 'g': 'note'})
    # ---- redes: une pontas de fio, pinos, rotulos e simbolos de alimentacao (para o destaque de rede)
    par = {}
    def fnd(a):
        par.setdefault(a, a)
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    def uni(a, b): par[fnd(a)] = fnd(b)
    K = lambda p: (round(p[0], 2), round(p[1], 2))
    wires = [i for i in I if i['t'] == 'wire']
    def on_wire(p):
        for w in wires:
            a, b = w['pts'][0], w['pts'][-1]
            if abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) < 1e-3 and \
               min(a[0], b[0]) - 1e-3 <= p[0] <= max(a[0], b[0]) + 1e-3 and min(a[1], b[1]) - 1e-3 <= p[1] <= max(a[1], b[1]) + 1e-3:
                yield w
    for w in wires:
        uni(K(w['pts'][0]), K(w['pts'][-1])); uni(K(w['pts'][0]), id(w))
    pts = [w['pts'][0] for w in wires] + [w['pts'][-1] for w in wires]
    for i in I:
        if i['t'] == 'pin': pts.append(i['pts'][0])
        if i['t'] in ('glabel', 'label'): pts.append(i['p']); uni(K(i['p']), 'L:' + i['txt'])
    for p in pts:
        for w in on_wire(p): uni(K(p), id(w))
    for inst in find(root, 'symbol'):
        props = {q[1]: q for q in find(inst, 'property')}
        if props.get('Reference', [0, 0, ''])[2].startswith('#'):
            at = one(inst, 'at'); uni(K([num(at[1]), num(at[2])]), 'L:' + props['Value'][2])
    names = {}
    for k in list(par):
        if isinstance(k, str): names[fnd(k)] = k[2:]
    for i in I:
        key = id(i) if i['t'] == 'wire' else K(i['pts'][0]) if i['t'] == 'pin' else K(i['p']) if i['t'] in ('glabel', 'label', 'dot') else None
        if key is None or key not in par: continue
        r = fnd(key); i['net'] = names.get(r, 'N%d' % (hash(r) % 100000))
    return out

# ============================================================ placa
def bez(p, n=10):
    out = []
    for i in range(n + 1):
        t = i / n; u = 1 - t
        out.append([R(u**3 * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t**3 * p[3][0]),
                    R(u**3 * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t**3 * p[3][1])])
    return out

def pcb(path):
    root = parse(open(path).read())
    out = {'gr': [], 'tracks': [], 'vias': [], 'zones': [], 'fps': [], 'texts': []}
    def stroke_w(n):
        s = one(n, 'stroke'); w = one(s, 'width') if s else one(n, 'width')
        return num(w[1]) if w else 0.1
    def layer(n):
        l = one(n, 'layer'); return l[1] if l else ''
    for k in ('gr_line', 'gr_curve', 'gr_arc', 'gr_circle', 'gr_rect', 'gr_poly'):
        for g in find(root, k):
            L = layer(g); w = stroke_w(g)
            if k == 'gr_line':
                s, e = one(g, 'start'), one(g, 'end'); pts = [[num(s[1]), num(s[2])], [num(e[1]), num(e[2])]]
            elif k == 'gr_curve':
                pts = bez([[num(p[1]), num(p[2])] for p in find(one(g, 'pts'), 'xy')])
            elif k == 'gr_poly':
                pts = [[num(p[1]), num(p[2])] for p in find(one(g, 'pts'), 'xy')]
            elif k == 'gr_arc':
                s, m, e = one(g, 'start'), one(g, 'mid'), one(g, 'end'); pts = [[num(s[1]), num(s[2])], [num(m[1]), num(m[2])], [num(e[1]), num(e[2])]]
            else:
                continue
            fill = one(g, 'fill'); filled = bool(fill and fill[1] in ('yes', 'solid'))
            out['gr'].append({'l': L, 'pts': pts, 'w': w, 'fill': filled, 'k': k})
    for s in find(root, 'segment'):
        a, b = one(s, 'start'), one(s, 'end')
        out['tracks'].append({'a': [num(a[1]), num(a[2])], 'b': [num(b[1]), num(b[2])], 'w': num(one(s, 'width')[1]), 'l': layer(s), 'n': one(s, 'net')[1] if one(s, 'net') else ''})
    for v in find(root, 'via'):
        at = one(v, 'at')
        out['vias'].append({'p': [num(at[1]), num(at[2])], 's': num(one(v, 'size')[1]), 'd': num(one(v, 'drill')[1]), 'n': one(v, 'net')[1] if one(v, 'net') else ''})
    for z in find(root, 'zone'):
        net = one(z, 'net'); net = net[1] if net else ''
        for fp in find(z, 'filled_polygon'):
            pts = [[R(num(p[1])), R(num(p[2]))] for p in find(one(fp, 'pts'), 'xy')]
            out['zones'].append({'l': layer(fp), 'n': net, 'pts': pts})
    for f in find(root, 'footprint'):
        at = one(f, 'at'); X, Y = num(at[1]), num(at[2]); rot = num(at[3]) if len(at) > 3 else 0
        a = math.radians(rot)
        def T(px, py): return [R(X + px * math.cos(a) + py * math.sin(a)), R(Y - px * math.sin(a) + py * math.cos(a))]
        props = {p[1]: p for p in find(f, 'property')}
        ref = props['Reference'][2] if 'Reference' in props else 'REF**'
        F = {'name': f[1], 'ref': ref, 'val': props['Value'][2] if 'Value' in props else '', 'p': [X, Y], 'rot': rot, 'side': layer(f), 'pads': [], 'g': [], 't': []}
        for p in find(f, 'pad'):
            pat = one(p, 'at'); px, py = num(pat[1]), num(pat[2]); pa = num(pat[3]) if len(pat) > 3 else 0
            sz = one(p, 'size'); dr = one(p, 'drill')
            drill = 0
            if dr:
                vals = [x for x in dr[1:] if not isinstance(x, list) and x != 'oval']
                drill = num(vals[0]) if vals else 0
            rr = one(p, 'roundrect_rratio')
            F['pads'].append({'p': T(px, py), 'rot': pa, 'w': num(sz[1]), 'h': num(sz[2]), 'shape': p[3], 'type': p[2], 'drill': drill,
                              'rr': num(rr[1]) if rr else 0, 'layers': one(p, 'layers')[1:], 'n': one(p, 'net')[1] if one(p, 'net') else '', 'num': p[1]})
        for k in ('fp_line', 'fp_rect', 'fp_circle', 'fp_poly', 'fp_arc'):
            for g in find(f, k):
                L = layer(g); w = stroke_w(g)
                if k == 'fp_line':
                    s, e = one(g, 'start'), one(g, 'end'); pts = [T(num(s[1]), num(s[2])), T(num(e[1]), num(e[2]))]; F['g'].append({'l': L, 'pts': pts, 'w': w})
                elif k == 'fp_rect':
                    s, e = one(g, 'start'), one(g, 'end'); x0, y0, x1, y1 = num(s[1]), num(s[2]), num(e[1]), num(e[2])
                    F['g'].append({'l': L, 'pts': [T(x0, y0), T(x1, y0), T(x1, y1), T(x0, y1), T(x0, y0)], 'w': w})
                elif k == 'fp_poly':
                    pts = [T(num(p[1]), num(p[2])) for p in find(one(g, 'pts'), 'xy')]
                    fill = one(g, 'fill'); F['g'].append({'l': L, 'pts': pts + [pts[0]], 'w': w, 'fill': bool(fill and fill[1] in ('yes', 'solid'))})
                elif k == 'fp_circle':
                    c, e = one(g, 'center'), one(g, 'end'); cx, cy = num(c[1]), num(c[2]); r = math.hypot(num(e[1]) - cx, num(e[2]) - cy)
                    F['g'].append({'l': L, 'c': T(cx, cy), 'r': r, 'w': w})
                elif k == 'fp_arc':
                    s, m, e = one(g, 'start'), one(g, 'mid'), one(g, 'end')
                    F['g'].append({'l': L, 'pts': [T(num(s[1]), num(s[2])), T(num(m[1]), num(m[2])), T(num(e[1]), num(e[2]))], 'w': w, 'arc': 1})
        for p in find(f, 'property') + find(f, 'fp_text'):
            if p[0] == 'property' and p[1] not in ('Reference', 'Value'): continue
            pat = one(p, 'at')
            if not pat: continue
            L = layer(p)
            if not L.endswith('SilkS') and not L.endswith('Fab'): continue
            e = one(p, 'effects'); hide = flag(p, 'hide') or (e is not None and flag(e, 'hide'))
            if hide: continue
            fnt = one(e, 'font') if e else None; sz = one(fnt, 'size') if fnt else None
            txt = p[2] if p[0] == 'property' else p[2]
            if txt == '${REFERENCE}': txt = ref
            F['t'].append({'l': L, 'p': T(num(pat[1]), num(pat[2])), 's': num(sz[1]) if sz else 1, 'txt': txt, 'rot': num(pat[3]) if len(pat) > 3 else 0})
        out['fps'].append(F)
    for g in find(root, 'gr_text'):
        at = one(g, 'at'); e = one(g, 'effects'); fnt = one(e, 'font') if e else None; sz = one(fnt, 'size') if fnt else None
        out['texts'].append({'l': layer(g), 'p': [num(at[1]), num(at[2])], 'rot': num(at[3]) if len(at) > 3 else 0, 's': num(sz[1]) if sz else 1, 'txt': g[1]})
    return out

s, p, dst = sys.argv[1], sys.argv[2], sys.argv[3]
S = sch(s); P = pcb(p)
json.dump(S, open(dst + '/sch.json', 'w'), separators=(',', ':'))
json.dump(P, open(dst + '/pcb.json', 'w'), separators=(',', ':'))
print('esquematico:', len(S['items']), 'itens,', len(S['syms']), 'simbolos;', 'placa:', len(P['gr']), 'graficos,', len(P['tracks']), 'trilhas,', len(P['vias']), 'vias,', len(P['zones']), 'zonas,', len(P['fps']), 'footprints')
