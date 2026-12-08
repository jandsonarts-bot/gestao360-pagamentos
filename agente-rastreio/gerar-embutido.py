# Atualiza o agente embutido em public/rastreio.js a partir de agente-rastreio/windows/agente.ps1 (sem acentos).
import re, unicodedata, pathlib
raiz = pathlib.Path(__file__).resolve().parent.parent
ps = (raiz / 'agente-rastreio/windows/agente.ps1').read_text(encoding='utf-8').replace('\r\n', '\n')
ps = ''.join(c for c in unicodedata.normalize('NFD', ps) if unicodedata.category(c) != 'Mn')
assert '`' not in ps and '${' not in ps and "\n'@" not in ps, 'o agente tem caracteres que quebram o template'
js = raiz / 'public/rastreio.js'
s = js.read_text(encoding='utf-8')
novo = re.sub(r'(//AGENTE-INICIO\n).*?(//AGENTE-FIM)', lambda m: m.group(1) + 'const AGENTE_PS1 = String.raw`' + ps + '`;\n' + m.group(2), s, flags=re.S)
js.write_text(novo, encoding='utf-8'); print('rastreio.js atualizado')
