#pragma once

#include <freertos/FreeRTOS.h>
#include <freertos/portmacro.h>
#include <stdint.h>
#include <math.h>
#include <string.h>

constexpr uint16_t BENCH_LOG_CAPACITY = 120;
constexpr uint16_t BENCH_LOG_FAST_PERIOD_MS = 100;
constexpr uint16_t BENCH_LOG_FAST_WINDOW_MS = 10000;
constexpr uint16_t BENCH_LOG_MEDIUM_PERIOD_MS = 100;
constexpr uint16_t BENCH_LOG_MEDIUM_WINDOW_END_MS = 11000;
constexpr uint16_t BENCH_LOG_SLOW_PERIOD_MS = 450;
constexpr uint16_t BENCH_LOG_RATE_STEP_PERIOD_MS = 50;
constexpr uint16_t BENCH_LOG_RATE_LEVEL_PERIOD_MS = 200;
constexpr float RATE_TEST_ENTRY_TILT_DEG = 1.5f;
constexpr uint16_t BENCH_LOG_PAGE_SIZE = 6;

inline uint16_t benchLogPeriodMs(uint32_t elapsedMs) {
  if (elapsedMs < BENCH_LOG_FAST_WINDOW_MS) return BENCH_LOG_FAST_PERIOD_MS;
  if (elapsedMs < BENCH_LOG_MEDIUM_WINDOW_END_MS) return BENCH_LOG_MEDIUM_PERIOD_MS;
  return BENCH_LOG_SLOW_PERIOD_MS;
}

struct HoverInfo {
  float restG, mahonyKp, kpZ, kiZ, kdZ, trimRoll, trimPitch;
  uint8_t imuId;
  bool enabled, handTest, xyEnabled;
};

struct HoverLog {
  int16_t axMm, ayMm, azMm, filteredCms2, velocityCms, requestTenths, manualTenths;
  uint16_t rmsRollTenths, rmsPitchTenths;
  uint8_t n, limited, rejected, neutral, active, inhibit, reversalsR, reversalsP, spread, loss;
};
static_assert(sizeof(HoverLog) == 28, "Layout do diagnostico");

struct BenchLogSample {
  uint32_t ms;
  uint16_t dtUs;
  int16_t roll, pitch, tilt;
  int16_t targetRoll, rateRoll, targetPitch, ratePitch;
  int16_t yaw, yawHold, targetYaw, rateYaw;
  int16_t pRoll, iRoll, dRoll, pPitch, iPitch, dPitch;
  int16_t mixRoll, mixPitch, mixYaw;
  uint16_t base, motors[4], accel;
  uint8_t limited : 1;
  uint8_t accelRejected : 1;
  uint8_t accelMagnitudeRejected : 1;
  uint8_t benchImuPowerLimited : 1;
  uint8_t accelClip : 1;
  uint8_t gyroClip : 1;
  uint8_t verticalAssistHighBits : 2;
  uint8_t verticalAssistLowByte;
  // Registra a correcao em passos de 0,5 PWM sem aumentar a memoria do log.
  void setVerticalAssistPWM(float pwm) {
    const uint16_t encoded = static_cast<uint16_t>(lroundf(pwm * 2.0f) + 512);
    verticalAssistHighBits = encoded >> 8;
    verticalAssistLowByte = encoded & 0xFF;
  }
  int verticalAssistTenths() const {
    const int encoded = (int(verticalAssistHighBits) << 8) | verticalAssistLowByte;
    return (encoded - 512) * 5;
  }
  int16_t stickYaw, stickThrottle, stickRoll, stickPitch;
  int16_t angleTargetRoll, angleTargetPitch;
  int8_t vxCms, vyCms, brakeRCdeg, brakePCdeg;
  HoverLog hover;
};

struct BenchLogInfo {
  uint32_t id, bootMs, durationMs, settledMs;
  uint16_t count;
  uint8_t mode;
  bool active, full, fromWeb, flightProfile;
  float gains[11];
  float targetScale, vectorRateLimit;
  char stopReason[96];
  HoverInfo hover;
};

static BenchLogSample benchLog[BENCH_LOG_CAPACITY];
static_assert(sizeof(benchLog) <= 12480, "Bench log exceeds the static DRAM budget");
static BenchLogInfo benchLogInfo{};
static portMUX_TYPE benchLogLock = portMUX_INITIALIZER_UNLOCKED;

inline void beginBenchLog(uint32_t bootMs, uint8_t mode, bool fromWeb, bool flightProfile, const float (&gains)[11],
                          float targetScale, float vectorRateLimit, const HoverInfo &hover) {
  portENTER_CRITICAL(&benchLogLock);
  const uint32_t id = benchLogInfo.id + 1;
  benchLogInfo = {};
  benchLogInfo.id = id ? id : 1;
  benchLogInfo.bootMs = bootMs;
  benchLogInfo.active = true;
  benchLogInfo.mode = mode;
  benchLogInfo.fromWeb = fromWeb;
  benchLogInfo.flightProfile = flightProfile;
  memcpy(benchLogInfo.gains, gains, sizeof(gains));
  benchLogInfo.targetScale = targetScale;
  benchLogInfo.vectorRateLimit = vectorRateLimit;
  benchLogInfo.hover = hover;
  portEXIT_CRITICAL(&benchLogLock);
}

inline void appendBenchLog(const BenchLogSample &sample) {
  portENTER_CRITICAL(&benchLogLock);
  if (benchLogInfo.count < BENCH_LOG_CAPACITY) {
    benchLog[benchLogInfo.count++] = sample;
    benchLogInfo.full = benchLogInfo.count == BENCH_LOG_CAPACITY;
  }
  portEXIT_CRITICAL(&benchLogLock);
}

inline void finishBenchLog(uint32_t durationMs, uint32_t settledMs, const char (&reason)[96]) {
  portENTER_CRITICAL(&benchLogLock);
  benchLogInfo.active = false;
  benchLogInfo.durationMs = durationMs;
  benchLogInfo.settledMs = settledMs;
  memcpy(benchLogInfo.stopReason, reason, sizeof(reason));
  portEXIT_CRITICAL(&benchLogLock);
}

inline BenchLogInfo readBenchLogInfo() {
  portENTER_CRITICAL(&benchLogLock);
  const BenchLogInfo info = benchLogInfo;
  portEXIT_CRITICAL(&benchLogLock);
  return info;
}

inline uint16_t readBenchLogPage(uint32_t id, uint16_t offset, BenchLogInfo &info,
                                 BenchLogSample (&rows)[BENCH_LOG_PAGE_SIZE]) {
  portENTER_CRITICAL(&benchLogLock);
  info = benchLogInfo;
  uint16_t count = 0;
  if ((id == 0 || id == info.id) && offset < info.count) {
    count = info.count - offset;
    if (count > BENCH_LOG_PAGE_SIZE) count = BENCH_LOG_PAGE_SIZE;
    memcpy(rows, benchLog + offset, count * sizeof(BenchLogSample));
  }
  portEXIT_CRITICAL(&benchLogLock);
  return count;
}
