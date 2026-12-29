#pragma once
#include "LogEnsaio.h"

// Contadores por intervalo de CSV. As medias usam o dt de cada ciclo da IMU.
// Apenas os contadores e as medias passam pela janela, nunca o PID.
struct HoverAccumulator {
  float sx, sy, sz, seconds, rr2, rp2;
  int8_t lastRollSign, lastPitchSign;
  HoverLog log;

  static void reversal(float rate, int8_t &last, uint8_t &count) {
    const int8_t sign = rate > 20.0f ? 1 : rate < -20.0f ? -1 : 0;
    if (!sign) return;
    if (last && sign != last) ++count;
    last = sign;
  }

  void add(float dt, float x, float y, float z, float rateR, float rateP,
           bool limited, bool rejected, bool neutral, bool active, uint8_t inhibit,
           const float (&motors)[4], float collective, float delivered) {
    if (log.n == 255 || !isfinite(x) || !isfinite(y) || !isfinite(z) ||
        !isfinite(rateR) || !isfinite(rateP) || !isfinite(dt) || dt <= 0) return;
    sx += x * dt; sy += y * dt; sz += z * dt;
    rr2 += rateR * rateR * dt; rp2 += rateP * rateP * dt;
    seconds += dt;
    ++log.n;
    log.limited += limited;
    log.rejected += rejected;
    log.neutral += neutral;
    log.active += active;
    log.inhibit |= inhibit;
    reversal(rateR, lastRollSign, log.reversalsR);
    reversal(rateP, lastPitchSign, log.reversalsP);
    float lo = motors[0], hi = lo;
    for (int i = 1; i < 4; ++i) {
      lo = fminf(lo, motors[i]);
      hi = fmaxf(hi, motors[i]);
    }
    log.spread = uint8_t(fminf(255.0f, fmaxf(log.spread, hi - lo)) + 0.5f);
    log.loss = uint8_t(fminf(255.0f, fmaxf(log.loss, collective - delivered)) + 0.5f);
  }

  static int16_t scaled(float v, float scale) {
    return int16_t(lroundf(fmaxf(-32768.0f, fminf(32767.0f, v * scale))));
  }
  HoverLog take(float filtered, float velocity, float request, float manual) {
    HoverLog out = log;
    if (seconds > 0) {
      out.axMm = scaled(sx / seconds, 1000);
      out.ayMm = scaled(sy / seconds, 1000);
      out.azMm = scaled(sz / seconds, 1000);
      out.rmsRollTenths = uint16_t(lroundf(10 * sqrtf(rr2 / seconds)));
      out.rmsPitchTenths = uint16_t(lroundf(10 * sqrtf(rp2 / seconds)));
    }
    out.filteredCms2 = scaled(filtered, 100);
    out.velocityCms = scaled(velocity, 100);
    out.requestTenths = scaled(request, 10);
    out.manualTenths = scaled(manual, 10);
    sx = sy = sz = seconds = rr2 = rp2 = 0;
    log = {};
    return out;
  }
};

// Uma saturacao bloqueia a assistencia ate dez ciclos validos consecutivos.
// As variaveis do arquivo CSV nao influenciam o tempo de recuperacao.
struct HoverClipGuard {
  uint8_t remaining;
  bool update(bool clipped, bool trusted) {
    if (clipped) remaining = 10;
    else if (remaining) {
      if (trusted) --remaining;
      else remaining = 10;
    }
    return remaining != 0;
  }
};
