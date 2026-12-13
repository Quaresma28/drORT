// Exporta cada peca da gimbal na POSICAO DE MONTAGEM (sem giro), em mm, eixo Z para cima.
// Uso: openscad -D 'p="base"' -o base.stl exporta_montado.scad
use <gimbal_drone.scad>
p = "base";
if (p == "base") base();
if (p == "tampa") tampa();
if (p == "cubo") cubo();
if (p == "braco_a") braco();
if (p == "braco_b") rotate([0,0,180]) braco();
if (p == "anel_externo") { anel_externo_X(); rotate([0,0,180]) anel_externo_X(); anel_externo_Y(); rotate([0,0,180]) anel_externo_Y(); }
if (p == "anel_interno") { anel_interno_X(); rotate([0,0,180]) anel_interno_X(); anel_interno_Y(); rotate([0,0,180]) anel_interno_Y(); }
if (p == "suporte") suporte_drone();
if (p == "sapata_a") translate([0, 30/2 + 0.1, 0]) sapata();
if (p == "sapata_b") rotate([0,0,180]) translate([0, 30/2 + 0.1, 0]) sapata();
