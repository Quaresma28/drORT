#pragma once
#include "MahonyIMU.h"

// Amortece variacoes recentes da velocidade. Nao estima posicao absoluta.
// O observador auxiliar nao muda o Mahony que nivela o drone.
class FreioXY {
  MahonyIMU observer;
  bool ready = false;
  float ax = 0, ay = 0, vx = 0, vy = 0;
  float biasX = 0, biasY = 0;
  float peakX = 0, peakY = 0, age = 0, quietTime = 0;
  float onsetTime = 0, onsetX = 0, onsetY = 0;
  bool settling = false;
 public:
  float rollDeg = 0, pitchDeg = 0, bodyX = 0, bodyY = 0;
  bool active = false;

  void reset() {
    ready = active = false;
    onsetTime = onsetX = onsetY = 0;
    settling = false;
    biasX = biasY = peakX = peakY = age = quietTime = 0;
    ax = ay = vx = vy = bodyX = bodyY = rollDeg = pitchDeg = 0;
  }

  // base corresponde ao inicio deste ciclo. O giro entra em graus/s nos
  // eixos do sensor, antes da transformacao para eixos da aeronave.
  void update(const MahonyIMU &base, bool valid, bool neutral, float dt,
              float gx, float gy, float gz, float x, float y, float z, float restG) {
    if (!valid || !isfinite(dt) || dt < 0.001f || dt > 0.020f ||
        !isfinite(restG) || restG < 0.5f || !isfinite(x+y+z+gx+gy+gz)) {
      reset();
      return;
    }
    if (!ready) {
      observer = base;
      observer.setProportionalGain(0.20f);
      ready = true;
    }
    MahonyAttitude unused;
    if (!observer.update(gx, gy, gz, x, y, z, true, dt, unused) ||
        !observer.gravityMatches(x, y, z, sqrtf(x*x+y*y+z*z), 0.9781476f)) {
      reset();
      return;
    }
    float wx, wy;
    observer.projectHorizontal(x, y, z, wx, wy);
    const float k = dt / (0.085f + dt);
    const float scale = 9.80665f / restG;
    ax += k * (wx * scale - ax);
    ay += k * (wy * scale - ay);
    // Corrige somente a componente lenta no plano horizontal, em m/s².
    // O vies fica congelado durante o impulso. Nao usa a distancia da
    // mesa nem assume que aceleracao zero significa velocidade zero.
    const float dx = ax - biasX, dy = ay - biasY;
    const float accel2 = dx*dx + dy*dy;
    constexpr float trigger = 0.12f;
    constexpr float quiet = 0.020f;
    // Guarda o inicio de um impulso suave sem aplicar comando antes de
    // confirmar persistencia. Um impulso forte continua passando de imediato.
    constexpr float soft = 0.075f;
    const float raw2 = ax*ax + ay*ay;
    const bool strong = accel2 >= trigger*trigger && raw2 >= trigger*trigger;
    const bool candidate = age == 0 && !settling && accel2 >= soft*soft &&
        raw2 >= soft*soft && dx*ax + dy*ay > 0.0f;
    if (!candidate || dx*onsetX + dy*onsetY < 0.0f) {
      onsetTime = onsetX = onsetY = 0;
    }
    const bool start = candidate && (strong || onsetTime >= 0.080f);
    if (candidate && !start) {
      onsetTime += dt;
      onsetX += dx*dt;
      onsetY += dy*dt;
    }
    // O vies sozinho nao pode disparar o freio. Confirma o impulso
    // com a aceleracao horizontal antes e depois da compensacao.
    if (age == 0 && !start) {
      // Evita aprender o comeco do movimento durante o atraso do passa-baixa.
      const float learn = !candidate && (settling || (wx*wx+wy*wy)*scale*scale < trigger*trigger)
          ? dt / (0.50f + dt) : 0.0f;
      const float magnitude = sqrtf(ax*ax + ay*ay);
      const float clip = magnitude > 0.20f ? 0.20f/magnitude : 1.0f;
      biasX += learn * (clip*ax - biasX);
      biasY += learn * (clip*ay - biasY);
      // A desaceleracao pode continuar depois que o impulso se anulou.
      // Exige um intervalo calmo antes de aceitar um novo impulso.
      if (settling) {
        quietTime = accel2 < 0.06f*0.06f && raw2 < 0.06f*0.06f ? quietTime + dt : 0.0f;
        if (quietTime >= 0.40f) settling = false;
      }
    } else {
      if (start) {
        vx = onsetX;
        vy = onsetY;
        onsetTime = onsetX = onsetY = 0;
      }
      age += dt;
      const float decay = 0.85f / (0.85f + dt);
      vx = decay * (vx + dx * dt);
      vy = decay * (vy + dy * dt);
      const float v2 = vx*vx + vy*vy;
      const float peak2 = peakX*peakX + peakY*peakY;
      const float along = vx*peakX + vy*peakY;
      // O fim de uma frenagem nao deve provocar uma correcao invertida.
      // Limita a duracao quando a IMU perde a referencia de velocidade.
      if (age >= 1.50f || (peak2 > quiet*quiet && along <= 0.0f) ||
          (age > 0.15f && v2 < quiet*quiet && accel2 < soft*soft)) {
        vx = vy = peakX = peakY = age = quietTime = 0;
        settling = peak2 > quiet*quiet;
      } else if (v2 > peak2) {
        peakX = vx;
        peakY = vy;
      }
    }
    // Volta aos eixos do drone, inclusive quando o rumo mudou.
    observer.horizontalToBody(vx, vy, bodyX, bodyY);
    const float speed = sqrtf(bodyX*bodyX + bodyY*bodyY);
    if (!isfinite(speed)) { reset(); return; }
    active = neutral;
    if (!neutral) {
      rollDeg = pitchDeg = 0;
      return;
    }
    // Eixo X positivo aponta para a esquerda e Y para tras. Um impulso
    // para a direita (X negativo) pede roll positivo para frear.
    // Zona morta por eixo: um pequeno erro ortogonal nao recebe todo
    // o ganho quando o outro eixo se move rapido. Limite vetorial comum.
    const float rollCmd = -5.8f * (bodyX - fmaxf(-0.022f, fminf(bodyX, 0.022f)));
    const float pitchCmd = -6.6f * (bodyY - fmaxf(-0.020f, fminf(bodyY, 0.020f)));
    const float norm = sqrtf(rollCmd*rollCmd + pitchCmd*pitchCmd);
    const float limit = norm > 1.20f ? 1.20f/norm : 1.0f;
    const float dr = limit*rollCmd - rollDeg, dp = limit*pitchCmd - pitchDeg;
    const float step = sqrtf(dr*dr + dp*dp);
    const float blend = step > 3.0f*dt ? 3.0f*dt/step : 1.0f;
    rollDeg += dr*blend;
    pitchDeg += dp*blend;
  }
};

