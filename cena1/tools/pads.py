import re,sys,math
s=open(sys.argv[1]).read()
OX,OY=203.534,74.535
def blocks(s,tag):
    out=[];i=0
    while True:
        j=s.find('('+tag+' ',i)
        if j<0:break
        d=0
        for k in range(j,len(s)):
            if s[k]=='(':d+=1
            elif s[k]==')':
                d-=1
                if d==0:break
        out.append(s[j:k+1]);i=k+1
    return out
want=sys.argv[2].split(',')
for b in blocks(s,'footprint'):
    ref=re.search(r'\(property "Reference" "([^"]*)"',b).group(1)
    if ref not in want: continue
    at=[float(v) for v in re.search(r'\n\t\t\(at ([^)]+)\)',b).group(1).split()]
    x0,y0=at[0],at[1]; rot=at[2] if len(at)>2 else 0
    print(f"== {ref} at board-rel ({x0-OX:.3f},{y0-OY:.3f}) rot {rot}")
    a=math.radians(rot)
    for p in blocks(b,'pad'):
        m=re.match(r'\(pad "([^"]*)" (\w+) (\w+)',p)
        pa=[float(v) for v in re.search(r'\(at ([^)]+)\)',p).group(1).split()]
        sz=re.search(r'\(size ([^)]+)\)',p).group(1)
        dr=re.search(r'\(drill ([^)]+)\)',p)
        # kicad: rotation CCW in screen (y down)
        px,py=pa[0],pa[1]
        gx=x0+px*math.cos(a)+py*math.sin(a); gy=y0-px*math.sin(a)+py*math.cos(a)
        print(f"  pad {m.group(1):4} {m.group(2):10} {m.group(3):8} local({px:7.2f},{py:7.2f}) rel({gx-OX:8.3f},{gy-OY:8.3f}) size {sz} drill {dr.group(1) if dr else '-'}")
    for g in re.finditer(r'\(fp_(rect|line|circle|poly|text)[^\n]*?\n(?:.*?\n)*?\t\t\)',b):
        pass
    lays=re.findall(r'\(fp_(\w+)\s*\n?\s*\(start ([-\d. ]+)\)\s*\(end ([-\d. ]+)\)[\s\S]*?\(layer "([^"]+)"\)',b)
    for t,st,en,l in lays:
        if l in('F.CrtYd','F.Fab','B.CrtYd','B.Fab','F.SilkS','Edge.Cuts','Dwgs.User','User.1'):
            print(f"   fp_{t} {st} -> {en} [{l}]")
