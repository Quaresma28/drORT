// =============================================================
//  GIMBAL DE TESTE PARA DRONE (PID tuning rig) - 3 eixos + giro da base
//  Feito para: drone com 127 mm de diagonal (motor a motor),
//  helice de 55 mm, ~95 g. Impressora de 200 x 200 mm.
//
//  Como usar: mude "parte" para a peca que quer exportar e
//  aperte F6 + "Export as STL". "montagem" mostra tudo junto.
//  Unidades em mm. Centro do drone = origem (0,0,0).
// =============================================================

parte = "montagem";
// opcoes: "montagem", "explodida", "suporte_drone",
// "anel_interno_X", "anel_interno_Y", "anel_externo_X", "anel_externo_Y",
// "braco", "cubo", "base", "tampa", "sapata"

// ---------- MEDIDAS DO DRONE (mude aqui se trocar de drone) ----------
diagonal_motores = 127;   // distancia motor a motor na diagonal
helice           = 55;    // diametro da helice
helice_acima_cg  = 22;    // quanto a helice pode ficar acima do centro de massa (pior caso)

// caixa da bateria ATUAL (so usada no desenho do drone de teste)
caixa_x = 45;             // lado da caixa no sentido da viga
caixa_y = 30;             // outro lado

// moldura ajustavel do suporte (vao interno)
// cabe caixa de ate 64 mm no sentido da viga, e de 30 a 48 mm no outro sentido
moldura_x = 64;
moldura_y = 56;

// ---------- FOLGAS ----------
folga_giro = 5;           // espaco livre entre a ponta da helice e o anel interno
folga_eixo = 0.8;         // espaco entre pecas nos eixos (cabe 1 arruela M3)

// ---------- PARAFUSOS M3 ----------
furo_passa = 3.4;         // furo onde o parafuso gira solto
furo_rosca = 2.8;         // furo onde o parafuso rosqueia no plastico

$fn = 96;

// ---------- CONTAS (nao precisa mexer) ----------
raio_varredura = sqrt(pow(diagonal_motores/2 + helice/2, 2) + pow(helice_acima_cg, 2));
largura_anel  = 8;        // largura radial dos aneis
espessura_anel = 8;       // espessura (altura) dos aneis

ri_in  = ceil(raio_varredura + folga_giro);   // raio de dentro do anel interno
ri_out = ri_in + largura_anel;
ro_in  = ri_out + 4;                          // anel externo
ro_out = ro_in + largura_anel;
r_suporte = ri_in - 2;                        // tudo que gira com o drone fica dentro dessa esfera
x_braco = ro_out + 2.4 + folga_eixo;          // face de dentro dos bracos

junta_comp = 20;          // comprimento da emenda entre quartos de anel

echo(str("Varredura do drone: raio ", raio_varredura, " mm"));
echo(str("Anel interno: ", 2*ri_in, " a ", 2*ri_out, " mm de diametro"));
echo(str("Anel externo: ", 2*ro_in, " a ", 2*ro_out, " mm de diametro"));

// =============================================================
//  UTILITARIOS
// =============================================================
module arco(r1, r2, a1, a2, z1, z2) {
    translate([0,0,z1])
    rotate([0,0,a1])
    rotate_extrude(angle = a2 - a1, $fn = 240)
        translate([r1, 0]) square([r2 - r1, z2 - z1]);
}

// furo radial no angulo a (graus), indo de r1 ate r2, na altura z
module furo_radial(a, r1, r2, d, z = 0) {
    rotate([0,0,a]) translate([r1, 0, z]) rotate([0,90,0]) cylinder(d = d, h = r2 - r1, $fn = 32);
}

// furo vertical na emenda
module furo_vertical(a, r, d) {
    rotate([0,0,a]) translate([r, 0, -50]) cylinder(d = d, h = 100, $fn = 32);
}

// bloco que fica no eixo (reforco do pivo)
module bloco_radial(a, r1, r2, lado = 8) {
    rotate([0,0,a]) translate([r1, -lado/2, -espessura_anel/2]) cube([r2 - r1, lado, espessura_anel]);
}

// =============================================================
//  QUARTO DE ANEL
//  tipo "X": centrado em 0 grau, abas da emenda EMBAIXO, furos de rosca
//  tipo "Y": centrado em 90 graus, abas da emenda EM CIMA, furos passantes
//  (o tipo Y e impresso de cabeca para baixo, entao as abas ficam na mesa)
// =============================================================
module quarto_anel(r1, r2, tipo) {
    h = espessura_anel / 2;
    rm = (r1 + r2) / 2;
    d = (junta_comp / 2) / (PI * rm / 180);     // meia emenda em graus
    dh = (junta_comp / 4) / (PI * rm / 180);    // posicao dos 2 parafusos
    c = (tipo == "X") ? 0 : 90;
    z_aba = (tipo == "X") ? [-h, 0] : [0, h];
    furo = (tipo == "X") ? furo_rosca : furo_passa;
    difference() {
        union() {
            arco(r1, r2, c - 45 + d, c + 45 - d, -h, h);
            arco(r1, r2, c + 45 - d, c + 45 + d, z_aba[0], z_aba[1]);
            arco(r1, r2, c - 45 - d, c - 45 + d, z_aba[0], z_aba[1]);
        }
        for (j = [c + 45, c - 45], s = [-1, 1]) furo_vertical(j + s * dh, rm, furo);
    }
}

// =============================================================
//  ANEL INTERNO (segura o drone no eixo X, gira no eixo Y)
// =============================================================
module anel_interno_X() {     // tem os furos onde entra o parafuso do suporte do drone
    difference() {
        quarto_anel(ri_in, ri_out, "X");
        furo_radial(0, ri_in - 1, ri_out + 1, furo_passa);
    }
}
module anel_interno_Y() {     // tem o bloco onde rosqueia o parafuso do anel externo
    difference() {
        union() {
            quarto_anel(ri_in, ri_out, "Y");
            bloco_radial(90, ri_out - 0.5, ro_in - folga_eixo);
        }
        furo_radial(90, ri_in + 1.5, ro_in, furo_rosca);
    }
}

// =============================================================
//  ANEL EXTERNO (segura o anel interno no eixo Y, gira no eixo X)
// =============================================================
module anel_externo_X() {     // tem o bloco onde rosqueia o parafuso do braco
    difference() {
        union() {
            quarto_anel(ro_in, ro_out, "X");
            bloco_radial(0, ro_out - 0.5, x_braco - folga_eixo);
        }
        furo_radial(0, ro_in + 1.5, x_braco, furo_rosca);
    }
}
module anel_externo_Y() {     // tem o furo por onde passa o parafuso do anel interno
    difference() {
        quarto_anel(ro_in, ro_out, "Y");
        furo_radial(90, ro_in - 1, ro_out + 1, furo_passa);
    }
}

// =============================================================
//  SUPORTE DO DRONE (AJUSTAVEL)
//  Moldura retangular em volta da caixa da bateria + viga reta ate os
//  dois pivos do anel interno. Dois parafusos M3x25 (um de cada lado)
//  empurram duas sapatas contra a caixa: serve para a caixa atual e
//  para caixas maiores, sem reimprimir.
//  Tudo tem 10 mm de altura e fica centrado no eixo: imprime deitado.
//  A moldura tambem desliza para cima e para baixo na caixa, para
//  acertar o centro de massa antes de apertar.
// =============================================================
colar_h = 10; parede = 4; viga_y = 8;
reforco = 8;          // bloco onde o parafuso de aperto rosqueia
sapata_x = 24; sapata_e = 4;
// orelhas com rasgo para enforca-gato (2 de cada lado, em x = +-15)
orelha_x = 15;        // distancia do centro (simetrico)
rasgo_x = 5.4;        // cabe abracadeira de ate 4,8 mm de largura
rasgo_y = 2.2;        // espessura do rasgo
orelha_comp = 7;      // quanto a orelha sai para fora da parede

module suporte_drone() {
    ox = moldura_x + 2*parede;  oy = moldura_y + 2*parede;
    difference() {
        union() {
            intersection() {
                union() {
                    translate([-ox/2, -oy/2, -colar_h/2]) cube([ox, oy, colar_h]);
                    translate([-r_suporte, -viga_y/2, -colar_h/2]) cube([2*r_suporte, viga_y, colar_h]);
                    // blocos dos parafusos de aperto (lado de fora das paredes compridas)
                    for (m = [0, 1]) mirror([0, m, 0]) translate([-7, oy/2 - 1, -colar_h/2])
                        cube([14, reforco - parede + 1, colar_h]);
                    // orelhas do enforca-gato
                    for (m = [0, 1], sx = [-1, 1]) mirror([0, m, 0])
                        translate([sx * orelha_x - 6, oy/2 - 1, -colar_h/2]) cube([12, orelha_comp + 1, colar_h]);
                }
                sphere(r = r_suporte, $fn = 160);
            }
            // pontas do eixo (encostam no anel interno)
            for (s = [-1, 1]) rotate([0, s * 90, 0])
                translate([0,0,r_suporte - 8]) cylinder(r = 4, h = ri_in - folga_eixo - (r_suporte - 8), $fn = 48);
        }
        // vao da caixa
        translate([-moldura_x/2, -moldura_y/2, -colar_h]) cube([moldura_x, moldura_y, 2*colar_h]);
        // furos de rosca nas pontas (eixo X)
        for (s = [-1, 1]) rotate([0, s * 90, 0])
            translate([0,0,ri_in - 13]) cylinder(d = furo_rosca, h = 20, $fn = 32);
        // furos dos parafusos de aperto (eixo Y, atravessam parede + bloco)
        for (s = [-1, 1]) rotate([0,0, s > 0 ? 0 : 180])
            translate([0, moldura_y/2 - 1, 0]) rotate([-90,0,0]) cylinder(d = furo_rosca, h = reforco + 2, $fn = 32);
        // rasgos do enforca-gato (verticais, atravessam a orelha)
        for (m = [0, 1], sx = [-1, 1]) mirror([0, m, 0])
            translate([sx * orelha_x - rasgo_x/2, oy/2 + 1.5, -colar_h]) cube([rasgo_x, rasgo_y, 2*colar_h]);
        // marcas de centro em cima (alinhe o meio da caixa com elas)
        for (s = [-1, 1]) translate([-0.5, s * (moldura_y/2 + parede/2) - 1, colar_h/2 - 0.6]) cube([1, 2, 1]);
        // regua: um risco a cada 5 mm nas paredes compridas, para centralizar no outro sentido
        for (s = [-1, 1], k = [-6 : 6]) if (k != 0)
            translate([k * 5 - 0.3, s * (moldura_y/2 + parede/2) - 0.75, colar_h/2 - 0.4]) cube([0.6, 1.5, 1]);
    }
}

// sapata que o parafuso empurra contra a caixa (imprimir 2)
module sapata() {
    difference() {
        translate([-sapata_x/2, 0, -colar_h/2]) cube([sapata_x, sapata_e, colar_h]);
        // encaixe da ponta do parafuso
        translate([0, sapata_e - 3, 0]) rotate([-90,0,0]) cylinder(d = 3.3, h = 4, $fn = 32);
    }
}

// =============================================================
//  BRACO EM "L" (2 iguais) - segura o anel externo no eixo X
// =============================================================
braco_e = 10;      // espessura (X da coluna, Z da barra)
braco_l = 16;      // largura (Y)
z_barra_topo = -(ro_out + 6);           // abaixo da varredura do anel externo
z_barra_base = z_barra_topo - braco_e;
cubo_x = 70; cubo_y = 30; cubo_h = 15;
x_braco_ini = 12;                       // onde o braco comeca em cima do cubo
z_topo_coluna = 10;

module braco() {   // modelado do lado +X
    difference() {
        union() {
            translate([x_braco_ini, -braco_l/2, z_barra_base])
                cube([x_braco + braco_e - x_braco_ini, braco_l, braco_e]);
            translate([x_braco, -braco_l/2, z_barra_base])
                cube([braco_e, braco_l, z_topo_coluna - z_barra_base]);
            // reforco no canto
            translate([0, braco_l/2, 0]) rotate([90,0,0]) linear_extrude(height = braco_l)
                polygon([[x_braco + 1, z_barra_topo - 1], [x_braco - 28, z_barra_topo - 1], [x_braco + 1, z_barra_topo + 28]]);
        }
        // furo do pivo (eixo X)
        translate([x_braco - 1, 0, 0]) rotate([0,90,0]) cylinder(d = furo_passa, h = braco_e + 2, $fn = 32);
        // 2 furos para prender no cubo
        for (x = [x_braco_ini + 7, x_braco_ini + 23])
            translate([x, 0, z_barra_base - 1]) cylinder(d = furo_passa, h = braco_e + 2, $fn = 32);
    }
}

// =============================================================
//  CUBO CENTRAL (os 2 bracos parafusam em cima; gira na base)
// =============================================================
eixo_d = 14;   pescoco_d = 7.6;
teto = 2.5;
module cubo() {
    zt = z_barra_base;  zb = zt - cubo_h;
    difference() {
        translate([-cubo_x/2, -cubo_y/2, zb]) cube([cubo_x, cubo_y, cubo_h]);
        // encaixe do eixo da base (por baixo)
        translate([0,0,zb - 1]) cylinder(d = eixo_d + 0.6, h = cubo_h - teto + 1);
        // furo do pescoco no teto
        translate([0,0,zt - teto - 1]) cylinder(d = pescoco_d + 0.6, h = teto + 2);
        // furos de rosca dos bracos
        for (s = [-1,1], x = [x_braco_ini + 7, x_braco_ini + 23])
            translate([s * x, 0, zt - 12]) cylinder(d = furo_rosca, h = 13, $fn = 32);
    }
}

// =============================================================
//  BASE (pe redondo + eixo de giro)
// =============================================================
pe_d = 160; pe_e = 6; coluna_d = 36; coluna_h = 30;
module base() {
    z_col_topo = z_barra_base - cubo_h;
    zb = z_col_topo - coluna_h - pe_e;
    difference() {
        union() {
            translate([0,0,zb]) cylinder(d = pe_d, h = pe_e, $fn = 180);
            translate([0,0,zb + pe_e]) cylinder(d1 = 70, d2 = coluna_d, h = 14);
            translate([0,0,zb]) cylinder(d = coluna_d, h = pe_e + coluna_h);
            // eixo de giro
            translate([0,0,z_col_topo]) cylinder(d = eixo_d, h = cubo_h - teto - 0.2);
            translate([0,0,z_col_topo]) cylinder(d = pescoco_d, h = cubo_h + 0.4);
        }
        // furo de rosca do parafuso da tampa
        translate([0,0,z_col_topo - 8]) cylinder(d = furo_rosca, h = cubo_h + 10, $fn = 32);
        // 4 furos para prender o pe na mesa (parafuso ou grampo)
        for (a = [45 : 90 : 315]) rotate([0,0,a]) translate([pe_d/2 - 12, 0, zb - 1]) cylinder(d = 4.5, h = pe_e + 2, $fn = 32);
    }
}

// tampa que segura o cubo no eixo (o cubo gira entre o eixo e a tampa)
module tampa() {
    z = z_barra_base - cubo_h + cubo_h + 0.4;
    difference() {
        translate([0,0,z]) cylinder(d = 13, h = 2.5);
        translate([0,0,z - 1]) cylinder(d = furo_passa, h = 5, $fn = 32);
    }
}

// =============================================================
//  MONTAGEM
// =============================================================
// drone simplificado so para conferir o tamanho
// (pes dos motores e fundo da caixa na mesma altura; 35 mm de altura total)
cg_teste = 12;   // centro de massa a 12 mm do chao (so para o desenho/teste)
module drone_fantasma() {
    z0 = -cg_teste;
    color("DimGray", 0.6) translate([-caixa_x/2, -caixa_y/2, z0]) cube([caixa_x, caixa_y, 22]);   // caixa da bateria
    color("Indigo", 0.7) translate([-24, -24, z0 + 22]) cube([48, 48, 1.6]);                       // placa
    color("RoyalBlue", 0.7) translate([-20, -16, z0 + 24]) cube([40, 32, 11]);                     // ESP32 em cima
    for (a = [45 : 90 : 315]) rotate([0,0,a]) {
        color("Indigo", 0.7) translate([0, -5, z0 + 22]) cube([diagonal_motores/2 + 6, 10, 1.6]); // braco
        color("Black", 0.7) translate([diagonal_motores/2, 0, z0]) cylinder(d = 12, h = 24);        // tubo do motor (pe)
        color("SkyBlue", 0.35) translate([diagonal_motores/2, 0, z0 + 33]) cylinder(d = helice, h = 1);
    }
}

// enforca-gatos (so para o desenho): laco por cima do drone e por baixo da caixa
module lacos() {
    ys = moldura_y/2 + parede + 2.6;
    P = [[ys,-5],[15,-cg_teste-0.8],[-15,-cg_teste-0.8],[-ys,-5],[-ys,5],[-16,35-cg_teste+0.8],[16,35-cg_teste+0.8],[ys,5],[ys,-5]];
    color("Ivory") for (x = [-orelha_x, orelha_x], i = [0 : len(P) - 2])
        hull() { translate([x, P[i][0], P[i][1]]) cube([3.6, 1.2, 1.2], center = true);
                 translate([x, P[i+1][0], P[i+1][1]]) cube([3.6, 1.2, 1.2], center = true); }
}

module sapatas_montadas() {
    for (s = [0, 180]) rotate([0,0,s]) translate([0, caixa_y/2 + 0.1, 0]) sapata();
}

// angulos para mostrar o gimbal mexido
giro_base = 25; giro_externo = 30; giro_interno = -35; giro_drone = 20;

module montagem(explodir = 0) {
    color("Gold") translate([0,0,-2*explodir]) base();
    color("Gold") translate([0,0,explodir*0.3]) tampa();
    rotate([0,0,giro_base]) {
        color("Gold") translate([0,0,-explodir]) cubo();
        color("Crimson") for (s = [0, 180]) rotate([0,0,s]) braco();
        rotate([giro_externo, 0, 0]) {
            color("DarkRed") translate([0,0,explodir*0.5]) {
                anel_externo_X(); rotate([0,0,180]) anel_externo_X();
                anel_externo_Y(); rotate([0,0,180]) anel_externo_Y();
            }
            rotate([0, giro_interno, 0]) {
                color("OrangeRed") translate([0,0,explodir]) {
                    anel_interno_X(); rotate([0,0,180]) anel_interno_X();
                    anel_interno_Y(); rotate([0,0,180]) anel_interno_Y();
                }
                rotate([giro_drone, 0, 0]) translate([0,0,explodir*1.5]) {
                    color("WhiteSmoke") { suporte_drone(); sapatas_montadas(); }
                    lacos();
                    drone_fantasma();
                }
            }
        }
    }
}

// =============================================================
//  PECAS NA POSICAO DE IMPRESSAO (deitadas na mesa, sem suporte)
// =============================================================
module na_mesa() { translate([0,0,0]) children(); }

if (parte == "montagem")        montagem(0);
// grupos para teste de colisao (posicao de montagem, sem giro)
if (parte == "g_base")   { base(); tampa(); }
if (parte == "g_garfo")  { cubo(); for (s = [0, 180]) rotate([0,0,s]) braco(); }
if (parte == "g_ext")    { anel_externo_X(); rotate([0,0,180]) anel_externo_X(); anel_externo_Y(); rotate([0,0,180]) anel_externo_Y(); }
if (parte == "g_int")    { anel_interno_X(); rotate([0,0,180]) anel_interno_X(); anel_interno_Y(); rotate([0,0,180]) anel_interno_Y(); }
if (parte == "g_drone")  { suporte_drone(); sapatas_montadas(); drone_fantasma(); }
if (parte == "g_drone_laco") { color("SteelBlue") { suporte_drone(); sapatas_montadas(); } drone_fantasma(); lacos(); }
if (parte == "g_suporte"){ suporte_drone(); sapatas_montadas(); }
if (parte == "explodida")       montagem(40);
if (parte == "suporte_drone")   translate([0,0,colar_h/2]) suporte_drone();
if (parte == "anel_interno_X")  translate([-ri_in,0,espessura_anel/2]) anel_interno_X();
if (parte == "anel_interno_Y")  translate([-ri_in,0,espessura_anel/2]) rotate([180,0,0]) rotate([0,0,-90]) anel_interno_Y();
if (parte == "anel_externo_X")  translate([-ro_in,0,espessura_anel/2]) anel_externo_X();
if (parte == "anel_externo_Y")  translate([-ro_in,0,espessura_anel/2]) rotate([180,0,0]) rotate([0,0,-90]) anel_externo_Y();
if (parte == "braco")           rotate([90,0,0]) translate([0,braco_l/2,-z_barra_base]) braco();
if (parte == "cubo")            translate([0,0,-(z_barra_base - cubo_h)]) cubo();
if (parte == "base")            translate([0,0,-(z_barra_base - cubo_h - coluna_h - pe_e)]) base();
if (parte == "sapata")          rotate([90,0,0]) sapata();
if (parte == "tampa")           rotate([180,0,0]) translate([0,0,-(z_barra_base + 0.4 + 2.5)]) tampa();
