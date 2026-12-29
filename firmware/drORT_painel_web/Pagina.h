#pragma once
#include <Arduino.h>

static const char DRORT_PAGE[] PROGMEM = R"DRORT(
<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#15101c">
<title>drORT · Painel de voo</title>
<style>
:root{color-scheme:dark;font:16px system-ui,sans-serif;--bg:#15101c;--panel:#21192b;--well:#181220;--line:#463753;--text:#f8f3fc;--muted:#c4b5cf;--lime:#b9ee72;--amber:#ffd38c;--violet:#c394fc;--frame:#9a77bc;--body:#503567;--red:#ffc0bd}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 0 0,#2e1c42 0,transparent 580px),var(--bg);color:var(--text)}button,input{font:inherit}.wrap{max-width:1280px;margin:auto;padding:28px 24px 40px}
header{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px;border-bottom:1px solid var(--line);padding-bottom:18px;margin-bottom:24px}h1,h2,p{margin:0}h1{font-size:1.95rem;line-height:1.04;letter-spacing:-.045em}h1 small{display:block;margin-top:5px;color:var(--muted);font-size:.875rem;font-weight:500;letter-spacing:0}
.brand{display:flex;align-items:center;gap:13px}.brand-mark{position:relative;display:grid;place-items:center;width:52px;height:52px;flex:none;border:1px solid var(--line);border-radius:12px;background:var(--well)}.brand-mark::before{content:"";width:30px;height:30px;border:3px solid var(--violet);border-radius:50%;transform:rotate(-25deg) scaleX(.88)}.brand-mark::after{content:"";position:absolute;left:11px;right:11px;bottom:11px;height:9px;border:2px solid var(--lime);border-top:0;border-radius:0 0 5px 5px}
.pill{border:1px solid var(--line);border-radius:999px;padding:7px 12px;color:var(--muted);font-size:.875rem;white-space:nowrap}.pill.good{border-color:#547437;color:var(--lime)}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.stack{display:flex;flex-direction:column;gap:16px;min-width:0}.panel{background:var(--panel);border:1px solid var(--line);border-radius:13px;padding:18px;min-width:0}
h2{font-size:1.06rem}.top{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-bottom:12px}.sub{color:var(--muted);font-size:.875rem;line-height:1.45}.note{margin-top:12px}
.angles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.angle{display:grid;gap:4px;border-bottom:2px solid currentColor;padding:10px;background:var(--well);border-radius:7px 7px 0 0}.angle span{color:var(--muted);font-size:.875rem}.angle b{font-size:clamp(1.1rem,3vw,1.9rem);font-weight:600;letter-spacing:-.04em;font-variant-numeric:tabular-nums}
.lime{color:var(--lime)}.amber{color:var(--amber)}.violet{color:var(--violet)}canvas{width:100%;height:200px;display:block;margin-top:12px}.metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:14px}.metrics span,.m-label{display:block;color:var(--muted);font-size:.875rem}.metrics b,.mono{font-family:ui-monospace,monospace;font-variant-numeric:tabular-nums}.metrics b{font-size:1.05rem}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.row>*{flex:1}.controls{display:grid;gap:10px}.profiles button[aria-pressed="true"]{background:var(--well);border-color:var(--lime);color:var(--lime);opacity:1}
input{color:var(--text);background:var(--well);border:1px solid var(--line);border-radius:7px;padding:8px;width:100%;min-width:0}input::placeholder{color:var(--muted);opacity:1}button{border-radius:8px;border:1px solid #5d4775;background:#352546;color:var(--text);padding:9px 11px;cursor:pointer;white-space:nowrap}button:disabled{opacity:.48;cursor:default}button.primary{background:#b9ee72;border-color:#b9ee72;color:#17260c;font-weight:650}button.stop{background:#542a38;border-color:#945468;color:var(--red)}:focus-visible{outline:2px solid var(--lime);outline-offset:2px}
.status{min-height:2.7em;color:var(--muted);font-size:.875rem;line-height:1.4}.bad{color:var(--red)}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}th,td{text-align:right;padding:7px 5px;border-bottom:1px solid var(--line);font-size:.9rem}th:first-child,td:first-child{text-align:left}th{color:var(--muted);font-weight:500}.gains td input{width:100%;text-align:right;padding:6px 4px}.gains th{font-size:.805rem}.gains .axis{width:18%}
.gain-guide{display:grid;grid-template-columns:max-content 1fr;gap:7px 12px;margin:14px 0 0;padding-top:12px;border-top:1px solid var(--line)}.gain-guide dt{font-weight:600;color:var(--text)}.gain-guide dd{margin:0}
.gains .joint-row{background:#2d233a}.gains .joint-row th{color:var(--lime);font-weight:650}.gains .joint-row input{border-color:#645578}.gains .joint-row input::placeholder{font-size:.75rem}
.motors{position:relative;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 48px}.motor{z-index:1;min-width:0;padding:8px;border:1px solid var(--line);border-radius:7px;background:var(--well)}.motor b{display:block;margin:4px 0}.motor.more{border-color:var(--lime);color:var(--lime)}.motor-frame{position:absolute;inset:0;margin:auto;width:110px;height:100%;pointer-events:none}.bar{height:5px;background:var(--line);border-radius:10px;overflow:hidden}.bar i{display:block;background:var(--lime);height:100%;width:0}
.front{text-align:center}.tilts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.tilts svg{display:block;width:100%;height:52px}.tilts p{overflow-wrap:anywhere}.pwm-history th,.pwm-history td{font-size:.8rem}
@media(min-width:851px){.stack>.panel:last-child{flex:1}}@media(max-width:850px){.grid{grid-template-columns:1fr}}@media(max-width:430px){.wrap{padding:19px 12px 28px}.panel{padding:13px}.angle{padding:7px}.metrics{grid-template-columns:repeat(2,1fr)}h1 small{display:block}}
.pad-battery{margin-bottom:12px}.pad-battery p{margin:5px 0}.pad-battery-track{height:9px;border-radius:999px;background:var(--line);overflow:hidden}.pad-battery-track span{display:block;height:100%;width:0;background:var(--lime);transition:width .2s ease-out}.pad-battery-track.low span{background:var(--red)}
#webControls .row{margin-top:7px}#webControls button{touch-action:none;user-select:none}
.brand-accent{color:var(--lime)}
.wrap{max-width:1440px}
.grid{gap:20px;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr)}
.stack{gap:20px}
.panel{padding:20px;border-radius:16px;background:linear-gradient(155deg,#271d33,var(--panel) 62%);box-shadow:0 12px 30px #100b1738}
.panel .top{align-items:center;margin-bottom:14px}
.top h2{font-weight:680;letter-spacing:-.02em}
.angle{padding:13px;border-radius:10px 10px 0 0}
.angle span{min-height:2.25em}
.angles+.sub, canvas+.sub{margin-top:8px}
.flight-instructions{display:grid;gap:8px;padding:12px;background:var(--well);border:1px solid var(--line);border-radius:10px}
.flight-instructions b{color:var(--text)}.flight-instructions button{justify-self:stretch}
.metrics>div{padding:9px;border:1px solid var(--line);border-radius:9px;background:var(--well)}
.controls>.pad-battery{margin-bottom:0}
#webPilot{border-color:#79678d}
button:not(:disabled):hover{filter:brightness(1.14)}
@media(max-width:850px){.grid{grid-template-columns:1fr}.controls{grid-row:auto}}
@media(max-width:430px){.panel{padding:14px}.angle{padding:8px}.stack,.grid{gap:12px}}
.guide{margin:12px 0;border:1px solid var(--frame);border-radius:12px;padding:14px;background:var(--well)}
.guide strong{display:block;font-size:clamp(1.15rem,3vw,1.75rem);color:var(--lime);line-height:1.25}
.guide progress{width:100%;height:10px;accent-color:var(--lime);margin-top:10px}
.guide .sub{margin-top:6px}
</style>
</head>
<body><div class="wrap">
<header><div class="brand"><span class="brand-mark" aria-hidden="true"></span><h1><span class="brand-accent">dr</span>ORT <small>Painel de voo</small></h1></div><span class="pill" id="connection">Conectando</span></header>
<main class="grid">
<section class="stack">
<article class="panel">
<div class="top"><h2>Atitude em tempo real</h2><span class="sub">Últimos 20 s</span></div>
<div class="angles">
<div class="angle lime"><span>Roll medido + offset</span><b id="r">—</b></div>
<div class="angle amber"><span>Pitch medido + offset</span><b id="p">—</b></div>
<div class="angle violet"><span>Yaw relativo</span><b id="y">—</b></div>
</div>
<canvas id="chart" role="img" aria-label="Gráfico de roll e pitch com offset e yaw relativo"></canvas>
<p class="sub" id="pitchDetails">Roll e pitch medidos sem offset</p>
<p class="sub">Inclinação total <span id="totalTilt">—</span> · Taxa de yaw <span id="yr">—</span>.</p>
<p class="sub">Aceleração vertical <span id="verticalAcceleration">—</span> · Velocidade vertical estimada <span id="verticalSpeedEstimate">—</span></p>
<button type="button" id="verticalAssistToggle" aria-pressed="false" disabled>Ativar assistência vertical</button>
<div class="row">
  <label for="verticalKp">Kp vertical</label>
  <input type="number" id="verticalKp" min="0" max="20" step="0.01" value="3" required disabled>
  <label for="verticalKi">Ki vertical</label>
  <input type="number" id="verticalKi" min="0" max="10" step="0.01" value="0" required disabled>
  <label for="verticalKd">Kd vertical</label>
  <input type="number" id="verticalKd" min="0" max="2" step="0.01" value="0" required disabled>
  <button type="button" id="verticalPidApply" disabled>Aplicar PID vertical</button>
</div>
<p class="sub" id="verticalAssist"></p>
<div class="row note">
<button type="button" id="xyToggle" aria-pressed="false" disabled>Ativar freio lateral</button>
<button type="button" id="guideStart" disabled>Teste de mesa guiado</button>
</div>
<p class="sub" id="xyStatus" aria-live="off">Freio lateral experimental. Atua com os analógicos centrados.</p>
<div id="guide" class="guide" hidden>
<strong id="guideStep" role="status"></strong>
<progress id="guideProgress" max="2000" value="0" aria-label="Tempo na etapa"></progress>
<p id="guideHelp" class="sub"></p>
<button id="guideDownload" type="button" hidden disabled>Baixar CSV do teste</button>
</div>
<p class="sub" id="pilotTrim">Trim PS4 · Roll 0,0° · Pitch 0,0°</p>
<p class="sub" id="pilotTrimSave">Aguardando telemetria.</p>
<div class="row">
  <label for="pilotDpadStep">Graus por toque nas setas</label>
  <input type="number" id="pilotDpadStep" min="0.5" max="10" step="0.5" value="2" required disabled>
  <button type="button" id="pilotDpadStepApply" disabled>Aplicar passo</button>
</div>
<button type="button" id="resetPilotTrim" disabled>Zerar trim de roll e pitch</button>
<p class="sub">Taxa alvo / medida (°/s) · <span id="axisRates">—</span></p>
<p class="sub" id="pilotTargets" hidden></p>
<div class="top note"><h2>Comparação dos filtros</h2><span class="sub" id="activeFilter">—</span></div>
<table><thead><tr><th>Filtro</th><th>Roll</th><th>Pitch</th><th>Yaw relativo</th></tr></thead><tbody>
<tr><th>Mahony · 6 eixos</th><td id="mh0">—</td><td id="mh1">—</td><td id="mh2">—</td></tr>
<tr><th>Complementar</th><td id="cp0">—</td><td id="cp1">—</td><td id="cp2">—</td></tr>
</tbody></table>
<div class="row note"><button id="mahony" disabled>Usar Mahony</button><button id="complementary" disabled>Usar complementar</button></div>
<form id="filterTuning" class="controls note">
<div class="row"><label>Kp do Mahony<input id="mahonyKp" type="text" inputmode="decimal" readonly></label><label>Alpha do complementar<input id="complementaryAlpha" type="text" inputmode="decimal" readonly></label></div>
<p class="sub">Kp menor e alpha maior reduzem o peso do acelerômetro na faixa usual. Aplicar salva os ajustes na flash.</p>
<button id="applyFilters" type="submit" disabled>Aplicar ajustes dos filtros</button>
<p id="filterStatus" class="sub" role="status" hidden></p>
</form>
</article>
<article class="panel"><div class="top"><h2>Leituras da IMU</h2><span class="sub" id="imuModel">—</span></div>
<table><thead><tr><th>Sensor</th><th>X</th><th>Y</th><th>Z</th></tr></thead><tbody>
<tr><th>Acel. / contagens</th><td id="raw0">—</td><td id="raw1">—</td><td id="raw2">—</td></tr>
<tr><th>Acel. / g</th><td id="a0">—</td><td id="a1">—</td><td id="a2">—</td></tr>
<tr><th>Acel. corrigida / g</th><td id="ac0">—</td><td id="ac1">—</td><td id="ac2">—</td></tr>
<tr><th>Giro / contagens</th><td id="raw3">—</td><td id="raw4">—</td><td id="raw5">—</td></tr>
<tr><th>Giro / °/s</th><td id="d0">—</td><td id="d1">—</td><td id="d2">—</td></tr>
</tbody></table></article>
<article class="panel"><div class="top"><h2>Referência de nível</h2><span class="sub" id="groundState">—</span></div>
<p class="sub">Salve o zero com o drone desarmado, imóvel e no chão nivelado. A referência fica salva ao reiniciar. Triângulo recalibra apenas o giroscópio.</p>
<p class="sub">Luz do PS4 durante a calibração: roxa ao salvar o nível, ciano ao recalibrar o giroscópio. Azul ao concluir, vermelha em caso de falha.</p>
<div class="row note"><button id="saveGround" disabled>Salvar nível do chão</button><button id="useGround" disabled>Recalibrar giroscópio</button></div>
<div class="row note"><button id="captureGroundPose" disabled>Capturar posição 1 de 2</button><button id="cancelGroundPose" hidden disabled>Cancelar captura</button></div>
<p class="sub" id="groundPoseHelp">Para calibrar em duas posições, apoie o drone desarmado e imóvel no chão.</p>
<form id="accelOffsets" class="controls note" aria-label="Offsets do acelerômetro">
<div class="row">
<label>Offset X<input id="offsetX" type="text" inputmode="decimal" readonly></label>
<label>Offset Y<input id="offsetY" type="text" inputmode="decimal" readonly></label>
<label>Offset Z<input id="offsetZ" type="text" inputmode="decimal" readonly></label>
</div>
<p class="sub">O filtro subtrai esses offsets da linha Acel. / contagens. Depois de alterar os valores, salve novamente o nível do chão se quiser reutilizá-lo ao ligar.</p>
<button id="applyAccelOffsets" type="submit" disabled>Salvar offsets do acelerômetro</button>
</form>
<form id="angleTrim" class="controls note" aria-label="Correção angular">
<div class="row">
<label>Correção de roll (°)<input id="trimRoll" type="text" inputmode="decimal" readonly></label>
<label>Correção de pitch (°)<input id="trimPitch" type="text" inputmode="decimal" readonly></label>
</div>
<p class="sub">O ajuste é somado ao ângulo usado pelo painel e pelo controle.</p>
<button id="applyAngleTrim" type="submit" disabled>Salvar correções angulares</button>
<p id="angleTrimStatus" class="sub" role="status" hidden></p>
</form>
<p id="referenceStatus" class="sub note" role="status" hidden></p>
</article>
<article class="panel"><div class="top"><h2>Loop de controle</h2><span class="sub" id="cores">Cores —</span></div>
<div class="metrics">
<div><span>Taxa da IMU</span><b id="hz">—</b></div>
<div><span>Intervalo atual</span><b id="dt">—</b></div>
<div><span>Pior intervalo</span><b id="dtMax">—</b></div>
<div><span>Pior execução</span><b id="work">—</b></div>
<div><span>Ciclos perdidos</span><b id="missed">—</b></div>
<div><span>Falhas de leitura</span><b id="imuErrors">—</b></div>
</div><p class="sub note">Máximos na última janela de atualização. Alvo do controle: 200 Hz.</p>
<p id="bootStatus" class="sub note">—</p></article>
</section>
<section class="stack">
<article class="panel controls"><div class="top"><h2>Motores</h2><span class="pill" id="armed">Desarmado</span></div>
<div class="pad-battery">
  <p class="sub" id="padBattery" role="status">Bateria do controle · aguardando telemetria</p>
  <div class="pad-battery-track" id="padBatteryTrack" role="progressbar" aria-label="Bateria do controle" aria-valuemin="0" aria-valuemax="100"><span id="padBatteryFill"></span></div>
  <p class="sub">Estado de carregamento indisponível pelo controle.</p>
</div>
<p class="sub" id="webSessionStatus" role="status">Conectando os comandos…</p>
<div class="row"><button id="webPilot" type="button" disabled>Iniciar pilotagem pelo painel</button></div>
<div id="webControls" hidden>
  <p class="sub">Segure para comandar. Soltar os botões de potência mantém a base atual. Desativar zera e desarma.</p>
  <div class="row"><button type="button" data-axis="throttle" data-value="-1">Subir potência</button><button type="button" data-axis="throttle" data-value="1">Reduzir potência</button></div>
  <div class="row"><button type="button" data-axis="yaw" data-value="-1">Girar esquerda</button><button type="button" data-axis="yaw" data-value="1">Girar direita</button></div>
  <div class="row"><button type="button" data-axis="roll" data-value="-1">Rolar esquerda</button><button type="button" data-axis="roll" data-value="1">Rolar direita</button></div>
  <div class="row"><button type="button" data-axis="pitch" data-value="-1">Nariz para baixo</button><button type="button" data-axis="pitch" data-value="1">Nariz para cima</button></div>
</div>
<div class="row profiles" role="group" aria-label="Correções dos eixos">
<button type="button" id="correctionRoll" aria-label="Correção de roll" aria-pressed="true" disabled>Roll</button>
<button type="button" id="correctionPitch" aria-label="Correção de pitch" aria-pressed="true" disabled>Pitch</button>
<button type="button" id="correctionYaw" aria-label="Correção de yaw" aria-pressed="true" disabled>Yaw</button>
</div>
<div class="flight-instructions">
  <p class="sub"><b>PS4</b> · X arma com o acelerador zerado. Solte X e aperte R1 para iniciar. Círculo desarma.</p>
  <p class="sub"><b>R2</b> · Para os motores. Para retomar, solte R2, centralize e suba o analógico esquerdo.</p>
  <button class="stop" id="stop" disabled>Desativar motores</button>
</div>
<p class="sub front">↑ Frente do drone · Base <span id="motorBase">—</span> · Teto <span id="motorLimit">200</span>/255</p>
<div class="motors" id="motorGrid">
<svg class="motor-frame" viewBox="0 0 110 110" aria-hidden="true">
<path d="M8 18 L102 92 M8 92 L102 18" stroke="var(--frame)" stroke-width="7" stroke-linecap="round"/>
<rect x="39" y="33" width="32" height="44" rx="7" fill="var(--body)" stroke="var(--violet)"/>
<path d="M49 49 L55 42 L61 49 M55 42 V61" fill="none" stroke="var(--lime)" stroke-width="2"/>
</svg>
</div>
<div class="tilts">
<section><h2>Roll</h2>
<svg viewBox="0 0 140 52" role="img" aria-label="Inclinação lateral vista de trás">
<path d="M22 28 H118" stroke="var(--frame)" stroke-dasharray="3 4"/>
<g id="rollTilt" stroke="var(--lime)" stroke-width="2" fill="none">
<path d="M31 28 H109 M31 28 V19 M109 28 V19 M20 19 H42 M98 19 H120"/>
<rect x="61" y="23" width="18" height="10" rx="2" fill="var(--body)"/>
</g>
</svg>
<p class="sub" id="rollAdvice">—</p></section>
<section><h2>Pitch</h2>
<svg viewBox="0 0 140 52" role="img" aria-label="Inclinação longitudinal, com o nariz à direita">
<path d="M22 28 H118" stroke="var(--frame)" stroke-dasharray="3 4"/>
<g id="pitchTilt" stroke="var(--amber)" stroke-width="2" fill="none">
<path d="M31 28 H109 M31 28 V19 M109 28 V19 M20 19 H42 M98 19 H120"/>
<path d="M58 23 H76 L84 28 L76 33 H58 Z" fill="var(--body)"/>
</g>
</svg>
<p class="sub" id="pitchAdvice">—</p></section>
</div>
<p class="sub">O desenho indica qual lado levantar para nivelar. O PID também pode inverter a correção para frear o movimento.</p>
<p id="benchStatus" class="sub" role="status" hidden></p>
<p id="settleStatus" class="sub" hidden></p>
<p id="lastStop" class="sub" hidden></p>
<p id="pulseSummary" class="sub" hidden></p>
<table class="pwm-history" id="pulsePwm" hidden>
<caption class="sub">Comando PWM no último pulso (0–255)</caption>
<thead><tr><th scope="col">Amostra</th><th scope="col">M1</th><th scope="col">M2</th><th scope="col">M3</th><th scope="col">M4</th></tr></thead>
<tbody>
<tr><th scope="row">Início</th><td id="pw00">—</td><td id="pw01">—</td><td id="pw02">—</td><td id="pw03">—</td></tr>
<tr><th scope="row">Maior correção</th><td id="pw10">—</td><td id="pw11">—</td><td id="pw12">—</td><td id="pw13">—</td></tr>
<tr><th scope="row">Última saída ativa</th><td id="pw20">—</td><td id="pw21">—</td><td id="pw22">—</td><td id="pw23">—</td></tr>
</tbody></table>
<p id="actionStatus" class="status" role="status"></p>
</article>
<article class="panel"><div class="top"><h2>Ensaio de ganhos</h2><span class="sub" id="trialCount">—</span></div>
<p class="sub" id="trialStatus" role="status">A captura começa ao iniciar um ensaio.</p>
<div class="row note"><button id="downloadTrial" type="button" disabled>Baixar CSV do ensaio</button></div>
<p id="downloadStatus" class="sub note" role="status" hidden></p>
</article>
<article class="panel"><div class="top"><h2>Ganhos de roll, pitch e yaw</h2><span class="sub" id="pidStorage">—</span></div>
<form id="pid"><table class="gains">
<thead><tr><th scope="col" class="axis">Eixo</th><th scope="col">Kp de ângulo</th><th scope="col">Kp de taxa</th><th scope="col">Ki de taxa</th><th scope="col">Kd de taxa</th></tr></thead>
<tbody id="gainRows"></tbody></table>
<p class="sub note" id="jointHelp">Edite um campo em <strong>Roll + Pitch</strong> para copiar esse ganho aos dois eixos. “Diferem” indica valores distintos.</p>
<div class="row note"><button class="primary" id="apply" disabled>Aplicar ganhos</button></div>
<p class="sub note" id="pidState" role="status">Aguardando a telemetria.</p>
<p class="sub note" id="pidResult" role="status" hidden></p>
<p class="sub note">Durante a pilotagem, os ganhos são aplicados em RAM. Depois de desarmar, clique em Salvar na flash para manter os valores ao reiniciar.</p></form>
<dl class="gain-guide sub">
<dt>Kp de ângulo</dt><dd id="gainHelp0">Converte o erro de inclinação em uma velocidade angular desejada.</dd>
<dt>Kp de taxa</dt><dd id="gainHelp1">Controla a correção proporcional à diferença entre a velocidade angular desejada e a medida.</dd>
<dt>Ki de taxa</dt><dd id="gainHelp2">Controla a correção baseada no erro de velocidade angular acumulado ao longo do tempo.</dd>
<dt>Kd de taxa</dt><dd id="gainHelp3">Amortece mudanças rápidas na velocidade angular medida.</dd>
</dl></article>
</section>
</main></div>
<script>
const $=id=>document.getElementById(id);
const yawGainKeys=['py','iy','dy'];
const gainKeys=['ar','pr','ir','dr','ap','pp','ip','dp',...yawGainKeys];
const jointKeys=['both-angle','both-kp','both-ki','both-kd'];
const allGainKeys=[...gainKeys,...jointKeys];
const gainLabels=['Kp de ângulo','Kp de taxa','Ki de taxa','Kd de taxa'];
const theme=getComputedStyle(document.documentElement);
const chartColor=name=>theme.getPropertyValue(name).trim();
const chartSeries=[['r',chartColor('--lime')],['p',chartColor('--amber')],['y',chartColor('--violet')]];
for(const [axis,keys] of [['Roll',gainKeys.slice(0,4)],['Pitch',gainKeys.slice(4,8)],['Roll + Pitch',jointKeys],['Yaw',[null,...yawGainKeys]]]){
  const joint=keys===jointKeys;
  const row=document.createElement('tr');
  if(joint)row.className='joint-row';
  const name=document.createElement('th');name.scope='row';name.textContent=axis;row.append(name);
  keys.forEach((key,i)=>{
    const td=document.createElement('td');
    if(key===null){td.textContent='—';row.append(td);return}
    const input=document.createElement('input');
    Object.assign(input,{type:'text',inputMode:'decimal',name:key});
    input.setAttribute('aria-label',axis+' '+gainLabels[i]);
    input.setAttribute('aria-describedby','gainHelp'+i+(joint?' jointHelp':''));
    td.append(input);row.append(td);
  });$('gainRows').append(row);
}
const motorPositions=['Trás dir.','Trás esq.','Frente esq.','Frente dir.'];
for(const i of [2,3,1,0]){
  const el=document.createElement('div');el.className='motor';el.id='motor'+i;
  el.innerHTML='<span class="m-label">M'+(i+1)+' · '+motorPositions[i]+'</span><b class="mono" id="m'+i+'">—</b><div class="bar"><i id="bar'+i+'"></i></div>';
  $('motorGrid').append(el);
}
const WEB_SESSION_KEY='drort-control-session';
let session='';
try{session=sessionStorage.getItem(WEB_SESSION_KEY)||''}catch{}
let data=null, seen=0, lastSequence=null, points=[], dirty=false, pending=null;
let filterDirty=false;
let offsetsDirty=false;
let angleTrimDirty=false;
const offsetFields=['offsetX','offsetY','offsetZ'];
const correctionAxes=['Roll','Pitch','Yaw'];
let nextSessionRequest=0, sending=false, downloading=false;
const field=k=>$('pid').elements.namedItem(k);
const gainText=input=>String(input.value).trim().replace(',','.');
const isFiniteSetting=text=>/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text)&&Number.isFinite(Math.fround(Number(text)));
function syncJointGain(i){
  const roll=gainText(field(gainKeys[i]));
  const pitch=gainText(field(gainKeys[i+4]));
  const same=roll!==''&&pitch!==''&&Number(roll)===Number(pitch);
  const joint=field(jointKeys[i]);
  joint.value=same?roll:'';
  joint.placeholder=roll&&pitch&&!same?'Diferem':'';
}
const isLive=()=>data&&performance.now()-seen<1000;
function message(s,bad=false,op=''){
  const status=$(op==='gains'?'pidResult':op==='reference'||op==='accelOffsets'||op==='groundPose'?'referenceStatus':op==='estimatorTuning'?'filterStatus':op==='angleTrim'?'angleTrimStatus':'actionStatus');
  status.hidden=!s;status.textContent=s;status.classList.toggle('bad',bad);
}
function pidState(text){if($('pidState').textContent!==text)$('pidState').textContent=text}
function renderPadBattery(live, s){
  let status='aguardando telemetria', percent=null;
  if(live&&s.padConnected===0)status='controle desconectado';
  else if(live&&s.padConnected===1){
    status='nível indisponível';
    if(s.padBattery>=1&&s.padBattery<=255){
      percent=Math.round((s.padBattery-1)*100/254);
      status=percent+'% estimado'+(percent<=20?' · bateria baixa':'');
    }
  }
  const label=$('padBattery'), text='Bateria do controle · '+status;
  if(label.textContent!==text)label.textContent=text;
  const low=percent!==null&&percent<=20, track=$('padBatteryTrack');
  label.classList.toggle('bad',low);
  track.classList.toggle('low',low);
  $('padBatteryFill').style.width=(percent??0)+'%';
  if(percent===null)track.removeAttribute('aria-valuenow');
  else track.setAttribute('aria-valuenow',percent);
}
function buttonState(){
  const live=isLive(), can=live&&data.unlocked&&data.guideMs===-1;
  $('guideStart').disabled=!(live&&data.unlocked&&!data.armed&&!data.run&&data.cal&&data.mahonyValid&&
    data.guideMs<0&&!sending&&!pending&&!downloading);
  if(!live&&!$('guide').hidden){
    $('guideStep').textContent='Aguarde a telemetria';
    $('guideHelp').textContent='Deixe o drone parado.';
    $('guideProgress').hidden=true;
  }
  renderPadBattery(live,data);

  $('webPilot').disabled=!(can&&!data.armed&&!data.run&&data.cal&&data.mahonyValid&&!sending&&!pending);
  $('webControls').hidden=!(can&&data.webPiloting);
  if($('webControls').hidden)webHeldAxes.clear();
  $('connection').textContent=live?'Telemetria ao vivo':'Sem telemetria recente';
  $('connection').classList.toggle('good',!!live);
  $('armed').textContent=!live?'Estado indisponível':data.piloting?'Voo ativo':data.armed?'Voo armado':!data.ready?'Aguardando PS4':!data.cal?'Falta calibrar':'Desarmado';
  $('armed').classList.toggle('good', Boolean(live&&data.armed));



  $('stop').disabled=!(session&&data?.unlocked);
  const canDraft=live&&data.guideMs===-1&&!data.armed&&!data.run&&!pending&&!sending;
  $('xyToggle').disabled=!(can&&canDraft);
  $('resetPilotTrim').disabled=!(can&&canDraft);
  $('pilotDpadStep').disabled=$('pilotDpadStepApply').disabled=!(can&&canDraft);
  $('verticalAssistToggle').disabled=!(can&&canDraft);
  for(const id of ['verticalKp','verticalKi','verticalKd','verticalPidApply']){
    $(id).disabled=!(can&&canDraft);
  }
  const editable=can&&canDraft;
  for(const [i,axis] of correctionAxes.entries()){
    const button=$('correction'+axis), enabled=live&&!!data.corrections[i];
    button.disabled=!(can&&!sending&&!pending);
    button.textContent=axis+(live?(enabled?' · Ligado':' · Desligado'):'');
    button.setAttribute('aria-pressed',String(enabled));
  }
  for(const name of allGainKeys)field(name).readOnly=!(live&&!sending&&!pending);
  const liveGains=live&&(data.armed||data.run);
  const saveCurrent=live&&!liveGains&&!data.gainsSaved;
  $('apply').textContent=liveGains?'Aplicar ganhos agora':saveCurrent&&!dirty?'Salvar na flash':'Aplicar ganhos';
  $('apply').disabled=!(can&&!sending&&!pending&&(dirty||saveCurrent));
  if(!live)pidState('Aguardando a telemetria.');

  else if(!can)pidState('Aguardando os comandos do painel.');
  else if(pending?.op==='gains'||sending)pidState('Enviando as alterações.');
  else pidState(dirty?'Mudanças pendentes. Clique em Aplicar ganhos.':'Ganhos atuais do ESP32.');
  $('mahony').disabled=!(editable&&data.cal&&data.mahonyValid&&!data.useMahony);
  $('complementary').disabled=!(editable&&data.cal&&data.useMahony);
  $('mahonyKp').readOnly=$('complementaryAlpha').readOnly=!canDraft;
  $('applyFilters').disabled=!(editable&&filterDirty);
  $('saveGround').disabled=!editable;
  $('useGround').disabled=!editable;
  $('captureGroundPose').disabled=!editable;
  const secondPose=live&&!!data.groundTurnPending;
  $('captureGroundPose').textContent=secondPose?'Capturar posição 2 de 2':'Capturar posição 1 de 2';
  $('cancelGroundPose').disabled=!editable||!secondPose;
  $('cancelGroundPose').hidden=!secondPose;
  $('groundPoseHelp').textContent=secondPose?'Gire cerca de 180° no chão, mantendo o drone de pé na mesma superfície. Espere ficar imóvel.':'Para calibrar em duas posições, apoie o drone desarmado e imóvel no chão.';
  for(const id of offsetFields)$(id).readOnly=!canDraft;
  $('applyAccelOffsets').disabled=!editable;
  $('trimRoll').readOnly=$('trimPitch').readOnly=!canDraft;
  $('applyAngleTrim').disabled=!(editable&&angleTrimDirty);
  $('downloadTrial').disabled=!(live&&data.trial?.count>0&&!data.trial.active&&!downloading);
  $('guideDownload').disabled=$('downloadTrial').disabled;
}
function draw(){
  const c=$('chart'), w=c.clientWidth, h=c.clientHeight, dpr=devicePixelRatio||1;
  if(!w||!h)return;
  if(c.width!==Math.round(w*dpr)||c.height!==Math.round(h*dpr)){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr)}
  const ctx=c.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  const max=Math.max(5,...points.flatMap(p=>[Math.abs(p.r),Math.abs(p.p),Math.abs(p.y)]));
  const edge=Math.ceil(max/5)*5, left=38, right=w-6, top=9, bottom=h-23;
  const y=v=>top+(edge-v)*(bottom-top)/(2*edge);
  ctx.font='11px system-ui';ctx.fillStyle=chartColor('--muted');ctx.strokeStyle=chartColor('--line');
  for(const v of [-edge,-edge/2,0,edge/2,edge]){
    ctx.beginPath();ctx.moveTo(left,y(v));ctx.lineTo(right,y(v));ctx.stroke();ctx.fillText(v+'°',2,y(v)+3);
  }
  ctx.fillText('−20 s',left,h-4);ctx.fillText('agora',right-31,h-4);
  const latest=points.at(-1)?.ms||0;
  for(const [axis,color] of chartSeries){
    ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=1.7;
    points.forEach((p,i)=>{
      const prev=points[i-1];
      const x=right-(latest-p.ms)*(right-left)/20000;
      if(!prev||p.ms-prev.ms>500||Math.abs(p[axis]-prev[axis])>180)ctx.moveTo(x,y(p[axis]));
      else ctx.lineTo(x,y(p[axis]));
    });
    ctx.stroke();
  }
}
function renderXY(s){
  const [enabled,active,r,p]=s.xy;
  const button=$('xyToggle'), guide=$('guide'), t=s.guideMs;
  button.setAttribute('aria-pressed',String(Boolean(enabled)));
  button.textContent=enabled?'Desativar freio lateral':'Ativar freio lateral';
  const result='Roll '+r.toFixed(2)+'° · Pitch '+p.toFixed(2)+'°';
  $('xyStatus').textContent=t>=0?'Simulação sem motores · '+result:t===-2?'Motores bloqueados até reiniciar.':
    !enabled?'Freio lateral experimental desligado. As assistências voltam desligadas ao reiniciar.':
    active?'Freio lateral · '+result:'Freio lateral em espera. Atua com os analógicos centrados e a IMU válida.';
  guide.hidden=t===-1;
  if(guide.hidden)return;
  $('guideDownload').hidden=t!==-2;
  $('guideProgress').hidden=t<0;
  if(t===-2){
    $('guideStep').textContent='Teste encerrado';
    $('guideHelp').textContent=s.benchStatus||'Baixe o CSV. Reinicie o ESP32 para sair do teste.';
    return;
  }
  const i=Math.min(4,Math.floor(t/2000)), remaining=2000-t%2000;
  const steps=['Pare na origem','Direita →','Pare na marca','← Volte à origem','Pare na origem'];
  $('guideStep').textContent=steps[i]+' · '+(remaining/1000).toFixed(1).replace('.',',')+' s';
  $('guideProgress').value=2000-remaining;
  $('guideHelp').textContent=i===1||i===3?'Deslize sem girar. Ao chegar, pare e aguarde.':
    i===4?'Mantenha parado até o fim.':'Olhe o drone por trás. Espere a próxima seta.';
}
function render(s){
  const previous=data;

  const displayedRoll=s.r+s.pilotTrim[0];
  const displayedPitch=s.p+s.pilotTrim[1];
  data=s;
  if(s.seq!==lastSequence||s.ms<previous?.ms||s.ref!==previous?.ref){
    seen=performance.now();lastSequence=s.seq;
    if(s.ms<previous?.ms||s.ref!==previous?.ref)points=[];
    points.push({ms:s.ms,r:displayedRoll,p:displayedPitch,y:s.y});points=points.filter(p=>s.ms-p.ms<=20000);
  }
  $('r').textContent=displayedRoll.toFixed(2)+'°';
  $('p').textContent=displayedPitch.toFixed(2)+'°';
  $('y').textContent=s.y.toFixed(2)+'°';
  $('pitchDetails').textContent='Roll medido '+s.r.toFixed(2)+'° · Pitch medido '+s.p.toFixed(2)+'°';
  $('yr').textContent=s.yr.toFixed(2)+' °/s';
  $('totalTilt').textContent=s.mahonyValid?s.tilt.toFixed(2)+'°':'—';
  $('verticalAcceleration').textContent=s.mahonyValid?s.verticalAcceleration.toFixed(2)+' m/s²':'—';
  $('verticalSpeedEstimate').textContent=s.verticalAssistEnabled&&s.piloting?s.verticalSpeedEstimate.toFixed(2)+' m/s':'—';
  ['verticalKp','verticalKi','verticalKd'].forEach((id,i)=>{
    const input=$(id);
    const applied=String(s.verticalPid[i]);
    if(input.defaultValue!==applied){
      input.defaultValue=applied;
      input.value=applied;
    }
  });
  const verticalButton=$('verticalAssistToggle');
  renderXY(s);
  verticalButton.setAttribute('aria-pressed',String(Boolean(s.verticalAssistEnabled)));
  verticalButton.textContent=s.verticalAssistEnabled?'Desativar assistência vertical':'Ativar assistência vertical';
  $('verticalAssist').textContent=s.verticalAssistEnabled
    ? 'PID pede '+s.verticalRequested.toFixed(1)+' PWM · Assistência aplica '+s.verticalAssist.toFixed(1)+
        ' PWM.'
    : 'Assistência experimental para frear subidas e descidas recentes.';
  $('motorBase').textContent=s.base.toFixed(1);
  $('motorLimit').textContent=s.flightProfile?'255':'200';
  const stepInput=$('pilotDpadStep');
  const appliedStep=String(s.pilotDpadStep);
  if(stepInput.defaultValue!==appliedStep){
    stepInput.defaultValue=appliedStep;
    stepInput.value=appliedStep;
  }
  const trimElement=$('pilotTrim');
  const previousTrim=trimElement.dataset.values?.split(',').map(Number);
  const lastTrimChange=(trimElement.dataset.change||',').split(',');
  s.pilotTrim.forEach((value,index)=>{
    if(previousTrim && value!==previousTrim[index]){
      lastTrimChange[index]=value>previousTrim[index]?' ↑':' ↓';
    }
  });
  trimElement.dataset.values=s.pilotTrim.join(',');
  trimElement.dataset.change=lastTrimChange.join(',');
  const [trimRoll,trimPitch]=s.pilotTrim.map((value,index)=>
      (value>0?'+':'')+value.toFixed(1)+'°'+lastTrimChange[index]);
  trimElement.textContent='Offset PS4 · Roll '+trimRoll+' · Pitch '+trimPitch;
  $('pilotTrimSave').textContent=[
    'Trim inicial.','Trim salvo na flash.','Trim aplicado. Salva ao desarmar.',
    'Falha ao salvar. O trim atual está só na memória.'
  ][s.pilotTrimStorage]||'';
  const [rollTarget,rollMeasured,pitchTarget,pitchMeasured]=s.rates.map(v=>v.toFixed(1));
  $('axisRates').textContent='Roll '+rollTarget+' / '+rollMeasured+' · Pitch '+pitchTarget+' / '+pitchMeasured;
  $('groundState').textContent=s.groundActive?'Nível salvo ativo':s.cal?'Referência temporária ativa':
    s.groundSaved?'Nível salvo · calibrando ou aguardando nova tentativa':'Salve o nível do chão';
  $('pilotTargets').hidden=!s.piloting;
  if(s.piloting){
    const [roll,pitch,yawRate]=s.pilotTargets;
    $('pilotTargets').textContent='Alvos · R '+roll.toFixed(1)+'° / P '+pitch.toFixed(1)+'° / taxa yaw '+yawRate.toFixed(1)+'°/s'+
      ' · Throttle '+Math.round(s.throttle*100)+'%';
  }
  $('activeFilter').textContent=!s.cal?(s.groundSaved?'Aguardando o giroscópio':'Salve o nível do chão'):
    s.useMahony?(s.mahonyValid?'Mahony ativo':'Mahony inválido'):'Complementar ativo';
  for(let i=0;i<3;i++){
    $('mh'+i).textContent=s.mahonyValid?s.mahony[i].toFixed(2)+'°':'—';
    $('cp'+i).textContent=s.cal?s.complementary[i].toFixed(2)+'°':'—';
  }
  s.raw.forEach((v,i)=>{$('raw'+i).textContent=v;$(i<3?'a'+i:'d'+(i-3)).textContent=(v/(i<3?16384:32.8)).toFixed(2)});
  s.accelOffsets.forEach((offset,i)=>{$('ac'+i).textContent=((s.raw[i]-offset)/16384).toFixed(3)});
  s.m.forEach((v,i)=>{
    $('m'+i).textContent=v.toFixed(1);
    $('bar'+i).style.width=(v/255*100)+'%';
    $('motor'+i).classList.toggle('more',s.run&&v>s.base+.05);
  });
  const rollDeviation=s.mahonyValid?-s.lev[0]:s.r;
  const pitchDeviation=s.mahonyValid?s.lev[1]:-s.p;
  $('rollTilt').setAttribute('transform','rotate('+(-rollDeviation)+' 70 28)');
  $('pitchTilt').setAttribute('transform','rotate('+pitchDeviation+' 70 28)');
  $('rollAdvice').textContent=Math.abs(rollDeviation)<.25?'Roll perto do alvo':rollDeviation>0?'Para nivelar · M2 e M3':'Para nivelar · M1 e M4';
  $('pitchAdvice').textContent=Math.abs(pitchDeviation)<.25?'Pitch perto do alvo':pitchDeviation>0?'Para nivelar · M3 e M4':'Para nivelar · M1 e M2';
  for(const k of ['dt','dtMax','work'])$(k).textContent=(s[k]/1000).toFixed(2)+' ms';
  $('hz').textContent=s.hz+' Hz';$('missed').textContent=s.missed;$('imuErrors').textContent=s.imuErrors;
  $('cores').textContent='Controle '+s.controlCore+' / Web '+s.webCore;
  const uptime=Math.floor(s.ms/1000);
  $('bootStatus').textContent='Última inicialização · '+s.boot+' · ligado há '+Math.floor(uptime/60)+' min '+uptime%60+' s';
  $('bootStatus').classList.toggle('bad',s.boot.startsWith('Brownout'));
  $('lastStop').hidden=!s.stopReason;
  $('lastStop').textContent=s.stopReason?'Última parada · '+s.stopMs+' ms · '+s.stopReason:'';
  const pulse=s.pulse;
  $('settleStatus').hidden=!s.recovering&&!(pulse?.count>0&&(pulse.mode===1||pulse.mode===3||pulse.mode===4));
  const settledMs=s.recovering?s.settledMs:pulse?.settledMs;
  $('settleStatus').textContent=settledMs?'Tempo para estabilizar a 1° · '+(settledMs/1000).toFixed(2)+' s':
      s.recovering?'Aguardando estabilização a 1°':'O retorno terminou antes de estabilizar a 1°.';
  const trial=s.trial;
  $('trialCount').textContent=trial?.id?'Ensaio '+trial.id+' · '+trial.count+' amostras':'—';
  $('trialStatus').textContent=!trial?.id?'A captura começa ao iniciar um ensaio.':
    trial.active?(trial.full?'Janela de captura completa. Encerre o ensaio para baixar.':'Capturando taxas, PID e PWM no ESP32.'):
    trial.count?'Registro pronto para comparar os ganhos.':'Ensaio encerrado antes da primeira amostra.';
  $('pulsePwm').hidden=!(pulse?.count>0&&pulse.readings);
  if(pulse?.count>0){
    const angles=(r,p)=>'R '+r.toFixed(2)+'° / P '+p.toFixed(2)+'°';
    const label=pulse.mode===3?' · Taxa roll + / pitch −':pulse.mode===4?' · Taxa roll − / pitch +':
      pulse.mode===2?' · Pilotado':pulse.mode===1?' · Retorno a 0°':'';
    const reading=pulse.readings?'Picos '+angles(pulse.peakR,pulse.peakP)+' · No corte '+angles(pulse.stopR,pulse.stopP)+' · ':'';
    $('pulseSummary').textContent='Pulso '+pulse.count+label+' · Início '+angles(pulse.startR,pulse.startP)+' · '+reading+
      pulse.missed+' ciclos perdidos · '+pulse.limited+' correções limitadas';
    $('pulseSummary').hidden=false;
    if(pulse.readings)pulse.pwm.forEach((row,j)=>row.forEach((v,i)=>{$('pw'+j+i).textContent=v.toFixed(1)}));
  }else $('pulseSummary').hidden=true;
  $('benchStatus').hidden=!s.benchStatus;
  $('benchStatus').textContent=s.benchStatus;
  $('imuModel').textContent=s.imuId===0x70?'MPU6500':s.imuId===0x68?'MPU6050':'—';


  $('pidStorage').textContent=s.gainsSaved?'Salvos na flash':'Valores padrão';
  if(pending&&s.ackId===pending.id){
    if(pending.op==='gains'&&(s.ack==='Ganhos aplicados e salvos na flash'||s.ack==='Ganhos aplicados em RAM'))dirty=false;
    if(pending.op==='estimatorTuning'&&s.ack==='Filtros aplicados e salvos na flash')filterDirty=false;
    if(pending.op==='accelOffsets'&&!/Recusado|Expirado|Falha/.test(s.ack))offsetsDirty=false;
    if(pending.op==='groundPose'&&s.ack==='Nivel e acelerometro salvos na flash')offsetsDirty=false;
    if(pending.op==='angleTrim'&&s.ack==='Correcoes angulares salvas na flash')angleTrimDirty=false;
    message(s.ack,/Recusado|Expirado|Falha/.test(s.ack),pending.op);
    pending=null;
  }
  if(!offsetsDirty)offsetFields.forEach((id,i)=>{$(id).value=s.accelOffsets[i]});
  if(!angleTrimDirty){
    $('trimRoll').value=s.angleTrim[0];
    $('trimPitch').value=s.angleTrim[1];
  }
  if(!filterDirty){
    $('mahonyKp').value=s.mahonyKp;
    $('complementaryAlpha').value=s.complementaryAlpha;
  }
  if(!s.run&&pulse?.count>0&&$('actionStatus').textContent==='Ensaio iniciado')message('');
  if(!dirty){
    s.g.forEach((v,i)=>{field(gainKeys[i]).value=v});
    jointKeys.forEach((_,i)=>syncJointGain(i));
  }
  buttonState();draw();
}
const headers=()=>session?{'X-Drort-Session':session}:{};
let livePollFails=0;
async function poll(){
  try{
    const res=await fetch('/api/live',{cache:'no-store',headers:headers(),signal:AbortSignal.timeout(2500)});
    if(!res.ok)livePollFails++;
    if(res.ok){
      livePollFails=0;
      const sample=await res.json();
      render(sample);
      if(sample.unlocked){
        $('webSessionStatus').textContent='Comandos disponíveis neste painel.';
      }else if(sample.armed||sample.run){
        $('webSessionStatus').textContent='Comandos em uso em outro painel.';
      }else if(!document.hidden&&performance.now()>=nextSessionRequest){
        await openPanelSession();
      }
    }
  }catch{livePollFails++}finally{
    if(livePollFails>=3)$('webSessionStatus').textContent='Sem resposta do ESP32: Wi-Fi lento ou fora de alcance.';
    const now=performance.now();
    if(pending&&now-pending.at>(pending.op==='reference'||pending.op==='groundPose'?18000:1500)){
      message('O ESP32 não confirmou o comando.',true,pending.op);
      pending=null;
    }

    buttonState();setTimeout(poll,200);
  }
}
async function openPanelSession(){
  nextSessionRequest=performance.now()+1000;
  try{
    const res=await fetch('/api/session',{method:'POST',headers:{...headers(),'X-Drort-Open':'1'},
      signal:AbortSignal.timeout(750)});
    const reply=await res.json();
    if(!res.ok)throw Error(reply.error||'Comandos indisponíveis');
    session=reply.session;
    try{sessionStorage.setItem(WEB_SESSION_KEY,session)}catch{}
  }catch(e){
    $('webSessionStatus').textContent=e.message;
  }
}
const webHeldAxes=new Map();
let webAxesSending=false;
async function publishWebAxes(){
  if(webAxesSending||document.hidden||!document.hasFocus()||!isLive()||
     !data.unlocked||!data.webPiloting)return;
  webAxesSending=true;
  const axes={yaw:0,throttle:0,roll:0,pitch:0};
  for(const [axis,value] of webHeldAxes.values()){
    axes[axis]=Math.max(-1,Math.min(1,axes[axis]+value));
  }
  try{
    await fetch('/api/control',{method:'POST',headers:headers(),
      body:new URLSearchParams({op:'axes',...axes}),signal:AbortSignal.timeout(300)});
  }catch{}finally{webAxesSending=false}
}
for(const button of $('webControls').querySelectorAll('[data-axis]')){
  button.onpointerdown=event=>{
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    webHeldAxes.set(event.pointerId,[button.dataset.axis,Number(button.dataset.value)]);
    publishWebAxes();
  };
  button.oncontextmenu=event=>event.preventDefault();
  button.onpointerup=button.onpointercancel=button.onlostpointercapture=event=>{
    webHeldAxes.delete(event.pointerId);
    publishWebAxes();
  };
}
window.addEventListener('blur',()=>webHeldAxes.clear());
document.addEventListener('visibilitychange',()=>{if(document.hidden)webHeldAxes.clear()});
setInterval(publishWebAxes,100);
$('webPilot').onclick=()=>send('webPilot');
$('pid').addEventListener('input',({target})=>{
  const joint=jointKeys.indexOf(target.name);
  if(joint>=0){
    field(gainKeys[joint]).value=target.value;
    field(gainKeys[joint+4]).value=target.value;
    target.placeholder='';
  }else{
    const index=gainKeys.indexOf(target.name);
    if(index<0)return;
    if(index<8)syncJointGain(index%4);
  }
  dirty=true;message('',false,'gains');buttonState();
});
async function send(op,values={}){
  if(op!=='stop'&&(sending||pending))return;
  sending=true;buttonState();
  try{
    const res=await fetch('/api/control',{method:'POST',headers:headers(),
      body:new URLSearchParams({op,...values}),signal:AbortSignal.timeout(750)});
    const reply=await res.json();
    if(!res.ok)throw Error(reply.error||'Comando recusado');
    pending={id:reply.id,op,at:performance.now()};message('Aguardando confirmação do ESP32.',false,op);buttonState();
  }catch(e){message('Falha no comando: '+e.message,true,op)}
  finally{sending=false;buttonState()}
}
$('pilotDpadStepApply').onclick=()=>{
  const input=$('pilotDpadStep');
  if(input.reportValidity()) send('pilotDpadStep',{step:input.value});
};
$('resetPilotTrim').onclick=()=>send('resetPilotTrim');
$('xyToggle').onclick=()=>send('xyAssist',{enabled:data.xy[0]?'0':'1'});
$('guideStart').onclick=()=>{
  if(confirm('Teste de 10 s, sem hélices. Marque 30 cm à direita e olhe o drone por trás. O teste substitui o CSV anterior e bloqueia os motores até reiniciar. Iniciar?'))send('imuTrial');
};
$('guideDownload').onclick=()=>$('downloadTrial').click();
$('verticalPidApply').onclick=()=>{
  const fields=['verticalKp','verticalKi','verticalKd'].map(id=>$(id));
  if(fields.every(input=>input.reportValidity())){
    const [kp,ki,kd]=fields.map(input=>input.value);
    send('verticalPid',{kp,ki,kd});
  }
};
$('verticalAssistToggle').onclick=()=>{
  const enabled=$('verticalAssistToggle').getAttribute('aria-pressed')==='true';
  send('verticalAssist',{enabled:enabled?'0':'1'});
};
for(const [i,axis] of correctionAxes.entries()){
  $('correction'+axis).onclick=()=>send('axisCorrection',{axis:axis.toLowerCase(),enabled:data.corrections[i]?'0':'1'});
}
$('saveGround').onclick=()=>send('reference',{reference:'save'});
$('useGround').onclick=()=>send('reference',{reference:'use'});
$('captureGroundPose').onclick=()=>send('groundPose',{pose:data.groundTurnPending?'2':'1'});
$('cancelGroundPose').onclick=()=>send('groundPose',{pose:'cancel'});
$('accelOffsets').oninput=()=>{offsetsDirty=true};
$('accelOffsets').onsubmit=event=>{
  event.preventDefault();
  if($('applyAccelOffsets').disabled)return;
  const [x,y,z]=offsetFields.map(id=>gainText($(id)));
  if(![x,y,z].every(isFiniteSetting)){
    message('Preencha X, Y e Z com números finitos em contagens.',true,'accelOffsets');
    return;
  }
  send('accelOffsets',{x,y,z});
};
$('angleTrim').oninput=()=>{angleTrimDirty=true;buttonState()};
$('angleTrim').onsubmit=event=>{
  event.preventDefault();
  if($('applyAngleTrim').disabled)return;
  const roll=gainText($('trimRoll')), pitch=gainText($('trimPitch'));
  if(![roll,pitch].every(isFiniteSetting)){
    message('Digite correções numéricas finitas em graus.',true,'angleTrim');
    return;
  }
  send('angleTrim',{roll,pitch});
};
$('stop').onclick=()=>send('stop');
$('mahony').onclick=()=>send('estimator',{source:'mahony'});
$('complementary').onclick=()=>send('estimator',{source:'complementary'});
$('filterTuning').oninput=()=>{filterDirty=true;buttonState()};
$('filterTuning').onsubmit=event=>{
  event.preventDefault();
  if($('applyFilters').disabled)return;
  const kp=gainText($('mahonyKp')), alpha=gainText($('complementaryAlpha'));
  if(![kp,alpha].every(isFiniteSetting)){
    message('Digite números finitos para Kp e alpha.',true,'estimatorTuning');
    return;
  }
  send('estimatorTuning',{kp,alpha});
};
$('downloadTrial').onclick=async()=>{
  if($('downloadTrial').disabled)return;
  const {id,count}=data.trial;
  const status=$('downloadStatus');
  downloading=true;status.hidden=false;status.textContent='Baixando registro do ensaio.';buttonState();
  try{
    let offset=0;
    const pages=[];
    while(offset<count){
      const res=await fetch('/api/ensaio?'+new URLSearchParams({id,offset}),
                            {cache:'no-store',signal:AbortSignal.timeout(1500)});
      if(!res.ok)throw Error(await res.text());
      const next=Number(res.headers.get('X-Drort-Next'));
      if(Number(res.headers.get('X-Drort-Trial'))!==id||!Number.isInteger(next)||next<=offset||next>count){
        throw Error('O registro mudou durante o download.');
      }
      pages.push(await res.text());
      offset=next;
    }
    const url=URL.createObjectURL(new Blob(pages,{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');
    link.href=url;
    link.download='drort-ensaio-'+id+'-'+Date.now()+'.csv';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    status.textContent='CSV baixado.';
  }catch(e){status.textContent='Falha no download: '+e.message}
  finally{downloading=false;buttonState()}
};
$('pid').onsubmit=e=>{
  e.preventDefault();
  if($('apply').disabled)return;
  const values={};
  for(const [index,key] of gainKeys.entries()){
    const input=field(key), text=gainText(input);
    if(!isFiniteSetting(text)){
      const axis=index<4?'Roll':index<8?'Pitch':'Yaw';
      const gainLabel=gainLabels[index<8?index%4:index-7];
      message(axis+' · '+gainLabel+'. Digite um número finito.',true,'gains');
      input.focus();
      return;
    }
    values[key]=text;
  }
  return send('gains',values);
};
window.addEventListener('resize',draw);poll();
</script></body></html>
)DRORT";
