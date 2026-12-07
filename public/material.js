// Aba "Material escolar": recebimento anual do material dos pais (lista por série, kits com QR Code,
// relatório por WhatsApp, estoque). Dados em state.material, na mesma conta e sincronizados com o resto do app.
import { state, save, cloud } from './store.js';

let h; // utilidades do app.js
export function initMat(util) { h = util; }

const uid = p => p + Math.random().toString(36).slice(2, 8).toUpperCase();
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const GRUPOS = { individual: 'Material individual', arte: 'Material de arte', livros: 'Livros complementares' };
const SERIES=[["Educação Infantil",["G1","G2","G3","G4","G5"]],["Anos Iniciais",["1º Ano","2º Ano","3º Ano","4º Ano","5º Ano"]],["Anos Finais",["6º Ano","7º Ano","8º Ano","9º Ano"]],["Ensino Médio",["1º EM","2º EM","3º EM"]]];
const EMOJI=[[/\bpastas?\b/,"🗂️"],[/agenda/,"📅"],[/lapis de cor|lapis cor/,"🖍️"],[/canetinha|hidrocor/,"🖊️"],[/estojo/,"✏️"],[/lapis|grafite/,"✏️"],[/borracha/,"🧽"],[/apontador/,"✏️"],[/resma|sulfite/,"📄"],[/cartolina/,"🗒️"],[/crepom/,"🎀"],[/canson|bloco/,"📒"],[/linho|color card/,"🗒️"],[/kraft|parana|madeira/,"📦"],[/tnt/,"🧵"],[/massa de modelar/,"🧸"],[/guache|tempera|tinta/,"🎨"],[/pincel/,"🖌️"],[/\bcolas?\b/,"🧴"],[/novelo|\bla\b/,"🧶"],[/e\.?v\.?a/,"🔷"],[/\bfita\b/,"🎞️"],[/fitilho/,"🎗️"],[/palito/,"🥢"],[/caderno de desenho/,"🎨"],[/caderno|brochur|caligrafia/,"📓"],[/\bpastas?\b/,"🗂️"],[/material dourado/,"🧮"],[/\btela\b/,"🖼️"],[/tesoura/,"✂️"],[/regua/,"📏"],[/garrafa|copo/,"🥤"],[/revista|quadrinho/,"📖"],[/agenda/,"📅"],[/calculadora/,"🔢"],[/camisa/,"👕"],[/brinquedo/,"🧩"],[/dicionario|gramatica|livro/,"📚"],[/mochila/,"🎒"],[/marcador/,"🖍️"]];
const SEED2=[
["individual",1,"UN","Estojo grande (10 lápis grafite, 04 borrachas, 02 apontadores, 02 colas bastão e um marcador de texto) - identificado com o nome"],
["individual",1,"UN","Caderno de desenho capa dura grande (48 folhas)"],["individual",1,"UN","Material Dourado"],["individual",3,"UN","Pastas classificadoras padronizadas (adquirir na escola)"],
["individual",1,"UN","Caderno grande de Caligrafia capa dura (48 folhas) - sugestão: SPIRAL"],["individual",3,"UN","Cadernos grandes Brochurão capa dura 48 folhas - azul, vermelho e verde (um de cada)"],
["individual",1,"UN","Caderno grande Brochurão capa dura 96 folhas - amarelo"],["individual",1,"UN","Caderno meia pauta grande 48 folhas"],["individual",2,"CX","Caixas de lápis de cor (12 cores)"],
["individual",2,"UN","Estojos de canetinhas hidrocor (12 cores)"],["individual",1,"UN","Brinquedo Pedagógico de acordo com a faixa etária do estudante"],["individual",1,"UN","Camisa branca lisa do tamanho do estudante"],
["individual",1,"UN","Tela para pintura tamanho 20x30cm"],["individual",1,"UN","Tesoura sem ponta com identificação do estudante"],["individual",1,"UN","Régua milimetrada (20 cm)"],
["individual",1,"UN","Garrafa ou copo plástico com o nome do estudante gravado"],["individual",2,"UN","Pincéis achatados n° 04 e n° 16"],["individual",2,"UN","Revista em quadrinhos - Sugestão: Turma da Mônica"],
["individual",1,"UN","Agenda Escolar padronizada (adquirir no Colégio)"],["individual",1,"UN","Calculadora Simples"],
["arte",2,"FOLHAS","Cartolina dupla face verde e branca (uma de cada)"],["arte",2,"FOLHAS","Papel crepom azul e vermelho (uma de cada)"],["arte",1,"BLOCO","Bloco de papel canson A3 colorido"],["arte",1,"BLOCO","Papel canson A4 Branco 140 g/m2"],
["arte",2,"PACOTES","Papel linho branco A4 - 180 g/m²"],["arte",2,"METROS","TNT vermelho e verde (um de cada)"],["arte",1,"RESMA","Papel sulfite A4"],["arte",2,"POTES","Massa de modelar (cores variadas)"],
["arte",2,"POTES","Tinta guache 250ml azul e vermelho (um de cada)"],["arte",2,"PACOTES","Papel color cards 8 cores - A4 120g/m²"],["arte",2,"TUBOS","Cola de silicone - 90g"],["arte",2,"TUBOS","Cola branca - 90g (sugestão: ACRILEX ou FABER CASTELL)"],
["arte",2,"UNIDADE","Novelo de lã vermelho e branco (um de cada)"],["arte",1,"FOLHA","E.V.A com glitter azul"],["arte",1,"FOLHA","E.V.A sem glitter azul"],["arte",2,"CAIXAS","Tinta tempera guache 6 cores"],
["arte",1,"UNIDADE","Fita dupla face"],["arte",2,"PEÇA","Fitilhos - amarelo e verde"],["arte",1,"FOLHA","Papel PARANÁ"],["arte",1,"FOLHA","Papel Madeira"],["arte",1,"PACOTE","Palito de picolé (50 unid.)"],["arte",1,"FOLHA","Papel KRAFT"],
["livros",1,"UN","Dicionário ilustrado para criança - Sugestão: HOUAISS"],["livros",1,"UN","Descobrindo a Gramática - 2º ano Editora FTD Educação"]];
const LIXO=/(\d{2}\s?\d{4,5}-?\d{4})|LISTA DE MATERIAL|Ensino (Fundamental|M[ée]dio)|Educa[çc][ãa]o Infantil|^\s*(\d+\s?[ºo°]\s?ANO|G\d)\s*$|^\s*Quantidade|Descri[çc][ãa]o do material|@\w+|^\s*Unidade\s*$/i;
const UNRE="FOLHAS?|BLOCOS?|PACOTES?|METROS?|RESMAS?|POTES?|TUBOS?|UNIDADES?|PE[ÇC]AS?|CAIXAS?|KG|LITROS?|UN";
function parseLista(txt){const out=[];let g="individual",stop=false,prevTxt=null,prevApp=false;
 const linhas=String(txt).split(/\r?\n/);
 for(let raw of linhas){const l=raw.replace(/\s+$/,"");if(!l.trim())continue;const t=norm(l),curto=t.length<42&&!/^\s*\d/.test(l);
  if(curto&&/^\s*(material de arte|arte)\s*$/.test(t)){g="arte";stop=false;prevTxt=null;continue}
  if(curto&&/paradidatic/.test(t)){stop=true;prevTxt=null;continue}
  if(curto&&/^\s*livros? (complementares?|didaticos?)\s*$/.test(t)){g="livros";stop=false;prevTxt=null;continue}
  if(curto&&/^\s*material (de uso )?individual\s*$/.test(t)){g="individual";stop=false;prevTxt=null;continue}
  if(/^\s*(observac|opcional)/.test(t)){stop=true;prevTxt=null;continue}if(stop)continue;if(LIXO.test(l)){prevTxt=null;continue}
  let m=l.match(/^\s*(\d{1,3})\s*[;\t|]\s*([^;\t|]*)\s*[;\t|]\s*(.+)$/);let q,u,n;
  if(m){q=+m[1];u=m[2].trim().toUpperCase()||"UN";n=m[3].trim()}
  else{m=l.match(new RegExp("^\\s*(\\d{1,3})\\s+(?:("+UNRE+")\\s+)?(\\S.*)$","i"));if(m){q=+m[1];u=(m[2]||"UN").toUpperCase();n=m[3].trim()}}
  if(m&&n){n=n.replace(/\s{2,}/g," ");
   if(prevTxt&&/^[a-zà-ú(]/.test(n)){if(prevApp&&out.length){const p=out[out.length-1];p.n=p.n.slice(0,Math.max(0,p.n.length-prevTxt.length-1)).trim()}n=prevTxt+" "+n}
   out.push({id:uid("I"),g,q,u,n,e:emojiDe(n)});prevTxt=null;continue}
  if(/^\s{6,}\S/.test(raw)&&!/^[A-ZÇÃÕÉÊÍÓÚ ]{6,}$/.test(l.trim())){const x=l.trim().replace(/\s{2,}/g," ");prevTxt=x;prevApp=false;if(out.length&&out[out.length-1].n.length<220){out[out.length-1].n+=" "+x;prevApp=true}}}
 return out}
const ALLS = SERIES.flatMap(x => x[1]);
const emojiDe = n => { const t = norm(n); for (const [r, e] of EMOJI) if (r.test(t)) return e; return '📦'; };
const mkItens = a => a.map(([g, q, u, n]) => ({ id: uid('I'), g, q, u, n, e: emojiDe(n) }));

const L27 = {"G2": [["individual", 1, "UN", "Agenda escolar (Sug.: pode ser adquirida na loja de Fardamentos do Colégio)"], ["individual", 2, "UN", "Blocos de 20 folhas A3 140 g/m² branco"], ["individual", 2, "UN", "Caixas de giz de cera triangular 12 unid. (super jumbo) (Sug.: FABER CASTELL)"], ["individual", 1, "UN", "Caixa de canetinhas hidrográficas triangular (jumbo) (Sug.: FABER CASTELL)"], ["individual", 1, "UN", "Caixa de tinta bastão"], ["individual", 1, "UN", "Caixa de giz de cera retrátil"], ["individual", 1, "UN", "Caixa de tinta confetti (Sug.: ACRILEX)"], ["individual", 1, "UN", "Caderno de desenho capa dura - grande (48 folhas)"], ["individual", 1, "UN", "Brinquedo educativo (kit de bloquinhos grande, alfabeto móvel grande...)"], ["individual", 2, "UN", "Pastas classificadoras padronizadas (Sug.: podem ser adquiridas na loja de Fardamentos do Colégio)"], ["individual", 4, "UN", "Livros de literatura infantil - sendo um deles sensorial (ver lista em anexo)"], ["individual", 1, "UN", "Tesoura para massinha"], ["individual", 2, "UN", "Telas para pintura tamanho 20x30cm"], ["individual", 1, "UN", "Lancheira contendo: 1 toalhinha, 1 garrafa para água e 1 vasilha (tudo devidamente identificado com o nome da criança)"], ["individual", 1, "UN", "Avental para criança padronizado (Sug.: pode ser adquirido na loja de Fardamentos do Colégio)"], ["individual", 1, "UN", "Pandeiro (infantil)"], ["individual", 1, "UN", "Caixa de tinta guache pincel"], ["individual", 1, "UN", "Pincel nº 14"], ["individual", 1, "UN", "Batedor de espuma"], ["individual", 1, "UN", "Rolinho para pintura de espuma (5cm)"], ["individual", 1, "UN", "Borrifador de plástico"], ["individual", 1, "UN", "Caderno Brochura tamanho grande A4 capa dura (96 folhas) azul"], ["arte", 3, "FOLHA", "Papel laminado - verde, vermelho e azul (uma de cada)"], ["arte", 5, "FOLHA", "Papel crepom parafinado - azul claro, verde, amarelo, branco e vermelho (uma de cada cor)"], ["arte", 2, "FOLHA", "Cartolina dupla face - vermelho e azul (uma de cada cor)"], ["arte", 2, "METRO", "TNT - azul escuro e vermelho (um de cada cor)"], ["arte", 3, "UN", "E.V.A sem glitter - azul, vermelho e amarelo (uma de cada)"], ["arte", 1, "PACOTE", "Papel linho branco 180g (50 folhas)"], ["arte", 2, "TUBO", "Cola branca - 90g (Sug.: ACRILEX ou TENAZ)"], ["arte", 2, "TUBO", "Cola de silicone - 90g"], ["arte", 2, "POTE", "Massa de modelar (cores variadas)"], ["arte", 2, "POTE", "Tinta guache 250ml - roxo e preto (um de cada cor)"], ["arte", 3, "PACOTE", "Color cards 8 cores - A4 120 g/m²"], ["arte", 1, "CAIXA", "Cola colorida (4 cores) (Sug.: ACRILEX ou FABER CASTELL)"], ["arte", 2, "FOLHA", "Cartolina cor branca"], ["arte", 1, "PACOTE", "Palito de picolé - 50 unidades"], ["arte", 1, "UN", "Papel Duplex brilhoso verde"], ["arte", 1, "METRO", "Acrilon"], ["arte", 1, "POTE", "Argila 250g"], ["arte", 1, "METRO", "Papel KRAFT (sem corte)"], ["arte", 2, "FOLHA", "Papel madeira"], ["arte", 1, "UN", "Novelo de lã - vermelho"], ["arte", 1, "RESMA", "Papel sulfite A4"], ["arte", 2, "FOLHA", "Papel nacarado"]], "G3": [["individual", 1, "UN", "Agenda escolar (Sug.: pode ser adquirida na loja de Fardamentos do Colégio)"], ["individual", 1, "UN", "Bloco de folhas A3 180g"], ["individual", 4, "UN", "Lápis grafite triangular (jumbo) (Sug.: FABER CASTELL)"], ["individual", 1, "UN", "Caixa de canetinhas hidrográficas triangular (jumbo) (Sug.: FABER CASTELL)"], ["individual", 1, "UN", "Borracha (Sug.: FABER CASTELL)"], ["individual", 1, "UN", "Apontador duplo"], ["individual", 1, "UN", "Estojo com dois compartimentos (devidamente identificado com o nome do estudante)"], ["individual", 1, "UN", "Caderno de desenho capa dura - grande (48 folhas)"], ["individual", 1, "UN", "Brinquedo educativo (kit de bloquinhos grande, alfabeto móvel grande e kit de blocos magnéticos)"], ["individual", 2, "UN", "Pastas classificadoras padronizadas (Sug.: podem ser adquiridas na loja de Fardamentos do Colégio)"], ["individual", 4, "UN", "Livros de literatura infantil - sendo um deles sensorial (ver lista em anexo)"], ["individual", 2, "UN", "Telas para pintura tamanho 20x30cm"], ["individual", 1, "UN", "Lancheira contendo: 1 toalhinha, 1 garrafa para água e 1 vasilha (tudo devidamente identificado com o nome da criança)"], ["individual", 1, "UN", "Avental para criança padronizado (Sug.: pode ser adquirido na loja de Fardamentos do Colégio)"], ["individual", 1, "UN", "Pandeiro (infantil)"], ["individual", 2, "UN", "Caixa de giz de cera triangular jumbo (Sug.: FABER CASTELL)"], ["individual", 1, "UN", "Tesoura sem ponta (devidamente identificada com o nome do estudante)"], ["individual", 1, "UN", "Caixa de lápis de cor triangular (madeira)"], ["individual", 1, "UN", "Pincel Soft Touch Multicolor (pacote de 4) (Sug.: FABER CASTELL)"], ["individual", 1, "UN", "Rolo de espuma para pintura (5cm)"], ["individual", 1, "UN", "Tinta guache bastão"], ["individual", 1, "UN", "Pintura a dedo 15ml"], ["individual", 1, "UN", "Caderno Brochura tamanho grande A4 capa dura (96 folhas) azul"], ["arte", 3, "PACOTE", "Lantejoula média - cores variadas"], ["arte", 2, "FOLHA", "Papel laminado - azul e roda (uma de cada)"], ["arte", 2, "FOLHA", "Papel celofane - cores variadas"], ["arte", 4, "FOLHA", "Papel crepom parafinado - azul, verde, roxo e amarelo (uma de cada cor)"], ["arte", 2, "FOLHA", "Cartolina dupla face - azul e vermelho (uma de cada cor)"], ["arte", 4, "FOLHA", "Papel KRAFT (sem corte)"], ["arte", 3, "PACOTE", "Color cards 8 cores - A4 120 g/m²"], ["arte", 2, "METRO", "TNT -verde e azul (um de cada)"], ["arte", 2, "POTE", "Massa de modelar (cores variadas)"], ["arte", 1, "PACOTE", "Papel linho branco 180g"], ["arte", 2, "TUBO", "Cola de silicone - 90g"], ["arte", 2, "TUBO", "Cola branca - 90g (Sug.: ACRILEX ou FABER CASTELL)"], ["arte", 2, "POTE", "Tinta guache 250ml - vermelho e azul (um de cada cor)"], ["arte", 1, "PACOTE", "Palito de picolé - 50 unidades"], ["arte", 2, "UN", "E.V.A com glitter - roxo e branco (uma de cada)"], ["arte", 4, "UN", "E.V.A sem glitter - vermelho, verde, azul e amarelo (uma de cada)"], ["arte", 1, "CAIXA", "Cola colorida (4 cores) (Sug.: ACRILEX ou FABER CASTELL)"], ["arte", 1, "RESMA", "Papel sulfite A4"], ["arte", 8, "UN", "Durex colorido (cores variadas)"]], "G5": [["individual", 1, "UN", "Agenda escolar (Sug.: pode ser adquirida na loja de Fardamentos do Colégio)"], ["individual", 1, "UN", "Estojo escolar com dois compartimentos (devidamente identificado com o nome do estudante)"], ["individual", 2, "UN", "Caixas de lápis de cor triangular (Sug.: FABER CASTELL)"], ["individual", 2, "UN", "Borrachas"], ["individual", 1, "UN", "Apontador para lápis triangular (normal)"], ["individual", 1, "UN", "Tesoura sem ponta"], ["individual", 1, "UN", "Pasta classificadora padronizada (Sug.: pode ser adquirida na loja de Fardamentos do Colégio ou reaproveitada do ano anterior)"], ["individual", 1, "UN", "Caderno de desenho capa dura - grande (48 folhas)"], ["individual", 3, "UN", "Lápis grafite triangular (Sug.: FABER CASTELL)"], ["individual", 4, "UN", "Lápis grafite normal HB2 (Sug.: FABER CASTELL)"], ["individual", 1, "UN", "Caixa de giz de cera triangular"], ["individual", 1, "UN", "Caixa de canetinha hidrográfica triangular (Sug.: FABER CASTELL)"], ["individual", 4, "UN", "Livros de literatura infantil (ver lista em anexo)"], ["individual", 1, "UN", "Brinquedo educativo (kit de bloquinhos grande, alfabeto móvel grande...)"], ["individual", 1, "UN", "Lancheira contendo: 1 toalhinha, 1 garrafa para água e 1 vasilha (tudo devidamente identificado com o nome da criança)"], ["individual", 1, "UN", "Avental para crianças padronizado (Sug.: pode ser adquirida na loja de Fardamentos do Colégio)"], ["individual", 1, "UN", "Flauta infantil"], ["individual", 2, "UN", "Cola bastão (Sug.: PRITT)"], ["individual", 1, "UN", "Pote de argila 250g"], ["individual", 1, "UN", "Dado pequeno"], ["individual", 1, "UN", "Caderno capa dura pautado grande (48 folhas)"], ["individual", 1, "UN", "Aquarela (12 cores)"], ["individual", 1, "UN", "Caderno Brochura tamanho grande A4 capa dura (96 folhas) azul"], ["arte", 2, "PACOTE", "Lantejoula média - cores variadas"], ["arte", 2, "FOLHA", "Papel laminado - cores variadas"], ["arte", 2, "FOLHA", "Papel celofane - azul e vermelho (uma de cada)"], ["arte", 3, "FOLHA", "Papel crepom parafinado - cores variadas"], ["arte", 2, "FOLHA", "Cartolina dupla face - cores variadas"], ["arte", 2, "FOLHA", "Papel nacarado"], ["arte", 1, "RESMA", "Papel sulfite A4"], ["arte", 2, "METRO", "TNT - azul e verde (um metro de cada cor)"], ["arte", 1, "PACOTE", "Papel linho branco 180g"], ["arte", 2, "PACOTE", "Color cards 8 cores - A4 120 g/m²"], ["arte", 2, "TUBO", "Cola branca - 90g (Sug.: ACRILEX ou FABER CASTELL)"], ["arte", 1, "TUBO", "Cola de silicone - 90g"], ["arte", 2, "POTE", "Massa de modelar grandes (cores variadas)"], ["arte", 2, "POTE", "Tinta guache 250ml - verde e rosa (um de cada cor)"], ["arte", 1, "PACOTE", "Papel sulfite colorido azul"], ["arte", 1, "PACOTE", "Palito de picolé - 50 unidades"], ["arte", 1, "UN", "Pincel nº 20"], ["arte", 2, "UN", "Tela para pintura 20x30cm"], ["arte", 2, "UN", "E.V.A sem glitter - marrom e laranja"], ["arte", 2, "UN", "E.V.A com glitter - vermelho e azul"], ["arte", 2, "TUBO", "Cola glitter (cores variadas)"]], "3º Ano": [["individual", 1, "UN", "Estojo grande contendo: 02 lápis grafite, 02 borrachas, 01 apontador, 01 cola bastão (devidamente identificado com o nome do estudante) necessidade ao longo do ano."], ["individual", 1, "UN", "Caderno de desenho capa dura tamanho grande (48 folhas)"], ["individual", 2, "UN", "Pastas classificadoras padronizadas (Sug.: adquirir no Colégio)"], ["individual", 2, "UN", "Cadernos Brochura tamanho grande capa dura (96 folhas) (01 vermelho para aulas de Língua Portuguesa e 01 amarelo para aulas de Matemática)"], ["individual", 1, "UN", "Caderno Brochura tamanho grande capa dura (96 folhas) (Cor azul - para aulas de Ciências, História e Geografia)"], ["individual", 1, "UN", "Caixas de lápis de cor (12 cores) (Sug.: ACRILEX ou FABER CASTELL)"], ["individual", 1, "UN", "Estojo de canetinhas hidrográficas (12 cores) (Sug.: ACRILEX ou FABER CASTELL)"], ["individual", 1, "UN", "Tela para pintura tamanho 20x30cm"], ["individual", 1, "UN", "Tesoura sem ponta com identificação do estudante"], ["individual", 1, "UN", "Agenda escolar tamanho padrão (Sug.: adquirir no Colégio)"], ["individual", 1, "UN", "Garrafa ou copo plástico (devidamente identificado com o nome do estudante)"], ["individual", 1, "UN", "Pincel achatado nº 16"], ["individual", 1, "UN", "Camisa branca lisa do tamanho do estudante"], ["individual", 1, "UN", "Régua 30 cm (devidamente identificada com o nome do estudante)"], ["arte", 1, "BLOCO", "Papel CANSON A3 colorido"], ["arte", 1, "BLOCO", "Papel CANSON A4 branco 140 g/m²"], ["arte", 2, "FOLHA", "E.V.A com glitter verde e branco (uma de cada)"], ["arte", 2, "FOLHA", "E.V.A sem glitter verde e branco (uma de cada)"], ["arte", 1, "RESMA", "Papel sulfite A4"], ["arte", 1, "POTE", "Massa de modelar"], ["arte", 2, "UN", "Durex colorido (cores variadas)"], ["arte", 2, "POTE", "Tinta guache 250ml rosa e azul (um de cada)"], ["arte", 2, "METRO", "TNT laranja e amarelo (um metro de cada)"], ["arte", 2, "TUBO", "Cola branca - 90g"], ["arte", 1, "FOLHA", "Papel madeira"], ["arte", 2, "PACOTE", "Papel linho branco A4 - 180 m/g²"], ["arte", 2, "FOLHA", "Papel crepom verde e azul (uma de cada)"], ["arte", 2, "FOLHA", "Cartolina dupla face (cores variadas)"], ["arte", 1, "PACOTE", "Papel KRAFT tamanho A4 (20 folhas)"], ["livros", 1, "UN", "Dicionário Aurélio Ilustrado"], ["livros", 1, "UN", "Descobrindo a Gramática - 3º ano"], ["livros", 1, "UN", "Caligrafia - Aprender com alegria 1ª edição Vol. 3"]], "G1": [["individual", 1, "UN", "Agenda escolar (Sug.: pode ser adquirida na loja de Fardamentos do Colégio)"], ["individual", 2, "UN", "Blocos de 20 folhas A3 140 g/m² branco"], ["individual", 2, "UN", "Caixas de giz de cera triangular 12 unid. (super jumbo) (Sug.: FABER CASTELL)"], ["individual", 1, "UN", "Caixa de tinta bastão"], ["individual", 1, "UN", "Caderno de desenho capa dura - grande (96 folhas)"], ["individual", 1, "UN", "Brinquedo educativo de madeira (tamanho grande)"], ["individual", 2, "UN", "Pastas classificadoras padronizadas (Sug.: podem ser adquiridas na loja de Fardamentos do Colégio)"], ["individual", 3, "UN", "Livros de literatura infantil - sendo um deles sensorial (ver lista em anexo)"], ["individual", 2, "UN", "Telas para pintura tamanho 20x30cm"], ["individual", 1, "UN", "Lancheira contendo: 1 toalhinha, 1 garrafa para água e 1 vasilha (tudo devidamente identificado com o nome da criança)"], ["individual", 1, "UN", "Avental para criança padronizado (Sug.: pode ser adquirido na loja de Fardamentos do Colégio)"], ["individual", 1, "UN", "Chocalho (infantil)"], ["individual", 1, "UN", "Pincel nº 20"], ["individual", 1, "UN", "Rolinho para pintura de espuma (5cm)"], ["individual", 1, "UN", "Batedor de espuma"], ["individual", 1, "UN", "Caderno Brochura tamanho grande A4 capa dura (96 folhas) azul"], ["individual", 1, "UN", "Caixa de pintura de dedo (6 cores) (Sug.: ACRILEX ou FABER CASTELL)"], ["individual", 1, "UN", "Maleta A3 (transparente)"], ["arte", 2, "FOLHA", "Papel laminado - Dourado e vermelho (uma de cada cor)"], ["arte", 2, "FOLHA", "Papel celofane - amarelo e vermelho (uma de cada cor)"], ["arte", 2, "FOLHA", "Papel crepom parafinado - azul e verde (uma de cada cor)"], ["arte", 2, "FOLHA", "Cartolina dupla face - roxo e verde (uma de cada cor)"], ["arte", 1, "PACOTE", "Papel linho branco 180g (50 folhas)"], ["arte", 1, "UN", "Novelo de lã - marrom"], ["arte", 1, "PACOTE", "Pena artificial (colorida)"], ["arte", 2, "TUBO", "Cola branca - 90g (Sug.: ACRILEX ou TENAZ)"], ["arte", 2, "TUBO", "Cola de silicone - 90g"], ["arte", 2, "POTE", "Massa de modelar (cores variadas)"], ["arte", 2, "POTE", "Tinta guache 250ml - marrom e amarelo (um de cada cor)"], ["arte", 2, "PACOTE", "Color cards 8 cores - A4 120 g/m²"], ["arte", 1, "CAIXA", "Cola colorida (4 cores) (Sug.: ACRILEX ou FABER CASTELL)"], ["arte", 1, "RESMA", "PAPEL SULFITE A4"], ["arte", 2, "FOLHA", "Cartolina cor branca"], ["arte", 1, "PACOTE", "Palito de picolé - 50 unidades"], ["arte", 4, "UN", "E.V.A sem glitter - amarelo, verde, vermelho e azul (um de cada)"], ["arte", 3, "UN", "E.V.A com glitter - amarelo, verde e azul (um de cada)"], ["arte", 1, "METRO", "JUTA"], ["arte", 1, "METRO", "TNT verde"], ["arte", 1, "METRO", "Papel KRAFT (sem corte)"], ["arte", 1, "CAIXA", "Tinta bastão"], ["arte", 2, "FOLHA", "Papel nacarado"]], "2º Ano": [["individual", 1, "UN", "Estojo grande contendo: 02 lápis grafite, 02 borrachas, 01 apontador, 01 cola bastão (devidamente identificado com o nome do estudante) necessidade ao longo do ano."], ["individual", 1, "UN", "Caderno de desenho capa dura tamanho grande (48 folhas)"], ["individual", 2, "UN", "Pastas classificadoras padronizadas (Sug.: adquirir no Colégio)"], ["individual", 2, "UN", "Cadernos Brochura tamanho grande capa dura (48 folhas) (01 vermelho para aulas de Língua Portuguesa e 01 amarelo para aulas de Matemática)"], ["individual", 1, "UN", "Caderno Brochura tamanho grande capa dura (96 folhas) (Cor azul - para aulas de Ciências, História e Geografia)"], ["individual", 1, "UN", "Caixas de lápis de cor (12 cores) (Sug.: ACRILEX ou FABER CASTELL)"], ["individual", 1, "UN", "Estojo de canetinhas hidrográficas (12 cores) (Sug.: ACRILEX ou FABER CASTELL)"], ["individual", 1, "UN", "Tela para pintura tamanho 20x30cm"], ["individual", 1, "UN", "Tesoura sem ponta com identificação do estudante"], ["individual", 1, "UN", "Agenda escolar tamanho padrão (Sug.: adquirir no Colégio)"], ["individual", 1, "UN", "Garrafa ou copo plástico (devidamente identificado com o nome do estudante)"], ["individual", 1, "UN", "Pincel achatado nº 16"], ["individual", 1, "UN", "Brinquedo pedagógico de acordo com a faixa etária do estudante"], ["individual", 1, "UN", "Camisa branca lisa do tamanho do estudante"], ["individual", 1, "UN", "Régua 30 cm (devidamente identificada com o nome do estudante)"], ["individual", 1, "UN", "Material dourado"], ["individual", 1, "UN", "Caixa de giz de cera retrátil (Sug.: BIC ou FABER CASTELL)"], ["arte", 1, "BLOCO", "Papel CANSON A3 colorido"], ["arte", 1, "BLOCO", "Papel CANSON A4 branco 140 g/m²"], ["arte", 2, "FOLHA", "E.V.A com glitter marrom e amarelo (uma de cada)"], ["arte", 2, "FOLHA", "E.V.A sem glitter marrom e amarelo (uma de cada)"], ["arte", 1, "RESMA", "Papel sulfite A4"], ["arte", 1, "POTE", "Massa de modelar"], ["arte", 2, "UN", "Durex colorido (cores variadas)"], ["arte", 2, "POTE", "Tinta guache 250ml marrom e amarela (um de cada)"], ["arte", 2, "METRO", "TNT verde e branco (um metro de cada)"], ["arte", 2, "TUBO", "Cola branca - 90g"], ["arte", 1, "PACOTE", "Papel linho branco A4 - 180 m/g²"], ["arte", 2, "FOLHA", "Papel crepom verde e azul (uma de cada)"], ["arte", 1, "PACOTE", "Palito de picolé (50 unidades)"], ["arte", 2, "FOLHA", "Cartolina dupla face (cores variadas)"], ["arte", 1, "PACOTE", "Papel KRAFT tamanho A4 (20 folhas)"], ["livros", 1, "UN", "Dicionário Aurélio Ilustrado"], ["livros", 1, "UN", "Descobrindo a Gramática - 2º ano"], ["livros", 1, "UN", "Caligrafia - Aprender com alegria 1ª edição Vol. 2"]], "4º Ano": [["individual", 1, "UN", "Estojo grande contendo: 02 lápis grafite, 02 borrachas, 01 apontador, 01 cola bastão (devidamente identificado com o nome do estudante) necessidade ao longo do ano."], ["individual", 1, "UN", "Caderno de desenho capa dura tamanho grande (48 folhas)"], ["individual", 2, "UN", "Pastas classificadoras padronizadas (Sug.: adquirir no Colégio)"], ["individual", 2, "UN", "Cadernos Brochura tamanho grande capa dura (96 folhas) (01 vermelho para aulas de Língua Portuguesa e 01 amarelo para aulas de Matemática)"], ["individual", 1, "UN", "Caderno Brochura tamanho grande capa dura (96 folhas) (Cor azul - para aulas de Ciências, História e Geografia)"], ["individual", 1, "UN", "Caixas de lápis de cor (12 cores) (Sug.: ACRILEX ou FABER CASTELL)"], ["individual", 1, "UN", "Estojo de canetinhas hidrográficas (12 cores) (Sug.: ACRILEX ou FABER CASTELL)"], ["individual", 1, "UN", "Tela para pintura tamanho 20x30cm"], ["individual", 1, "UN", "Tesoura sem ponta com identificação do estudante"], ["individual", 1, "UN", "Agenda escolar tamanho padrão (Sug.: adquirir no Colégio)"], ["individual", 1, "UN", "Garrafa ou copo plástico (devidamente identificado com o nome do estudante)"], ["individual", 1, "UN", "Pincel achatado nº 14"], ["individual", 1, "UN", "Camisa branca lisa do tamanho do estudante"], ["individual", 1, "UN", "Régua 30 cm (devidamente identificada com o nome do estudante)"], ["arte", 1, "BLOCO", "Papel CANSON A3 colorido"], ["arte", 1, "BLOCO", "Papel CANSON A4 branco 140 g/m²"], ["arte", 2, "FOLHA", "E.V.A com glitter vermelho e amarelo (uma de cada)"], ["arte", 2, "FOLHA", "E.V.A sem glitter (cores variadas)"], ["arte", 1, "RESMA", "Papel sulfite A4"], ["arte", 1, "POTE", "Massa de modelar"], ["arte", 2, "UN", "Durex colorido (cores variadas)"], ["arte", 2, "POTE", "Tinta guache 250ml branca e vermelha (um de cada)"], ["arte", 2, "METRO", "TNT branco e vermelho (um metro de cada)"], ["arte", 2, "TUBO", "Cola branca - 90g"], ["arte", 1, "FOLHA", "Papel madeira"], ["arte", 2, "FOLHA", "Papel crepom vermelho e branco (uma de cada)"], ["arte", 1, "PACOTE", "Papel linho branco A4 - 180 m/g²"], ["arte", 2, "FOLHA", "Cartolina dupla face (cores variadas)"], ["arte", 1, "PACOTE", "Papel KRAFT tamanho A4 (20 folhas)"], ["livros", 1, "UN", "Dicionário Aurélio Ilustrado"], ["livros", 1, "UN", "Descobrindo a Gramática - 4º ano"], ["livros", 1, "UN", "Caligrafia - Aprender com alegria 1ª edição Vol. 4"]], "5º Ano": [["individual", 1, "UN", "Estojo grande contendo: 02 lápis grafite, 02 borrachas, 01 apontador, 01 cola bastão (devidamente identificado com o nome do estudante) necessidade ao longo do ano."], ["individual", 1, "UN", "Caderno de desenho capa dura tamanho grande (48 folhas)"], ["individual", 2, "UN", "Pastas classificadoras padronizadas (Sug.: adquirir no Colégio)"], ["individual", 2, "UN", "Cadernos Brochura tamanho grande capa dura (96 folhas) (01 vermelho para aulas de Língua Portuguesa e 01 amarelo para aulas de Matemática)"], ["individual", 1, "UN", "Caderno Brochura tamanho grande capa dura (96 folhas) (Cor verde - para aulas de Ciências, História e Geografia)"], ["individual", 1, "UN", "Caixa de lápis de cor (12 cores) (Sug.: ACRILEX ou FABER CASTELL)"], ["individual", 1, "UN", "Estojo de canetinhas hidrográficas (12 cores) (Sug.: ACRILEX ou FABER CASTELL)"], ["individual", 1, "UN", "Tela para pintura tamanho 20x30cm"], ["individual", 1, "UN", "Tesoura sem ponta com identificação do estudante"], ["individual", 1, "UN", "Agenda escolar tamanho padrão (Sug.: adquirir no Colégio)"], ["individual", 1, "UN", "Garrafa ou copo plástico (devidamente identificado com o nome do estudante)"], ["individual", 1, "UN", "Pincel achatado nº 16"], ["individual", 1, "UN", "Camisa branca lisa do tamanho do estudante"], ["individual", 1, "UN", "Régua 30 cm (devidamente identificada com o nome do estudante)"], ["arte", 1, "BLOCO", "Papel color card A3 colorido"], ["arte", 1, "BLOCO", "Papel CANSON A4 branco 140 g/m²"], ["arte", 2, "FOLHA", "E.V.A com glitter dourado e prata (uma de cada)"], ["arte", 2, "FOLHA", "E.V.A sem glitter (cores variadas)"], ["arte", 1, "RESMA", "Papel sulfite A4"], ["arte", 1, "POTE", "Massa de modelar"], ["arte", 2, "UN", "Durex colorido (cores variadas)"], ["arte", 2, "METRO", "TNT branco e preto (um metro de cada)"], ["arte", 1, "TUBO", "Cola branca - 90g"], ["arte", 1, "FOLHA", "Papel madeira"], ["arte", 2, "FOLHA", "Papel crepom (cores variadas)"], ["arte", 1, "PACOTE", "Papel linho branco A4 - 180 m/g²"], ["arte", 2, "FOLHA", "Cartolina dupla face (cores variadas)"], ["arte", 1, "PACOTE", "Papel KRAFT tamanho A4 (20 folhas)"], ["livros", 1, "UN", "Dicionário Aurélio Ilustrado"], ["livros", 1, "UN", "Descobrindo a Gramática - 5º ano"], ["livros", 1, "UN", "Caligrafia - Aprender com alegria 1ª edição Vol. 5"]], "1º Ano": [["individual", 1, "UN", "Estojo grande contendo: 02 lápis grafite, 02 borrachas, 01 apontador, 01 cola bastão (devidamente identificado com o nome do estudante) necessidade ao longo do ano."], ["individual", 1, "UN", "Caderno de desenho capa dura tamanho grande (48 folhas)"], ["individual", 2, "UN", "Pastas classificadoras padronizadas (Sug.: adquirir no Colégio)"], ["individual", 1, "UN", "Caderno Brochura tamanho grande capa dura (96 folhas) (Cor vermelho - para aulas de Língua Portuguesa e Matemática)"], ["individual", 1, "UN", "Caderno Brochura tamanho grande capa dura (48 folhas) (Cor azul - para aulas de Ciências, História e Geografia)"], ["individual", 1, "UN", "Caixas de lápis de cor (12 cores) (Sug.: ACRILEX ou FABER CASTELL)"], ["individual", 1, "UN", "Estojo de canetinhas hidrográficas (12 cores) (Sug.: ACRILEX ou FABER CASTELL)"], ["individual", 1, "UN", "Tela para pintura tamanho 20x30cm"], ["individual", 1, "UN", "Tesoura sem ponta com identificação do estudante"], ["individual", 1, "UN", "Agenda escolar tamanho padrão (Sug.: adquirir no Colégio)"], ["individual", 1, "UN", "Flauta doce germânica (Sug.: YAMAHA)"], ["individual", 1, "UN", "Garrafa ou copo plástico (devidamente identificado com o nome do estudante)"], ["individual", 1, "UN", "Pincel achatado nº 14"], ["individual", 1, "UN", "Brinquedo pedagógico de acordo com a faixa etária do estudante"], ["individual", 1, "UN", "Camisa branca lisa do tamanho do estudante"], ["individual", 1, "UN", "Material dourado (uso individual)"], ["individual", 1, "UN", "Régua 30 cm (devidamente identificada com o nome do estudante)"], ["individual", 1, "UN", "Caixa de giz de cera retrátil (Sug.: BIC ou FABER CASTELL)"], ["arte", 1, "BLOCO", "Papel CANSON A4 branco 140 g/m²"], ["arte", 1, "BLOCO", "Papel color card A4 colorido"], ["arte", 2, "FOLHA", "E.V.A com glitter vermelho e preto (uma de cada)"], ["arte", 2, "FOLHA", "E.V.A sem glitter vermelho e preto (uma de cada)"], ["arte", 1, "RESMA", "Papel sulfite A4"], ["arte", 2, "POTE", "Massa de modelar (cores variadas)"], ["arte", 2, "UN", "Durex colorido (cores variadas)"], ["arte", 2, "POTE", "Tinta guache 250ml verde e rosa (um de cada)"], ["arte", 2, "METRO", "TNT branco e azul (um metro de cada)"], ["arte", 2, "TUBO", "Cola branca - 90g"], ["arte", 1, "PACOTE", "Papel linho branco A4 - 180 m/g²"], ["arte", 2, "FOLHA", "Papel crepom verde e roxo (uma de cada)"], ["arte", 1, "FOLHA", "Cartolina dupla face (cor de livre escolha)"], ["arte", 1, "PACOTE", "Papel KRAFT tamanho A4 (20 folhas)"], ["arte", 1, "PACOTE", "Palito de picolé (50 unidades)"], ["livros", 1, "UN", "Dicionário Aurélio Ilustrado"], ["livros", 1, "UN", "Descobrindo a Gramática - 1º ano"], ["livros", 1, "UN", "Caligrafia - Aprender com alegria 1ª edição Vol. 1"]], "G4": [["individual", 1, "UN", "Agenda escolar (Sug.: pode ser adquirida na loja de Fardamentos do Colégio)"], ["individual", 1, "UN", "Estojo escolar com dois compartimentos (devidamente identificado com o nome do estudante)"], ["individual", 2, "UN", "Lápis grafite triangular (jumbo) HB2 (Sug.: FABER CASTELL)"], ["individual", 2, "UN", "Lápis grafite (normal) HB2 (Sug.: FABER CASTELL)"], ["individual", 1, "UN", "Caixa de canetinhas hidrográficas triangular (jumbo) (Sug.: FABER CASTELL)"], ["individual", 2, "UN", "Caixa de lápis de cor (de madeira)"], ["individual", 1, "UN", "Caderno de desenho capa dura - grande (48 folhas)"], ["individual", 1, "UN", "Brinquedo educativo (kit de bloquinhos grandes)"], ["individual", 2, "UN", "Pastas classificadoras padronizadas (Sug.: pode ser adquirida na loja de Fardamentos do Colégio)"], ["individual", 4, "UN", "Livros de literatura infantil (ver lista em anexo)"], ["individual", 2, "UN", "Telas para pintura tamanho 20x30cm"], ["individual", 1, "UN", "Lancheira contendo: 1 toalhinha, 1 garrafa para água e 1 vasilha (tudo devidamente identificado com o nome da criança)"], ["individual", 2, "UN", "Borrachas"], ["individual", 1, "UN", "Avental para crianças padronizado (Sug.: pode ser adquirida na loja de Fardamentos do Colégio)"], ["individual", 1, "UN", "Tambor infantil"], ["individual", 1, "UN", "Apontador para lápis (normal)"], ["individual", 1, "UN", "Tesoura sem ponta (com nome gravado)"], ["individual", 1, "UN", "Tinta guache bisnaga (com 05 cores)"], ["individual", 1, "UN", "Pincel achatado nº 14"], ["individual", 2, "UN", "Bola de isopor - tamanho P e M (uma de cada)"], ["individual", 1, "UN", "Caderno Brochura tamanho grande A4 capa dura (96 folhas) azul"], ["arte", 1, "PACOTE", "Lantejoula média - vermelha e prata"], ["arte", 2, "FOLHA", "Papel laminado - vermelho e amarelo (uma de cada)"], ["arte", 2, "FOLHA", "Papel celofane - azul e vermelho (uma de cada)"], ["arte", 2, "FOLHA", "Fitilho de cetim - vermelho e azul (dois de cada)"], ["arte", 3, "FOLHA", "Papel crepom parafinado - verde, branco e amarelo (uma de cada cor)"], ["arte", 2, "FOLHA", "Cartolina dupla face - vermelho e amarelo ouro (uma de cada cor)"], ["arte", 1, "FOLHA", "Duplex brilhosa verde"], ["arte", 2, "PACOTE", "Brilho em pó - vermelho e prata"], ["arte", 2, "TUBO", "Cola branca - 90g (Sug.: ACRILEX ou FABER CASTELL)"], ["arte", 2, "TUBO", "Cola de silicone - 90g"], ["arte", 2, "POTE", "Massa de modelar (cores variadas)"], ["arte", 2, "POTE", "Tinta guache 250ml - laranja e branco (um de cada cor)"], ["arte", 2, "PACOTE", "Color cards 8 cores - A4 120 g/m²"], ["arte", 1, "CAIXA", "Cola colorida (4 cores) (Sug.: ACRILEX ou FABER CASTELL)"], ["arte", 1, "PACOTE", "Papel sulfite colorido azul"], ["arte", 2, "FOLHA", "Papel madeira"], ["arte", 1, "PACOTE", "Palito de picolé - 50 unidades"], ["arte", 1, "RESMA", "Papel sulfite A4"], ["arte", 2, "METRO", "TNT - branco e vermelho"], ["arte", 2, "UN", "Cartolina amarela e verde"], ["arte", 2, "UN", "E.V.A sem glitter - vermelho e verde (uma de cada)"], ["arte", 1, "UN", "Novelo de lã - azul"], ["arte", 1, "METRO", "Papel KRAFT (sem corte)"], ["arte", 1, "PACOTE", "Papel linho branco 180g (50 folhas)"], ["arte", 1, "POTE", "Argila 250g"]]};
function novo() {
  const series = {}; ALLS.forEach(s => series[s] = { itens: [] });
  Object.keys(L27).forEach(k => series[k].itens = mkItens(L27[k]));
  return { cfg: { l27: 1, taxa: 270, ini: `${new Date().getFullYear() + 1}-01-14`, fim: `${new Date().getFullYear() + 1}-01-16` }, series, alunos: [] };
}
const M = () => { const m = state.material ??= novo(); m.cfg ??= {}; m.alunos ??= []; m.series ??= {}; ALLS.forEach(s => m.series[s] ??= { itens: [] });
  if (!m.cfg.l27) { m.cfg.l27 = 1; Object.keys(L27).forEach(k => { const it = m.series[k].itens; if (!it.length || /^Estojo grande \(10 l/.test(it[0].n || '')) m.series[k].itens = mkItens(L27[k]); }); if (m.cfg.taxa === 250) m.cfg.taxa = 270; }
  return m; };
const U = () => (h.ui.mat ??= { sub: 'receber', rec: null, q: '', fs: '', ft: '', fst: '', kit: null, ls: '2º Ano', imp: null });
const money = v => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',');
const aluno = id => M().alunos.find(a => a.id === id);
const lista = s => M().series[s]?.itens || [];
const reqItens = a => lista(a.serie).filter(i => !(a.modo === 'taxa' && i.g === 'arte'));
function faltas(a) {
  const o = [];
  if (a.modo === 'taxa' && !a.taxaPaga) o.push({ taxa: true, txt: 'Taxa de material de arte ' + money(M().cfg.taxa) });
  reqItens(a).forEach(i => { const f = i.q - ((a.rec || {})[i.id] || 0); if (f > 0) o.push({ i, f, txt: f + 'x ' + i.n }); });
  return o;
}
function entregues(a) {
  const o = [];
  reqItens(a).forEach(i => { const r = Math.min(i.q, (a.rec || {})[i.id] || 0); if (r > 0) o.push({ i, r, txt: r + 'x ' + i.n }); });
  if (a.modo === 'taxa' && a.taxaPaga) o.push({ taxa: true, txt: 'Taxa de material de arte ' + money(M().cfg.taxa) + ' (paga)' });
  return o;
}
const totais = a => { const R = reqItens(a); return { need: R.reduce((s, i) => s + i.q, 0), got: R.reduce((s, i) => s + Math.min(i.q, (a.rec || {})[i.id] || 0), 0) }; };
function status(a) {
  if (!lista(a.serie).length) return 'sem';
  if (!faltas(a).length) return 'ok';
  return h.hoje() > (M().cfg.fim || '9999') ? 'atraso' : 'pend';
}
const ST = { ok: ['Completo', 'pago'], pend: ['Pendente', 'hoje'], atraso: ['Em atraso', 'atrasado'], sem: ['Sem lista', ''] };
const KIT = { pendente: 'Sem kit', embalado: 'Embalado', aberto: 'Aberto', entregue: 'Entregue ao aluno' };
const kitBadge = { pendente: '', embalado: 'enviado', aberto: 'hoje', entregue: 'pago' };
const logA = (a, acao) => { (a.log ??= []).push({ t: new Date().toISOString(), acao, quem: cloud.user?.displayName || cloud.user?.email || '' }); };
const turmas = () => [...new Set(M().alunos.map(a => a.turma).filter(Boolean))].sort();
const filtrados = () => { const u = U(); return M().alunos.filter(a => (!u.fs || a.serie === u.fs) && (!u.ft || a.turma === u.ft) && (!u.fst || status(a) === u.fst) && (!u.q || norm(a.nome).includes(norm(u.q)))).sort((a, b) => a.nome.localeCompare(b.nome)); };
const plural = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;

// ---------- bibliotecas (carregadas só quando precisa) ----------
const carregar = src => new Promise((ok, err) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => err(new Error('Não carregou ' + src)); document.head.appendChild(s); });
async function qrSvg(text) {
  if (!window.qrcode) await carregar('vqr.js');
  const q = window.qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let p = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) p += `M${c + 4},${r + 4}h1v1h-1z`;
  return `<svg viewBox="0 0 ${n + 8} ${n + 8}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${p}" fill="#000"/></svg>`;
}
const codeDe = a => 'GMV:' + a.id;

// ---------- mensagens e relatório ----------
function relTexto(a) {
  const f = faltas(a), e = entregues(a), t = totais(a), c = M().cfg;
  const cab = `*Colégio Vita - Recebimento de material*\nAluno(a): ${a.nome}\nSérie: ${a.serie}${a.turma ? ' · Turma ' + a.turma : ''}\n${a.resp ? 'Responsável: ' + a.resp + '\n' : ''}Data: ${h.fmtData(h.hoje())}\n`;
  return cab + (e.length ? `\n✅ *ENTREGUE (${t.got}/${t.need} itens):*\n` + e.map(x => '• ' + x.txt).join('\n') + '\n' : '')
    + (f.length ? `\n⚠️ *FALTA ENTREGAR:*\n` + f.map(x => '• ' + x.txt).join('\n') + (c.fim ? `\n\nPrazo: ${h.fmtData(c.fim)}.` : '') : `\n🎉 *Kit completo! Nada pendente.*`)
    + '\n\nColégio Vita · Gestão 360';
}
function relHtml(a) {
  const f = faltas(a), e = entregues(a), t = totais(a);
  return `<div class="mat-rel"><h3>Colégio Vita · Recebimento de material</h3><p class="muted">Comprovante em ${h.fmtData(h.hoje())}</p>
    <p><b>${h.esc(a.nome)}</b> · ${h.esc(a.serie)}${a.turma ? ' · Turma ' + h.esc(a.turma) : ''}${a.resp ? '<br>Responsável: ' + h.esc(a.resp) : ''}<br>${t.got}/${t.need} itens recebidos</p>
    <h4 class="mat-ok">✅ Entregue</h4>${e.length ? '<ul>' + e.map(x => `<li>${h.esc(x.txt)}</li>`).join('') + '</ul>' : '<p>Nada entregue ainda.</p>'}
    <h4 class="mat-bad">⚠ Falta entregar</h4>${f.length ? '<ul>' + f.map(x => `<li>${h.esc(x.txt)}</li>`).join('') + '</ul>' + (M().cfg.fim ? `<p>Prazo: ${h.fmtData(M().cfg.fim)}</p>` : '') : '<p><b>Kit completo ✓</b></p>'}</div>`;
}
async function etiquetaHtml(a) {
  const f = faltas(a);
  return `<div class="mat-label"><div class="q">${await qrSvg(codeDe(a))}</div><div class="t"><b>${h.esc(a.nome)}</b><br>${h.esc(a.serie)}${a.turma ? ' · ' + h.esc(a.turma) : ''}<br>${a.modo === 'taxa' ? 'Taxa de arte ' + (a.taxaPaga ? 'paga' : 'PENDENTE') : 'Material entregue'}
    ${f.length ? `<div class="fa">⚠ FALTA ENTREGAR:<br>${f.slice(0, 8).map(x => '• ' + h.esc(x.txt.length > 46 ? x.txt.slice(0, 44) + '…' : x.txt)).join('<br>')}${f.length > 8 ? `<br>e mais ${f.length - 8}…` : ''}</div>` : '<div style="margin-top:4px;font-weight:800">✓ KIT COMPLETO</div>'}</div></div>`;
}
const CSS_IMP = `body{font:14px system-ui,Arial,sans-serif;margin:18px;color:#000}h3,h4{margin:.6em 0 .3em}.mat-ok{color:#1a7f37}.mat-bad{color:#c62828}ul{margin:.2em 0 .6em 1.2em}
.labels{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.mat-label{display:flex;gap:10px;border:2px solid #000;border-radius:8px;padding:8px;break-inside:avoid;font-size:12px}.mat-label .q{width:96px;flex:none}.mat-label svg{width:100%}.mat-label .fa{margin-top:4px;color:#b00020;font-weight:700}`;
function imprimir(titulo, html) {
  const w = window.open('', '_blank');
  if (!w) return h.toast('Permita pop-ups para imprimir ou salvar em PDF.');
  w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${h.esc(titulo)}</title><style>${CSS_IMP}</style></head><body>${html}</body></html>`);
  w.document.close(); w.focus(); setTimeout(() => w.print(), 500);
}

// ---------- telas ----------
const SUBS = [['receber', 'Receber'], ['painel', 'Painel'], ['alunos', 'Alunos'], ['kits', 'Kits e QR'], ['estoque', 'Estoque'], ['listas', 'Listas'], ['config', 'Ajustes']];
export function vMaterial() {
  const u = U();
  const pills = SUBS.map(([k, t]) => `<button class="pill ${u.sub === k ? 'on' : ''}" data-act="matSub" data-s="${k}">${t}</button>`).join('');
  const V = { receber: vReceber, painel: vPainelM, alunos: vAlunos, kits: vKits, estoque: vEstoque, listas: vListas, config: vConfig }[u.sub];
  return `<div class="tools imp-subs"><div class="pills">${pills}</div></div>${V()}`;
}
const filtros = () => {
  const u = U();
  return `<div class="tools"><select data-input="matF" data-k="fs"><option value="">Todas as séries</option>${ALLS.map(s => `<option ${u.fs === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
    <select data-input="matF" data-k="ft"><option value="">Todas as turmas</option>${turmas().map(t => `<option ${u.ft === t ? 'selected' : ''}>${h.esc(t)}</option>`).join('')}</select>
    <select data-input="matF" data-k="fst"><option value="">Todos os status</option>${Object.entries(ST).map(([k, x]) => `<option value="${k}" ${u.fst === k ? 'selected' : ''}>${x[0]}</option>`).join('')}</select>
    <input id="matBusca" class="search" type="search" placeholder="Filtrar por aluno" value="${h.esc(u.q)}" data-input="matBusca">${u.fs || u.ft || u.fst || u.q ? '<button class="btn sm" data-act="matLimpa">Limpar</button>' : ''}</div>`;
};
const linhaAluno = (a, acao, txtBtn) => {
  const s = status(a), f = faltas(a), t = totais(a);
  return `<div class="person doc"><div class="av">${h.ic('equipe')}</div>
    <div class="info"><strong>${h.esc(a.nome)}</strong><span>${h.esc(a.serie)}${a.turma ? ' · Turma ' + h.esc(a.turma) : ''} · ${t.got}/${t.need} itens · ${a.modo === 'taxa' ? 'Taxa' : 'Material'}</span>
    ${f.length && s !== 'sem' ? `<span class="mat-bad">Falta: ${h.esc(f.slice(0, 2).map(x => x.txt).join('; '))}${f.length > 2 ? ` e mais ${f.length - 2}` : ''}</span>` : ''}</div>
    <span class="badge ${ST[s][1]}">${ST[s][0]}</span>
    <div class="pa"><button class="btn sm primary" data-act="${acao}" data-id="${a.id}">${txtBtn}</button><button class="btn sm" data-act="matEditar" data-id="${a.id}">Editar</button></div></div>`;
};
const semAlunos = () => `<div class="card">${h.vazio('Nenhum aluno cadastrado', 'Use + Aluno ou Importar alunos (um por linha: Nome; Série; Turma; Responsável; WhatsApp).')}
  <div class="tools" style="justify-content:center"><button class="btn primary" data-act="matNovoAluno">${h.ic('mais')}Aluno</button><button class="btn" data-act="matImpAlunos">Importar alunos</button></div></div>`;

function vReceber() {
  const u = U(), a = u.rec && aluno(u.rec);
  if (!a) {
    const L = filtrados();
    return `${filtros()}<div class="tools"><span class="grow muted">Escolha o aluno para registrar o que o responsável entregou.</span><button class="btn primary" data-act="matNovoAluno">${h.ic('mais')}Aluno</button></div>
      ${L.length ? `<div class="people">${L.slice(0, 120).map(x => linhaAluno(x, 'matReceber', 'Receber')).join('')}</div>` : M().alunos.length ? `<div class="card">${h.vazio('Nenhum aluno nesse filtro')}</div>` : semAlunos()}`;
  }
  const L = lista(a.serie), t = totais(a), f = faltas(a);
  const tiles = g => {
    const I = L.filter(i => i.g === g); if (!I.length) return '';
    const dis = a.modo === 'taxa' && g === 'arte';
    return `<h3 class="mat-h">${GRUPOS[g]}${dis ? ' · coberto pela taxa' : ''}</h3><div class="mat-tiles">${I.map(i => {
      const r = (a.rec || {})[i.id] || 0, c = dis ? 'dis' : r >= i.q ? 'full' : r > 0 ? 'part' : '';
      return `<div class="mat-tile ${c}" ${dis ? '' : `data-act="matTap" data-i="${i.id}"`}><div class="em">${i.e}</div><div class="tn">${h.esc(i.n.length > 60 ? i.n.slice(0, 58) + '…' : i.n)}</div><div class="qt">${dis ? 'Taxa' : `${r} / ${i.q} ${h.esc(String(i.u).toLowerCase())}`}</div>${dis ? '' : `<button class="mn" data-act="matMenos" data-i="${i.id}" aria-label="Tirar um">−</button>`}</div>`;
    }).join('')}</div>`;
  };
  const s = status(a);
  return `<div class="tools"><button class="btn" data-act="matTroca">← Outro aluno</button><span class="grow"></span></div>
    <div class="card"><div class="tools"><div style="flex:1"><h2 style="margin:0">${h.esc(a.nome)}</h2><span class="muted">${h.esc(a.serie)}${a.turma ? ' · Turma ' + h.esc(a.turma) : ''}${M().cfg.fim ? ' · prazo até ' + h.fmtData(M().cfg.fim) : ''}</span></div><span class="badge ${ST[s][1]}">${ST[s][0]}</span></div>
      <div class="tools"><button class="btn sm ${a.modo === 'taxa' ? '' : 'primary'}" data-act="matModo" data-m="material">📦 Entrega o material</button><button class="btn sm ${a.modo === 'taxa' ? 'primary' : ''}" data-act="matModo" data-m="taxa">💵 Taxa ${money(M().cfg.taxa)}</button>
      ${a.modo === 'taxa' ? `<button class="btn sm ${a.taxaPaga ? 'primary' : 'danger'}" data-act="matTaxa">${a.taxaPaga ? 'Taxa recebida ✓' : 'Marcar taxa como recebida'}</button>` : ''}</div></div>
    ${L.length ? tiles('individual') + tiles('arte') + tiles('livros') : `<div class="card">${h.vazio('Esta série ainda não tem lista', 'Importe em Listas.')}</div>`}
    <div class="card mat-bar"><div style="flex:1;min-width:150px"><b>${t.got}/${t.need} itens</b><div class="mat-prog"><i style="width:${t.need ? Math.round(t.got * 100 / t.need) : 0}%"></i></div></div>
      <button class="btn" data-act="matTudo">Tudo recebido</button><button class="btn primary" data-act="matEmbalar">🏷️ Embalar e gerar QR${f.length ? ' (incompleto)' : ''}</button><button class="btn" data-act="matRel" data-id="${a.id}">📄 Relatório</button></div>`;
}

function vPainelM() {
  const A = filtrados(), c = M().cfg;
  const n = A.length, ok = A.filter(a => status(a) === 'ok').length, at = A.filter(a => status(a) === 'atraso').length, pd = A.filter(a => status(a) === 'pend').length, tx = A.filter(a => a.modo === 'taxa' && a.taxaPaga).length;
  const falt = {}; A.forEach(a => faltas(a).forEach(f => { if (f.i) { const k = norm(f.i.n); (falt[k] ??= { n: f.i.n, e: f.i.e, q: 0 }).q += f.f; } }));
  const top = Object.values(falt).sort((a, b) => b.q - a.q).slice(0, 8);
  const grupos = [...new Set(A.map(a => a.serie + '|' + (a.turma || '')))].sort().map(k => {
    const [se, tu] = k.split('|'), X = A.filter(a => a.serie === se && (a.turma || '') === tu), T = X.reduce((q, a) => q + totais(a).need, 0), G = X.reduce((q, a) => q + totais(a).got, 0);
    return { se, tu, n: X.length, p: T ? Math.round(G * 100 / T) : 0, r: X.filter(a => status(a) === 'atraso').length };
  });
  return `${filtros()}<p class="muted">Prazo de entrega: <b>${c.ini ? h.fmtData(c.ini) : '—'} a ${c.fim ? h.fmtData(c.fim) : '—'}</b>${c.fim && h.hoje() > c.fim ? ' · <b class="mat-bad">prazo encerrado</b>' : ''}</p>
    <div class="kpis"><div class="kpi"><span>Alunos</span><b>${n}</b></div><div class="kpi ok"><span>Completos</span><b>${ok}</b></div><div class="kpi"><span>Pendentes (no prazo)</span><b>${pd}</b></div><div class="kpi ${at ? 'bad' : ''}"><span>Em atraso</span><b>${at}</b></div></div>
    <div class="kpis" style="grid-template-columns:1fr 1fr"><div class="kpi"><span>Taxas pagas</span><b>${tx}</b><small>${money(tx * (c.taxa || 0))}</small></div></div>
    <div class="card"><h3>Por série e turma</h3>${grupos.map(x => `<div class="mat-g" data-act="matFiltraT" data-s="${h.esc(x.se)}" data-t="${h.esc(x.tu)}"><div class="tools" style="margin:0"><b>${h.esc(x.se)}${x.tu ? ' · Turma ' + h.esc(x.tu) : ''}</b><span class="muted">${plural(x.n, 'aluno', 'alunos')}</span><span class="grow"></span>${x.r ? `<span class="badge atrasado">${x.r} em atraso</span>` : ''}<b>${x.p}%</b></div><div class="mat-prog"><i style="width:${x.p}%"></i></div></div>`).join('') || h.vazio('Sem alunos nesse filtro')}</div>
    <div class="card"><h3>Itens mais em falta</h3>${top.map(t => `<div class="row" style="cursor:default"><span style="font-size:22px">${t.e}</span><span>${h.esc(t.n)}</span><span class="grow"></span><b>${t.q}</b></div>`).join('') || h.vazio('Nada em falta')}</div>`;
}

function vAlunos() {
  const L = filtrados();
  return `${filtros()}<div class="tools"><span class="grow muted">${plural(L.length, 'aluno', 'alunos')}</span><button class="btn" data-act="matImpAlunos">Importar</button><button class="btn" data-act="matImpressaoSala">🖨️ Lista da sala</button><button class="btn" data-act="matImpressaoQR">🖨️ Etiquetas QR</button><button class="btn primary" data-act="matNovoAluno">${h.ic('mais')}Aluno</button></div>
    ${L.length ? `<div class="people">${L.slice(0, 150).map(a => linhaAluno(a, 'matReceber', 'Receber')).join('')}</div>` : M().alunos.length ? `<div class="card">${h.vazio('Nenhum aluno nesse filtro')}</div>` : semAlunos()}`;
}

function kitCard(a) {
  if (!a) return `<div class="card"><h3>Resultado da leitura</h3><p class="muted">Nenhum kit lido ainda.</p></div>`;
  const f = faltas(a), s = a.kit || 'pendente', e = entregues(a), t = totais(a);
  return `<div class="card"><h3>${h.esc(a.nome)}</h3><p class="muted">${h.esc(a.serie)}${a.turma ? ' · Turma ' + h.esc(a.turma) : ''}${a.resp ? ' · ' + h.esc(a.resp) : ''}</p>
    <span class="badge ${kitBadge[s]}">${KIT[s]}</span> <span class="badge ${a.modo === 'taxa' ? (a.taxaPaga ? 'pago' : 'atrasado') : ''}">${a.modo === 'taxa' ? (a.taxaPaga ? 'Taxa paga' : 'Taxa não paga') : 'Material entregue'}</span>
    ${e.length ? `<div class="mat-box ok">✅ ENTREGUE (${t.got}/${t.need}):<br>${e.map(x => '• ' + h.esc(x.txt)).join('<br>')}</div>` : ''}
    ${f.length ? `<div class="mat-box bad">⚠ KIT INCOMPLETO — falta o responsável entregar:<br>${f.map(x => '• ' + h.esc(x.txt)).join('<br>')}</div>` : '<div class="mat-box ok">Kit completo ✓</div>'}
    <div class="tools" style="margin-top:10px"><button class="btn primary" data-act="matAbrirKit" data-id="${a.id}" ${s === 'aberto' || s === 'entregue' ? 'disabled' : ''}>📂 Registrar abertura</button><button class="btn" data-act="matSaidaKit" data-id="${a.id}" ${s === 'entregue' ? 'disabled' : ''}>✅ Dar saída / entregar ao aluno</button><button class="btn" data-act="matRel" data-id="${a.id}">📄 Relatório + WhatsApp</button></div>
    ${(a.log || []).slice(-4).reverse().map(l => `<div class="muted">${new Date(l.t).toLocaleString('pt-BR')} · ${h.esc(l.acao)}${l.quem ? ' · ' + h.esc(l.quem) : ''}</div>`).join('')}</div>`;
}
function vKits() {
  const u = U(), L = M().alunos.filter(a => a.kit && a.kit !== 'pendente').sort((a, b) => a.nome.localeCompare(b.nome));
  return `<div class="card"><h3>Ler QR do kit</h3><div class="tools"><button class="btn primary" data-act="matCam">📷 Abrir câmera</button><input id="matManual" placeholder="ou digite o código (GMV:...)" style="flex:1;min-width:160px" autocomplete="off"><button class="btn" data-act="matManualOk">Ler</button></div>
    <p class="muted">Na entrada: registre quem abriu o kit. Na saída: dê baixa e entregue ao aluno.</p></div>${kitCard(u.kit && aluno(u.kit))}
    <div class="card"><h3>Kits embalados (${L.length})</h3>${L.length ? L.slice(0, 150).map(x => `<div class="row" data-act="matVerKit" data-id="${x.id}"><div style="flex:1"><b>${h.esc(x.nome)}</b><div class="muted">${h.esc(x.serie)}${x.turma ? ' · ' + h.esc(x.turma) : ''}</div></div><span class="badge ${kitBadge[x.kit]}">${KIT[x.kit]}</span>${faltas(x).length ? '<span class="badge atrasado">incompleto</span>' : ''}</div>`).join('') : h.vazio('Nenhum kit embalado ainda', 'Em Receber, use "Embalar e gerar QR".')}</div>`;
}

function vEstoque() {
  const u = U(), A = M().alunos.filter(a => !u.fs || a.serie === u.fs), itens = {};
  A.forEach(a => reqItens(a).forEach(i => { const k = a.serie + '|' + i.id; const o = itens[k] ??= { i, s: a.serie, need: 0, got: 0 }; o.need += i.q; o.got += Math.min(i.q, (a.rec || {})[i.id] || 0); }));
  const L = Object.values(itens).sort((a, b) => (b.need - b.got) - (a.need - a.got) || a.i.n.localeCompare(b.i.n));
  const tot = L.reduce((s, x) => s + x.got, 0), need = L.reduce((s, x) => s + x.need, 0);
  return `<div class="tools"><select data-input="matF" data-k="fs"><option value="">Todas as séries</option>${ALLS.map(s => `<option ${u.fs === s ? 'selected' : ''}>${s}</option>`).join('')}</select><span class="grow muted">Em estoque: <b>${tot}</b> de <b>${need}</b> unidades esperadas</span></div>
    <div class="card">${L.length ? L.map(x => `<div class="row" style="cursor:default"><span style="font-size:22px">${x.i.e}</span><div style="flex:1;min-width:0"><b>${h.esc(x.i.n.length > 70 ? x.i.n.slice(0, 68) + '…' : x.i.n)}</b><div class="muted">${h.esc(x.s)} · ${h.esc(GRUPOS[x.i.g])}</div></div><div style="text-align:right"><b>${x.got}</b> / ${x.need}<div class="muted">${x.need - x.got > 0 ? 'falta ' + (x.need - x.got) : 'completo'}</div></div></div>`).join('') : h.vazio('Sem dados de estoque', 'Cadastre alunos e registre os recebimentos.')}</div>`;
}

function vListas() {
  const u = U(), I = lista(u.ls);
  return `<div class="tools"><select data-input="matLs">${ALLS.map(s => `<option ${u.ls === s ? 'selected' : ''}>${s} (${lista(s).length})</option>`).join('')}</select><span class="grow"></span><button class="btn" data-act="matNovoItem">${h.ic('mais')}Item</button><button class="btn primary" data-act="matImpLista">Importar lista (colar texto)</button></div>
    ${['individual', 'arte', 'livros'].map(g => { const X = I.filter(i => i.g === g); return X.length ? `<div class="card"><h3>${GRUPOS[g]}</h3>${X.map(i => `<div class="row" style="cursor:default"><span style="font-size:22px">${i.e}</span><span style="flex:1;min-width:0">${h.esc(i.n)}</span><b>${i.q} ${h.esc(String(i.u).toLowerCase())}</b><button class="btn sm danger" data-act="matDelItem" data-i="${i.id}">Excluir</button></div>`).join('')}</div>` : ''; }).join('') || `<div class="card">${h.vazio('Esta série não tem lista', 'Use "Importar lista" para colar o texto do PDF ou "Item" para cadastrar um por um.')}</div>`}`;
}

function vConfig() {
  const c = M().cfg;
  return `<div class="card"><h3>Ajustes do recebimento</h3><form data-form="matCfg"><div class="g2">${h.campo('Taxa de material de arte (R$)', `<input name="taxa" type="number" step="0.01" min="0" value="${+c.taxa || 0}">`)}
    ${h.campo('Início da entrega', `<input name="ini" type="date" value="${h.esc(c.ini || '')}">`)}${h.campo('Fim do prazo', `<input name="fim" type="date" value="${h.esc(c.fim || '')}">`)}</div>
    <div class="tools" style="margin-top:12px"><button class="btn primary" type="submit">Salvar</button></div></form></div>`;
}

// ---------- diálogos ----------
function dAluno(a) {
  const v = a || { nome: '', serie: U().fs || '2º Ano', turma: U().ft || '', resp: '', tel: '' };
  h.abrir(`${h.cab(a ? 'Editar aluno' : 'Novo aluno')}<form data-form="matAluno" data-id="${a ? a.id : ''}"><div class="body"><div class="g2">
    ${h.campo('Nome do aluno', `<input name="nome" required value="${h.esc(v.nome)}" autocomplete="off">`, 'full')}
    ${h.campo('Série', `<select name="serie">${ALLS.map(s => `<option ${s === v.serie ? 'selected' : ''}>${s}</option>`).join('')}</select>`)}${h.campo('Turma', `<input name="turma" value="${h.esc(v.turma)}" placeholder="A, B..." autocomplete="off">`)}
    ${h.campo('Responsável', `<input name="resp" value="${h.esc(v.resp)}" autocomplete="off">`)}${h.campo('WhatsApp do responsável', `<input name="tel" inputmode="tel" value="${h.esc(v.tel)}" placeholder="79 99999-9999" autocomplete="off">`)}</div></div>
    <footer>${a ? `<button type="button" class="btn danger" data-act="matExcluirAluno" data-id="${a.id}">Excluir</button>` : ''}<span class="grow"></span><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><button class="btn primary" type="submit">Salvar</button></footer></form>`);
}
function dImpAlunos() {
  h.abrir(`${h.cab('Importar alunos', 'Cole uma linha por aluno: Nome; Série; Turma; Responsável; WhatsApp')}<form data-form="matImpAlunos"><div class="body">
    <textarea name="txt" rows="9" required placeholder="Ana Beatriz Santos; 2º Ano; A; Maria Santos; 79 99999-0000"></textarea><label style="display:block;margin:0 0 10px"><b>Ou importe o arquivo alunos_2027.json</b><br><input type="file" accept=".json,application/json" data-input="matArqAl"></label><p class="nota">Série e turma são opcionais a partir da 3ª coluna. Séries aceitas: ${ALLS.join(', ')}.</p></div>
    <footer><span class="grow"></span><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><button class="btn primary" type="submit">Importar</button></footer></form>`);
}
function dItem() {
  h.abrir(`${h.cab('Novo item da lista', U().ls)}<form data-form="matItem"><div class="body"><div class="g2">
    ${h.campo('Grupo', `<select name="g">${Object.entries(GRUPOS).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select>`)}
    ${h.campo('Quantidade', '<input name="q" type="number" min="1" value="1" required>')}${h.campo('Unidade', '<input name="u" value="UN" autocomplete="off">')}
    ${h.campo('Descrição do material', '<input name="n" required autocomplete="off">', 'full')}</div></div>
    <footer><span class="grow"></span><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><button class="btn primary" type="submit">Adicionar</button></footer></form>`);
}
function dImpLista(prev) {
  h.abrir(`${h.cab('Importar lista de material', `Série ${U().ls}: cole o texto copiado do PDF, Word ou Excel`)}<div class="body">
    <textarea id="matImpT" rows="9" placeholder="1 UN Estojo grande...&#10;2 CX Caixas de lápis de cor..."></textarea>
    <div id="matImpPrev">${prev ? `<div class="mat-box ok">Encontrei ${prev.length} itens. Confira e importe.</div>` : ''}</div></div>
    <footer><span class="grow"></span><button type="button" class="btn" data-act="matLerLista">Pré-visualizar</button><button type="button" class="btn primary" data-act="matAplicaLista" ${prev?.length ? '' : 'disabled'}>Importar (substitui a lista)</button></footer>`);
}
async function dEtiqueta(a) {
  const et = await etiquetaHtml(a);
  h.abrir(`${h.cab('Kit embalado: ' + h.esc(a.nome), 'Imprima e cole a etiqueta no kit. Quem abrir o kit lê o QR e registra a abertura.')}<div class="body"><div class="labels" style="grid-template-columns:1fr;max-width:420px;margin:auto">${et}</div>
    ${faltas(a).length ? '<div class="mat-box bad">Kit incompleto: a etiqueta avisa o que o responsável ainda precisa entregar.</div>' : ''}</div>
    <footer><button type="button" class="btn primary" data-act="matImpUma" data-id="${a.id}">🖨️ Imprimir etiqueta</button><button type="button" class="btn" data-act="matRel" data-id="${a.id}">📄 Relatório / WhatsApp</button><span class="grow"></span><button type="button" class="btn ghost" data-act="matProximo">Próximo aluno</button></footer>`);
}
function dRel(a) {
  h.abrir(`${h.cab('Relatório do responsável')}<div class="body">${relHtml(a)}${a.tel ? '' : '<p class="nota">Sem WhatsApp cadastrado: o WhatsApp abrirá para você escolher o contato.</p>'}</div>
    <footer><a class="btn primary" target="_blank" rel="noopener" href="${h.zapUrl(a.tel, relTexto(a))}">${h.ic('zap')}Enviar por WhatsApp</a><button type="button" class="btn" data-act="matRelImp" data-id="${a.id}">🖨️ Imprimir</button><span class="grow"></span><button type="button" class="btn ghost" data-act="fechar">Fechar</button></footer>`);
}
let camStream = null;
const paraCam = () => { camStream?.getTracks().forEach(t => t.stop()); camStream = null; };
function dCam() {
  h.abrir(`${h.cab('Ler QR do kit', 'Aponte a câmera para o QR colado no kit.')}<div class="body"><video id="matVid" playsinline muted style="width:100%;border-radius:12px;background:#000;min-height:200px"></video><p class="nota" id="matCamMsg">Abrindo a câmera…</p></div>
    <footer><span class="grow"></span><button type="button" class="btn ghost" data-act="matFechaCam">Fechar</button></footer>`);
  abreCam();
}
async function abreCam() {
  const msg = t => { const m = document.getElementById('matCamMsg'); if (m) m.textContent = t; };
  try {
    if (!window.jsQR) await carregar('vjsqr.js');
    paraCam(); camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    const vd = document.getElementById('matVid'); vd.srcObject = camStream; await vd.play(); msg('Procurando o QR Code…');
    const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
    const tick = () => {
      if (!camStream) return;
      if (vd.readyState >= 2 && vd.videoWidth) {
        cv.width = vd.videoWidth; cv.height = vd.videoHeight; cx.drawImage(vd, 0, 0);
        const im = cx.getImageData(0, 0, cv.width, cv.height), r = window.jsQR(im.data, im.width, im.height);
        if (r?.data && lerCodigo(r.data)) { paraCam(); h.fechar(); return; }
      }
      requestAnimationFrame(tick);
    };
    tick();
  } catch (e) { msg('Não foi possível abrir a câmera (' + (e.name || 'erro') + '). Use o campo de código ou toque em um kit da lista.'); }
}
function lerCodigo(txt) {
  const m = String(txt || '').trim().match(/GMV:([A-Za-z0-9]+)/i);
  const a = m && M().alunos.find(x => x.id.toLowerCase() === m[1].toLowerCase());
  if (!a) { h.toast('Código não reconhecido.'); return false; }
  const u = U(); u.kit = a.id; u.sub = 'kits'; h.render(); return true;
}

// ---------- ações ----------
export const matActs = {
  matSub: el => { U().sub = el.dataset.s; h.ui.anim = true; h.render(); window.scrollTo(0, 0); },
  matLimpa: () => { Object.assign(U(), { fs: '', ft: '', fst: '', q: '' }); h.render(); },
  matFiltraT: el => { Object.assign(U(), { fs: el.dataset.s, ft: el.dataset.t, sub: 'alunos' }); h.render(); },
  matNovoAluno: () => dAluno(null),
  matEditar: el => dAluno(aluno(el.dataset.id)),
  matImpAlunos: () => dImpAlunos(),
  matExcluirAluno: el => {
    const a = aluno(el.dataset.id); if (!a || !confirm(`Excluir o aluno ${a.nome}? Não dá para desfazer.`)) return;
    M().alunos = M().alunos.filter(x => x !== a); if (U().rec === a.id) U().rec = null; save(); h.fechar(); h.toast('Aluno excluído');
  },
  matReceber: el => { const u = U(); u.rec = el.dataset.id; u.sub = 'receber'; h.ui.anim = true; h.render(); window.scrollTo(0, 0); },
  matTroca: () => { U().rec = null; U().q = ''; h.render(); },
  matModo: el => { const a = aluno(U().rec); if (a) { a.modo = el.dataset.m; save(); } },
  matTaxa: () => { const a = aluno(U().rec); if (a) { a.taxaPaga = !a.taxaPaga; save(); } },
  matTap: el => { const a = aluno(U().rec), i = lista(a.serie).find(x => x.id === el.dataset.i); if (!i) return; a.rec ??= {}; a.rec[i.id] = Math.min(i.q, (a.rec[i.id] || 0) + 1); save(); },
  matMenos: el => { const a = aluno(U().rec); if (!a?.rec) return; a.rec[el.dataset.i] = Math.max(0, (a.rec[el.dataset.i] || 0) - 1); save(); },
  matTudo: () => { const a = aluno(U().rec); if (!a) return; a.rec ??= {}; reqItens(a).forEach(i => a.rec[i.id] = i.q); if (a.modo === 'taxa') a.taxaPaga = true; save(); h.toast('Tudo marcado como recebido'); },
  matEmbalar: async () => { const a = aluno(U().rec); if (!a) return; a.kit = 'embalado'; logA(a, 'Kit embalado' + (faltas(a).length ? ' (incompleto)' : '')); save(); await dEtiqueta(a); },
  matProximo: () => { U().rec = null; U().q = ''; h.fechar(); h.render(); window.scrollTo(0, 0); },
  matImpUma: async el => { const a = aluno(el.dataset.id); if (a) imprimir('Etiqueta ' + a.nome, `<div class="labels">${await etiquetaHtml(a)}</div>`); },
  matImpressaoQR: async () => { const L = filtrados(); if (!L.length) return h.toast('Nenhum aluno no filtro.'); const e = []; for (const a of L) e.push(await etiquetaHtml(a)); imprimir('Etiquetas QR', `<div class="labels">${e.join('')}</div>`); },
  matImpressaoSala: () => {
    const L = filtrados(), u = U();
    imprimir('Lista da sala', `<h3>Colégio Vita · Recebimento de material${u.fs ? ' · ' + h.esc(u.fs) : ''}${u.ft ? ' · Turma ' + h.esc(u.ft) : ''}</h3><table border="1" cellpadding="5" style="border-collapse:collapse;width:100%"><tr><th>Aluno</th><th>Situação</th><th>Falta entregar</th></tr>${L.map(a => `<tr><td>${h.esc(a.nome)}</td><td>${ST[status(a)][0]}${a.modo === 'taxa' ? ' (taxa)' : ''}</td><td>${h.esc(faltas(a).slice(0, 4).map(x => x.txt).join('; '))}${faltas(a).length > 4 ? '…' : ''}</td></tr>`).join('')}</table>`);
  },
  matRel: el => { const a = aluno(el.dataset.id); if (a) dRel(a); },
  matRelImp: el => { const a = aluno(el.dataset.id); if (a) imprimir('Relatório ' + a.nome, relHtml(a)); },
  matCam: () => dCam(),
  matFechaCam: () => { paraCam(); h.fechar(); },
  matManualOk: () => lerCodigo(document.getElementById('matManual')?.value),
  matVerKit: el => { U().kit = el.dataset.id; h.render(); window.scrollTo(0, 0); },
  matAbrirKit: el => { const a = aluno(el.dataset.id); if (!a) return; a.kit = 'aberto'; logA(a, 'Kit aberto' + (faltas(a).length ? ' (incompleto)' : '')); save(); },
  matSaidaKit: el => { const a = aluno(el.dataset.id); if (!a) return; a.kit = 'entregue'; logA(a, 'Saída: entregue ao aluno'); save(); h.toast('Saída registrada'); },
  matNovoItem: () => dItem(),
  matDelItem: el => { const I = M().series[U().ls]; if (!I || !confirm('Excluir este item da lista?')) return; I.itens = I.itens.filter(i => i.id !== el.dataset.i); save(); },
  matImpLista: () => { U().imp = null; dImpLista(null); },
  matLerLista: () => { const t = document.getElementById('matImpT')?.value || ''; const L = parseLista(t); U().imp = L; const raw = t; dImpLista(L); document.getElementById('matImpT').value = raw; },
  matAplicaLista: () => { const L = U().imp; if (!L?.length) return; M().series[U().ls].itens = L; U().imp = null; save(); h.fechar(); h.toast(`${L.length} itens importados em ${U().ls}`); },
};
export const matForms = {
  matAluno(v, f) {
    const dados = { nome: v.nome.trim(), serie: v.serie, turma: (v.turma || '').trim().toUpperCase(), resp: (v.resp || '').trim(), tel: (v.tel || '').trim() };
    const ex = f.dataset.id ? aluno(f.dataset.id) : null;
    if (ex) Object.assign(ex, dados); else M().alunos.push({ id: uid('A'), ...dados, modo: 'material', rec: {}, kit: 'pendente', log: [] });
    save(); h.fechar(); h.toast(ex ? 'Aluno atualizado' : 'Aluno cadastrado');
  },
  matImpAlunos(v) {
    let n = 0;
    String(v.txt).split(/\r?\n/).map(l => l.trim()).filter(Boolean).forEach(l => {
      const p = l.split(/[;\t]/).map(s => s.trim()); if (!p[0]) return;
      const serie = ALLS.find(s => norm(s) === norm(p[1] || '')) || U().fs || '2º Ano';
      M().alunos.push({ id: uid('A'), nome: p[0], serie, turma: (p[2] || '').toUpperCase(), resp: p[3] || '', tel: p[4] || '', modo: 'material', rec: {}, kit: 'pendente', log: [] }); n++;
    });
    save(); h.fechar(); h.toast(`${n} aluno(s) importado(s)`);
  },
  matItem(v) { const n = v.n.trim(); if (!n) return; M().series[U().ls].itens.push({ id: uid('I'), g: v.g, q: Math.max(1, +v.q || 1), u: (v.u || 'UN').toUpperCase(), n, e: emojiDe(n) }); save(); h.fechar(); h.toast('Item adicionado'); },
  matCfg(v) { Object.assign(M().cfg, { taxa: +v.taxa || 0, ini: v.ini || '', fim: v.fim || '' }); save(); h.toast('Ajustes salvos'); },
};
export const matInputs = {
  matBusca: t => { U().q = t.value; const p = t.selectionStart; h.render(); const n = document.getElementById('matBusca'); if (n) { n.focus(); try { n.setSelectionRange(p, p); } catch {} } },
  matF: t => { U()[t.dataset.k] = t.value; h.render(); },
  matArqAl: async t => {
    const f = t.files?.[0]; if (!f) return;
    try {
      const L = JSON.parse(await f.text()); const MS = { '1ª Série': '1º EM', '2º Série': '2º EM', '3º Série': '3º EM' };
      const tem = new Set(M().alunos.map(a => a.mat).filter(Boolean)); let n = 0, sem = 0;
      L.forEach(x => { const serie = MS[x.serie_2027] || String(x.serie_2027 || '').replace(/^Grupo (\d)$/, 'G$1'); if (!serie || !ALLS.includes(serie)) { sem++; return; } if (tem.has(x.matricula)) return; tem.add(x.matricula);
        M().alunos.push({ id: uid('A'), nome: x.nome, mat: x.matricula, serie, turma: x.turma_2026 || '', resp: '', tel: '', modo: 'material', rec: {}, kit: 'pendente', log: [] }); n++; });
      save(); h.fechar(); h.toast(`${n} aluno(s) importado(s)` + (sem ? ` · ${sem} sem série em 2027 (ignorados)` : ''));
    } catch { h.toast('Arquivo inválido'); }
  },
  matLs: t => { U().ls = t.value.replace(/ \(\d+\)$/, ''); h.render(); },
};
document.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.id === 'matManual') lerCodigo(ev.target.value); });
document.getElementById('dlg')?.addEventListener('close', paraCam);
