import re, json, os, sys
BASE=sys.argv[1] if len(sys.argv)>1 else './ptlernbuch'
OUT=sys.argv[2] if len(sys.argv)>2 else 'data.js'
def read(p): return open(os.path.join(BASE,p),encoding='utf-8').read()
UNKNOWN=set()

def strip_comments(s): return re.sub(r'(?<!\\)%[^\n]*','',s)

def grp(s,i):
    """s[i]=='{' -> (content, index after closing brace)"""
    assert s[i]=='{', s[i:i+40]
    d=0; j=i
    while j<len(s):
        c=s[j]
        if c=='\\': j+=2; continue
        if c=='{': d+=1
        elif c=='}':
            d-=1
            if d==0: return s[i+1:j], j+1
        j+=1
    raise ValueError('unbalanced '+s[i:i+60])

def skipws(s,i):
    while i<len(s) and s[i] in ' \t\n': i+=1
    return i

def arg(s,i):
    i=skipws(s,i)
    return grp(s,i)

def opt(s,i):
    k=skipws(s,i)
    if k<len(s) and s[k]=='[':
        e=s.index(']',k); return s[k+1:e], e+1
    return None, i

DROP0={'noindent','par','small','footnotesize','normalsize','itshape','centering','raggedright','newline','clearpage','smallskip','medskip','bigskip','hfill','linewidth','toprule','midrule','bottomrule','scriptsize','large','Large','bfseries','tabcolsep','arraystretch','relax'}
def conv(s, it=False):
    s=re.sub(r'\s*\n\s*',' ',s)
    s=s.replace('$\\to$','→').replace('$-$','−').replace('\\^{}','^').replace('\\~{}','~')
    out=[]; i=0; n=len(s)
    while i<n:
        c=s[i]
        if c=='\\':
            if i+1<n and not s[i+1].isalpha():
                d=s[i+1]
                if d=='\\':
                    _,j=opt(s,i+2); out.append('\n'); i=j; continue
                if d==',': out.append('\u202f')
                elif d==' ': out.append(' ')
                elif d in '&%_#$': out.append(d)
                elif d=='{' or d=='}': out.append(d)
                else: UNKNOWN.add('\\'+d)
                i+=2; continue
            m=re.match(r'\\([a-zA-Z]+)',s[i:]); name=m.group(1); j=i+m.end()
            if j<n and s[j]=='*': j+=1
            if name in ('pt','textit','emph'):
                a,j=arg(s,j); inner=conv(a,True); out.append(inner if it else '<i>'+inner+'</i>')
            elif name=='textbf':
                a,j=arg(s,j); out.append('<b>'+conv(a,it)+'</b>')
            elif name=='textcolor':
                _,j=arg(s,j); a,j=arg(s,j); out.append(conv(a,it))
            elif name in ('textup','textsf','texttt','textrm','textnormal'):
                a,j=arg(s,j); out.append(conv(a,False))
            elif name=='foreignlanguage':
                _,j=arg(s,j); a,j=arg(s,j); out.append(conv(a,it))
            elif name=='luecke':
                _,j=opt(s,j)
                k=skipws(s,j)
                if k<n and s[k:k+2]=='{}': j=k+2
                out.append('_____')
            elif name in ('ldots','dots'):
                out.append('…')
                k=skipws(s,j)
                if s[k:k+2]=='{}': j=k+2
            elif name=='texteuro': out.append('€'); j=j+2 if s[j:j+2]=='{}' else j
            elif name=='textperiodcentered': out.append(' · '); j=j+2 if s[j:j+2]=='{}' else j
            elif name=='textbullet': out.append('•'); j=j+2 if s[j:j+2]=='{}' else j
            elif name in ('quad','qquad'): out.append(' · ')
            elif name in ('renewcommand','setlength'):
                _,j=arg(s,j); _,j=arg(s,j)
            elif name in ('vspace','hspace'):
                _,j=arg(s,j)
            elif name in ('begin','end'):
                _,j=arg(s,j)
            elif name=='to': out.append('→')
            elif name in DROP0: out.append(' ' if name!='par' else '\n')
            else:
                UNKNOWN.add('\\'+name)
            i=j; continue
        if c in '{}': i+=1; continue
        if c=='~': out.append('\u00a0'); i+=1; continue
        if c=='$': UNKNOWN.add('$'); i+=1; continue
        out.append(c); i+=1
    t=''.join(out)
    t=t.replace('---','—').replace('--','–')
    t=re.sub(r'[ \t]+',' ',t)
    t=re.sub(r' ?\n ?','\n',t)
    t=re.sub(r'\n{3,}','\n\n',t)
    t=re.sub(r'<(i|b)></\1>','',t)
    t=re.sub(r'^(\s*·\s*)+|(\s*·\s*)+$','',t.strip())
    return t.strip()

def plain(s): return re.sub(r'<[^>]+>','',conv(s)).replace('\n',' ').strip()

def parse_table(body):
    body=re.sub(r'\\(toprule|midrule|bottomrule)','',body)
    rows=[]
    for r in re.split(r'\\\\(?:\[[^\]]*\])?',body):
        if not r.strip(): continue
        cells=[]
        # ampersands not escaped
        parts=re.split(r'(?<!\\)&',r)
        for c in parts:
            cs=c.strip()
            if cs.startswith('\\multicolumn'):
                k=len('\\multicolumn')
                nn,k=arg(cs,k); _,k=arg(cs,k); cont,k=arg(cs,k)
                cells.append({'x':conv(cont),'c':int(nn)})
            else: cells.append(conv(c))
        rows.append(cells)
    return rows

def cell_text(c): return c['x'] if isinstance(c,dict) else c

def parse(text):
    text=strip_comments(text)
    blocks=[]
    pat=re.compile(r'\\(lektion|section|subsection|aufgabe|testaufgabe|testkapitel|chapter)\*?\s*\{|\\begin\{(\w+)\}')
    def flush(txt):
        for para in re.split(r'\n\s*\n',txt):
            t=conv(para)
            if t.strip(): blocks.append({'t':'p','x':t})
    i=0
    while True:
        m=pat.search(text,i)
        if not m:
            flush(text[i:]); break
        flush(text[i:m.start()])
        if m.group(1):
            kind=m.group(1); j=m.end()-1
            title,j=grp(text,j)
            if kind=='lektion': blocks.append({'t':'lektion','x':conv(title)})
            elif kind=='section': blocks.append({'t':'sec','x':conv(title)})
            elif kind=='subsection': blocks.append({'t':'sub','x':conv(title)})
            elif kind=='aufgabe': blocks.append({'t':'aufg','x':conv(title)})
            elif kind=='testaufgabe':
                pts,j=arg(text,j); blocks.append({'t':'aufg','x':conv(title),'pt':int(pts)})
            elif kind=='testkapitel': blocks.append({'t':'tk','x':conv(title)})
            i=j; continue
        name=m.group(2); j=m.end()
        end=text.find('\\end{'+name+'}',j)
        if end<0: raise ValueError('no end for '+name)
        nxt=end+len('\\end{'+name+'}')
        if name in ('dialog','grammatik','landeskunde','aussprache'):
            title,k=arg(text,j); body=text[k:end]
            if name=='dialog':
                zeilen=[]; p=0
                while True:
                    q=body.find('\\spr',p)
                    if q<0: break
                    sp,q2=arg(body,q+4); tx,q3=arg(body,q2)
                    zeilen.append([plain(sp),plain(tx)]); p=q3
                blocks.append({'t':'dialog','x':conv(title),'z':zeilen})
            else:
                blocks.append({'t':name,'x':conv(title),'b':parse(body)})
        elif name=='vokabeln':
            body=text[j:end]; z=[]; p=0
            while True:
                q=body.find('\\vk',p)
                if q<0: break
                a,q2=arg(body,q+3); b,q3=arg(body,q2); z.append([plain(a),plain(b)]); p=q3
            blocks.append({'t':'vok','z':z})
        elif name=='tabular':
            _,k=opt(text,j); _,k=arg(text,k)
            rows=parse_table(text[k:end])
            kopf=bool(rows) and all((not cell_text(c)) or cell_text(c).startswith('<b>') for c in rows[0]) and any(cell_text(c) for c in rows[0])
            blocks.append({'t':'tab','r':rows,'h':kopf})
        elif name in ('itemize','enumerate'):
            o,k=opt(text,j); body=text[k:end]
            items=[conv(x) for x in re.split(r'\\item\b',body)[1:]]
            b={'t':'ul' if name=='itemize' else 'ol','i':items}
            if name=='enumerate':
                lab='1'
                if o and 'Alph' in o: lab='A'
                elif o and 'alph' in o: lab='a'
                b['l']=lab
            blocks.append(b)
        elif name in ('center','portuguese'):
            blocks.extend(parse(text[j:end]))
        elif name=='tcolorbox':
            _,k=opt(text,j); blocks.append({'t':'box','b':parse(text[k:end])})
        else:
            UNKNOWN.add('env:'+name)
        i=nxt
    return blocks

def label(l,k):
    return {'a':chr(97+k)+')','A':chr(65+k)+')','1':str(k+1)+'.'}[l]
def to_text(blocks):
    lines=[]
    for b in blocks:
        if b['t']=='p': lines.append(re.sub(r'<[^>]+>','',b['x']))
        elif b['t'] in ('ul','ol'):
            for k,x in enumerate(b['i']):
                lines.append((label(b['l'],k) if b['t']=='ol' else '•')+' '+re.sub(r'<[^>]+>','',x))
        elif b['t']=='tab':
            for r in b['r']: lines.append(' | '.join(cell_text(c) for c in r))
    return '\n'.join(lines)

def solutions(text, prefix):
    text=strip_comments(text)
    text=re.sub(r'\\(begin|end)\{portuguese\}','',text)
    text=re.sub(r'\\section\*\{[^}]*\}','',text)
    ausw=None
    if '\\bigskip' in text:
        text,rest=text.split('\\bigskip',1); ausw=to_text(parse(rest))
    parts=re.split(r'\\textbf\{(\d+(?:\.\d+)?)\}',text)
    sol={}
    for k in range(1,len(parts),2):
        key=parts[k]; body=parts[k+1]
        sol[key]=to_text(parse(body)) if body.strip() else ''
    return sol,ausw

def group_name(sec):
    s=sec.lower()
    for k,v in (('dialog','Dialog'),('wortschatz','Wortschatz'),('grammatik','Grammatik'),('aussprache','Aussprache'),('aufgabe','Aufgaben'),('landeskunde','Landeskunde')):
        if s.startswith(k): return v
    return sec

def build_groups(blocks, sols, nr_prefix, test=False):
    ziel=[]; cur=None; secs=[]; titel=None
    for b in blocks:
        if b['t'] in ('lektion','tk'): titel=b['x']; continue
        if b['t']=='sec': cur={'n':group_name(b['x']),'b':[]}; secs.append(cur); continue
        if cur is None: ziel.append(b); continue
        cur['b'].append(b)
    if test:  # Tests haben keine \section: alles ab erster Aufgabe
        pass
    groups={}; order=[]
    def add(g,b):
        if g not in groups: groups[g]=[]; order.append(g)
        groups[g].append(b)
    for s in secs:
        # Aufgaben gruppieren
        if s['n']=='Aufgaben':
            cur_a=None; k=0
            for b in s['b']:
                if b['t']=='aufg':
                    k+=1; cur_a={'t':'aufg','nr':k,'x':b['x'],'b':[]}
                    if 'pt' in b: cur_a['pt']=b['pt']
                    sk=f'{nr_prefix}{k}'
                    if sk in sols: cur_a['l']=sols[sk]
                    add('Aufgaben',cur_a)
                elif cur_a is not None: cur_a['b'].append(b)
                else: add('Aufgaben',b)
            continue
        for b in s['b']:
            if b['t'] in ('landeskunde','aussprache','dialog','grammatik'):
                add({'landeskunde':'Landeskunde','aussprache':'Aussprache','dialog':'Dialog','grammatik':'Grammatik'}[b['t']],b)
            else: add(s['n'],b)
    return titel, ziel, [[g,groups[g]] for g in order]

def cards_from(blocks, nr):
    cards=[]
    def add(pt,de,n=''):
        if pt and de: cards.append([nr,pt,de,n])
    for b in blocks:
        if b['t']=='vok':
            for pt,de in b['z']: add(pt,de)
        elif b['t']=='tab':
            rows=b['r']
            if b['h']:  # Länder: Land | m | w | Deutsch
                for r in rows[1:]:
                    c=[plain(cell_text(x)) for x in r]
                    if len(c)>=4: add(c[0],c[3],c[1]+' / '+c[2])
            else:
                for r in rows:
                    c=[plain(cell_text(x)) for x in r]
                    for k in range(0,len(c)-1,2):
                        a,bb=c[k],c[k+1]
                        if not a or not bb: continue
                        if re.fullmatch(r'[\d.]+',a): add(bb,a)
                        else: add(a,bb)
    return cards

# ---------------- Lektionen
lekt=[]; karten=[]
def lesson_file(n): return f'lektionen/lektion{n:02d}.tex'
solsall={}
for n in range(1,17):
    sol,_=solutions(read(f'loesungen/loes{n:02d}.tex'),'')
    solsall[n]=sol
for n in range(1,17):
    t=read(lesson_file(n))
    t=re.sub(r'\\input\{([^}]+)\}',lambda m: read(m.group(1)+'.tex'),t)
    blocks=parse(t)
    titel,ziel,groups=build_groups(blocks,{f'{n}.{k}':v for k,v in solsall[n].items()} and {k:v for k,v in solsall[n].items()},f'{n}.')
    wort=[b for g,bl in groups if g=='Wortschatz' for b in bl]
    ks=cards_from(wort,n); karten+=ks
    lekt.append({'nr':n,'titel':titel,'ziel':'\n'.join(z['x'] for z in ziel),'g':groups,'k':len(ks)})

seen=set(); kk=[]
for k in karten:
    t=(k[0],k[1],k[2])
    if t not in seen: seen.add(t); kk.append(k)
karten=kk
# ---------------- Tests
tests={}
for tn,after in (('a1',8),('a2',16)):
    t=read(f'tests/test_{tn}.tex')
    blocks=parse(t)
    sol,ausw=solutions(read(f'loesungen/loes_test_{tn}.tex'),'')
    # Tests haben keine \section: künstliche Sektion Aufgaben einfügen
    nb=[]; started=False
    for b in blocks:
        if b['t']=='aufg' and not started:
            nb.append({'t':'sec','x':'Aufgaben'}); started=True
        nb.append(b)
    titel,ziel,groups=build_groups(nb,sol,'')
    tests[after]={'nr':'Test '+tn.upper(),'titel':titel,'ziel':'\n'.join(z['x'] for z in ziel),'g':groups,'test':True,'ausw':ausw}
# Reihenfolge einfügen
liste=[]
for l in lekt:
    liste.append(l)
    if l['nr'] in tests: liste.append(tests[l['nr']])

# ---------------- Einleitungen
intro_book=parse(read('portugiesisch_lernbuch.tex').split('\\chapter*{Wie du mit diesem Buch lernst}')[1].split('\\tableofcontents')[0])
vt=read('portugiesisch_verben.tex')
intro_verb=parse(vt.split('\\chapter*{So liest du dieses Buch}')[1].split('\\tableofcontents')[0])

# ---------------- Verben
ve=read('verben/verbeintraege.tex')
ZEITEN=['Presente','Perfeito','Imperfeito','Futuro','Condicional','Conjuntivo']
gruppen=[]; verben=[]
pos=[(m.start(),'ch',m) for m in re.finditer(r'\\chapter\*\{',ve)]+[(m.start(),'vk',m) for m in re.finditer(r'\\verbkopf\{',ve)]
pos.sort(key=lambda x:x[0])
for k,(st,kind,m) in enumerate(pos):
    en=pos[k+1][0] if k+1<len(pos) else len(ve)
    seg=ve[st:en]
    if kind=='ch':
        title,_=grp(seg,len('\\chapter*'))
        gruppen.append(plain(title)); continue
    j=len('\\verbkopf')
    key,j=arg(seg,j); inf,j=arg(seg,j); de,j=arg(seg,j); typ,j=arg(seg,j); pg,j=arg(seg,j)
    rest=seg[j:]
    tabs=[parse_table(x) for x in re.findall(r'\\begin\{tabular\}\{[^\n]*\}(.*?)\\end\{tabular\}',rest,re.S)]
    f=[]
    for tb in tabs:
        hdr=[plain(cell_text(c)) for c in tb[0]][1:]
        for ci,tn in enumerate(hdr):
            assert tn==ZEITEN[len(f)], (inf,tn)
            f.append([plain(cell_text(r[ci+1])) for r in tb[1:6]])
    assert len(f)==6, inf
    mp=re.search(r'Partizip:\s*(.+?)\s*·\s*Ger[úu]ndio:\s*(.+)',plain(pg))
    imp=None; note=None
    mi=re.search(r'\{\\footnotesize Imperativ:(.*?)\}\\par',rest,re.S)
    if mi: imp=plain('Imperativ:'+mi.group(1))
    mn=re.search(r'\{\\footnotesize\\textcolor\{gray\}\{(.*)\}\}\\par',rest)
    if mn: note=plain(mn.group(1))
    verben.append({'k':key,'inf':plain(inf),'de':plain(de),'typ':plain(typ),'g':len(gruppen)-1,
                   'p':mp.group(1) if mp else '','ger':mp.group(2) if mp else '','f':f,'imp':imp,'n':note})

DATA={'einleitung':intro_book,'lektionen':liste,'karten':karten,
      'verben':{'gruppen':gruppen,'zeiten':ZEITEN,'liste':verben,'info':intro_verb}}
js='// Automatisch aus den LaTeX-Quellen erzeugt (convert.py). Nicht von Hand bearbeiten.\nwindow.DATA='+json.dumps(DATA,ensure_ascii=False,separators=(',',':'))+';\n'
open(OUT,'w',encoding='utf-8').write(js)
print('Lektionen',len(lekt),'Karten',len(karten),'Eintraege',len(liste),'Karten',len(karten),'Verben',len(verben),'Gruppen',gruppen)
print('Bytes',len(js.encode()))
print('UNKNOWN',sorted(UNKNOWN))
for l in liste:
    print(l['nr'],l['titel'],[ (g,len(b)) for g,b in l['g']], l.get('k'))
