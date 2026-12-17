import base64,json,os,hashlib,sys
d=os.path.dirname(os.path.abspath(__file__));A=os.path.join(d,'..','assets');A=os.path.abspath(A)
b=lambda p:base64.b64encode(open(os.path.join(A,p),'rb').read()).decode()
assets=json.dumps({'header':open(os.path.join(A,'header1.xml'),encoding='utf8').read(),'logo':b('logo.png'),'endereco':b('endereco.jpg')})
# t147: timbres por local. Cada subpasta de assets/locais/<timbre>/ com logo.*, endereco.* e header1.xml vira um timbre
# que o local aponta pelo campo "timbre" em LOCAIS (src/core.js). Sem pasta, o local usa o timbre atual.
_loc={}
_dl=os.path.join(A,'locais')
if os.path.isdir(_dl):
    for nome in sorted(os.listdir(_dl)):
        p=os.path.join(_dl,nome)
        if not os.path.isdir(p): continue
        fs=os.listdir(p)
        lg=[f for f in fs if f.startswith('logo.')]; en=[f for f in fs if f.startswith('endereco.')]
        if not (lg and en and 'header1.xml' in fs): print('timbre incompleto em assets/locais/'+nome,file=sys.stderr); continue
        mime=lambda f:{'png':'image/png','jpg':'image/jpeg','jpeg':'image/jpeg','svg':'image/svg+xml'}.get(f.rsplit('.',1)[-1].lower(),'application/octet-stream')
        _loc[nome]={'header':open(os.path.join(p,'header1.xml'),encoding='utf8').read(),'logo':b(os.path.join('locais',nome,lg[0])),'logoTipo':mime(lg[0]),'endereco':b(os.path.join('locais',nome,en[0])),'enderecoTipo':mime(en[0])}
_d=json.loads(assets); _d['locais']=_loc; assets=json.dumps(_d)
t=open(os.path.join(d,'src','tpl.html'),encoding='utf8').read()
t=t.replace('@@LOGO@@','data:image/png;base64,'+b('logo.png')).replace('@@END@@','data:image/jpeg;base64,'+b('endereco.jpg'))
t=t.replace('@@TRANSCRITOR@@',open(os.path.join(d,'src','transcritor-logica.js'),encoding='utf8').read()).replace('@@NUMERICA@@',open(os.path.join(d,'src','numerica.js'),encoding='utf8').read())
# t147: login simples no navegador. A senha vem só da variável de ambiente DOCUMENTOS_LOGIN_SENHA;
# no site entra apenas o hash PBKDF2-SHA256 (salt aleatório, >= 300 mil iterações). A senha nunca é gravada nem impressa.
ITER=600000
_senha=os.environ.get('DOCUMENTOS_LOGIN_SENHA','')
if _senha:
    _prov=False
else:
    _senha='senha-provisoria-de-teste-t147'  # PROVISÓRIA: só enquanto a variável não existir
    _prov=True
_salt=os.urandom(16)
_hash=hashlib.pbkdf2_hmac('sha256',_senha.encode('utf8'),_salt,ITER,32)
login=json.dumps({'usuario':'marcell','algo':'PBKDF2-SHA256','iteracoes':ITER,'salt':base64.b64encode(_salt).decode(),'hash':base64.b64encode(_hash).decode(),'provisoria':_prov})
del _senha
t=t.replace('@@LOGIN@@',login)
t=t.replace('@@NORMALIZAR@@',open(os.path.join(d,'src','normalizar.js'),encoding='utf8').read())
t=t.replace('@@EXAMESOCR@@',open(os.path.join(d,'src','exames-ocr.js'),encoding='utf8').read())
t=t.replace('@@CONVERSAO_CORE@@',open(os.path.join(d,'src','conversao-core.js'),encoding='utf8').read())
t=t.replace('@@CORE@@',open(os.path.join(d,'src','core.js'),encoding='utf8').read()).replace('@@ASSETS@@',assets)
# t165: aba Escore Prevent (módulo copiado de /workspace/prevent/modulo para src/prevent/)
_P=os.path.join(d,'src','prevent')
_r=lambda f:open(os.path.join(_P,f),encoding='utf8').read()
for _f in ('prevent-coef.js','escore-prevent-logica.js','escore-prevent-ui.js'):
    if '</script' in _r(_f).lower(): raise SystemExit('</script> dentro de '+_f)
t=t.replace('@@PREVENT_CSS@@',_r('escore-prevent.css')).replace('@@PREVENT_HTML@@',_r('escore-prevent.html'))
t=t.replace('@@PREVENT_COEF@@',_r('prevent-coef.js')).replace('@@PREVENT_LOGICA@@',_r('escore-prevent-logica.js')).replace('@@PREVENT_UI@@',_r('escore-prevent-ui.js'))
if '@@PREVENT_' in t: raise SystemExit('marcador do Escore Prevent sem substituir')
open(os.path.join(d,'index.html'),'w',encoding='utf8').write(t)
print(len(t))
print('login: hash PBKDF2-SHA256 com '+str(ITER)+' iterações; senha '+('PROVISÓRIA de teste (DOCUMENTOS_LOGIN_SENHA não definida)' if _prov else 'lida de DOCUMENTOS_LOGIN_SENHA'),file=sys.stderr)
