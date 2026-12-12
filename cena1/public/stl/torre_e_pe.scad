// =============================================================
//  TORRE + PE DO MOTOR 8520 - versao leve para helice de 74 mm
//  A torre fica EM CIMA da PCB, o pe fica EMBAIXO. O motor atravessa a PCB.
//  Furos de insert e rasgos dos fios nas MESMAS posicoes do suporte atual.
//
//  z = 0 na superficie de CIMA da PCB.  +X aponta para o centro do drone.
//  parte: "torre", "pe" (posicao de impressao) ou "montagem"
// =============================================================
parte = "montagem";
$fn = 72;

// ---------- ALTURAS (mude aqui) ----------
esp_topo     = 13;    // topo do ESP acima da PCB
folga_pa     = 3;     // folga entre a pa e o topo do ESP
pa_acima_motor = 0.5; // quanto a parte mais baixa da pa fica acima do topo do motor
pcb_e        = 1.6;
torre_h      = 9;     // altura do tubo da torre acima da PCB
pe_abaixo    = 15;    // quanto o pe desce abaixo da PCB (bateria 2000 mAh + velcro + folga)
bloco_h      = 7;     // bloco dos inserts embaixo da PCB
insert_comp  = 4;     // comprimento do insert M2 (o bolso dos fios passa abaixo dele)

// ---------- MOTOR ----------
motor_comp = 20;  motor_d = 8.5;
furo_motor = 8.72;            // igual a peca atual
parede     = 1.2;             // parede do tubo que aperta o motor
rasgo_aperto = 1.05;

// ---------- PE ----------
perna_d_ext = 9.0;            // a parte do pe abaixo do motor nao segura nada: parede fina
perna_d_int = 7.0;

// ---------- FUROS (copiados da peca atual) ----------
furos_ins = [[6.93, -3.26], [6.96, 3.24], [11.53, 0.01]];
rasgos    = [[11.47, -3.30], [11.51, 3.28]];   // fios do motor sobem por aqui ate M+ e M-
furo_ins  = 3.29;  furo_passa_m2 = 2.3;

// ---------- CONTAS ----------
topo_motor  = esp_topo + folga_pa - pa_acima_motor;   // topo da carcaca acima da PCB
fundo_motor = topo_motor - motor_comp;                // (negativo = abaixo da PCB)
r_tubo = furo_motor/2 + parede;
z_pcb_baixo = -pcb_e;
z_pe_fim = z_pcb_baixo - pe_abaixo;
echo(str("Topo do motor ", topo_motor, " mm acima da PCB; fundo ", fundo_motor));
echo(str("Motor preso: torre ", torre_h, " + PCB ", pcb_e, " + pe ", z_pcb_baixo - fundo_motor, " = ", torre_h + pcb_e + (z_pcb_baixo - fundo_motor), " mm"));
assert(fundo_motor < z_pcb_baixo && fundo_motor > z_pcb_baixo - bloco_h + 1.5, "o fundo do motor tem que cair dentro do bloco do pe");
assert(-pcb_e - insert_comp - 0.6 - 1.4 > z_pcb_baixo - bloco_h + 0.5, "bloco baixo demais para o bolso dos fios");

module rasgo_fio(h) { hull() { translate([-0.45,0,0]) cylinder(d = 0.6, h = h, $fn = 12); translate([0.45,0,0]) cylinder(d = 0.6, h = h, $fn = 12); } }

// ---------------- TORRE ----------------
module contorno_torre() {     // so os 2 parafusos perto do motor: M+ e M- ficam livres para soldar
    hull() { circle(r = r_tubo); for (p = [furos_ins[0], furos_ins[1]]) translate(p) circle(r = 2.3); }
}
module torre() {
    difference() {
        union() {
            linear_extrude(height = 1.8) contorno_torre();
            cylinder(r = r_tubo, h = torre_h);
        }
        translate([0,0,-1]) cylinder(d = furo_motor, h = torre_h + 2);
        translate([-r_tubo - 1, -rasgo_aperto/2, -1]) cube([parede + 2, rasgo_aperto, torre_h + 2]);
        for (p = [furos_ins[0], furos_ins[1]]) translate([p[0], p[1], -1]) cylinder(d = furo_passa_m2, h = 5, $fn = 24);
    }
}

// ---------------- PE ----------------
// canal dos fios: pelo meio (entre os inserts) e depois um ramo ate cada rasgo
canal_fio_l = 1.2;  canal_fio_h = 1.4;  canal_bifurca = [8.7, 0];
z_bolso_topo = -pcb_e - insert_comp - 0.6;
module canal_fios_2d() {
    hull() { translate([2.5, 0]) circle(d = 2.2, $fn = 24); translate(canal_bifurca) circle(d = canal_fio_l, $fn = 16); }
    for (p = rasgos) hull() { translate(canal_bifurca) circle(d = canal_fio_l, $fn = 16); translate(p) circle(d = canal_fio_l, $fn = 16); }
}
module contorno_pe() {
    intersection() {
        hull() { circle(r = r_tubo); for (p = furos_ins) translate(p) circle(r = furo_ins/2 + 1.2); for (p = rasgos) translate(p) circle(r = 1.4); }
        translate([-r_tubo - 1, -5.58]) square([13.86 + r_tubo + 1, 11.16]);
    }
}
module pe() {
    zt = z_pcb_baixo;  zb_bloco = zt - bloco_h;
    difference() {
        union() {
            translate([0,0,zb_bloco]) linear_extrude(height = bloco_h) contorno_pe();
            // rampa 45 graus do bloco ate a perna (imprime sem suporte de cabeca para baixo)
            hull() {
                translate([0,0,zb_bloco - 0.01]) linear_extrude(height = 0.01) contorno_pe();
                translate([0,0,zb_bloco - 3]) cylinder(d = perna_d_ext, h = 0.01);
            }
            translate([0,0,z_pe_fim]) cylinder(d = perna_d_ext, h = zt - z_pe_fim);
        }
        // motor (de cima ate o fundo)
        translate([0,0,fundo_motor]) cylinder(d = furo_motor, h = 10);
        // apoio do motor em cone 45 graus
        translate([0,0,fundo_motor - (motor_d - perna_d_int)/2]) cylinder(d1 = perna_d_int, d2 = motor_d + 0.01, h = (motor_d - perna_d_int)/2 + 0.01);
        // perna oca
        translate([0,0,z_pe_fim - 1]) cylinder(d = perna_d_int, h = zt - z_pe_fim);
        // rasgo de aperto so na parte que segura o motor
        translate([-r_tubo - 1, -rasgo_aperto/2, fundo_motor - 1]) cube([parede + 2, rasgo_aperto, 10]);
        // bolso dos fios: do fundo do motor ate os rasgos (os fios saem por tras do motor e sobem pelos rasgos)
        // bolso dos fios ABAIXO do fim dos inserts: cruzar o furo ali nao tira aperto do insert
        translate([1.5, -4.1, z_bolso_topo - canal_fio_h]) cube([10.8, 8.2, canal_fio_h]);
        // fenda aberta por baixo ate o bolso: da para guiar os fios com pinca
        translate([perna_d_ext/2 + 0.1, -1.5, z_pe_fim - 1]) cube([12.3 - perna_d_ext/2, 3, z_bolso_topo - z_pe_fim + 0.5]);
        // furos dos inserts e rasgos dos fios
        for (p = furos_ins) translate([p[0], p[1], zb_bloco - 4]) cylinder(d = furo_ins, h = bloco_h + 5, $fn = 40);
        for (p = rasgos) translate([p[0], p[1], z_bolso_topo - 0.5]) rasgo_fio(zt - z_bolso_topo + 1);
    }
}

// ---------------- VISUALIZACAO ----------------
module motor() {
    color("Silver", 0.6) translate([0,0,fundo_motor]) cylinder(d = motor_d, h = motor_comp);
    color("Black") translate([0,0,topo_motor + pa_acima_motor]) cylinder(d = 5.5, h = 5);
    color("SkyBlue", 0.4) translate([0,0,topo_motor + pa_acima_motor]) cylinder(d = 74, h = 0.6);
}
if (parte == "montagem") {
    color("SteelBlue") torre();
    color("SeaGreen") pe();
    color("Indigo", 0.5) translate([-8, -9, -pcb_e]) difference() { cube([24, 18, pcb_e]); translate([8,9,-1]) cylinder(d = 8.8, h = 4); }
    motor();
}
if (parte == "torre") torre();
if (parte == "pe") rotate([180,0,0]) translate([0,0,-z_pcb_baixo]) pe();
