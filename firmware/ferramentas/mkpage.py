import gzip, sys
src, out = sys.argv[1], sys.argv[2]
data = gzip.compress(open(src,'rb').read(), compresslevel=9, mtime=0)
lines = []
for i in range(0, len(data), 24):
    lines.append('\t' + ','.join('0x%02x' % b for b in data[i:i+24]) + ',')
open(out,'w',encoding='utf-8',newline='\n').write("""// drORT: pagina do painel web (painel.html comprimido em gzip). Gerado, nao edite a mao.

#pragma once

const size_t PAGINA_GZ_LEN = %d;
const uint8_t PAGINA_GZ[] PROGMEM = {
%s
};
""" % (len(data), '\n'.join(lines)))
print(len(open(src,'rb').read()), '->', len(data), 'bytes gz')
