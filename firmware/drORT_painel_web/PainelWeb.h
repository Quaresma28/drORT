#pragma once

#include <WiFi.h>
#include <WebServer.h>
#include <esp_system.h>
#include <freertos/FreeRTOS.h>
#include <freertos/queue.h>
#include <freertos/task.h>
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <stddef.h>
#include "WifiConfig.h"
#include "PaginaGzip.h"
#include "LogEnsaio.h"

struct WebGains {
  float angleR, kpR, kiR, kdR, angleP, kpP, kiP, kdP;
  float kpY, kiY, kdY;
};

constexpr float DEFAULT_YAW_KP = 0.35f;
constexpr float DEFAULT_YAW_KI = 0.18f;
constexpr float DEFAULT_YAW_KD = 0.0f;
using LegacyWebGains = float[8];
static_assert(sizeof(WebGains) == 11 * sizeof(float) &&
              offsetof(WebGains, kpY) == sizeof(LegacyWebGains), "Layout dos ganhos na flash");

inline bool webGainsValid(const WebGains &g) {
  return isfinite(g.angleR) && isfinite(g.angleP) && isfinite(g.kpR) && isfinite(g.kpP) &&
         isfinite(g.kiR) && isfinite(g.kiP) && isfinite(g.kdR) && isfinite(g.kdP) &&
         isfinite(g.kpY) && isfinite(g.kiY) && isfinite(g.kdY);
}

inline bool webEstimatorTuningValid(float mahonyKp, float alpha) {
  return isfinite(mahonyKp) && isfinite(alpha);
}

inline bool webAccelOffsetsValid(const float (&offsets)[3]) {
  for (float value : offsets) {
    if (!isfinite(value)) return false;
  }
  return true;
}

enum class BenchPulseMode : uint8_t { Normal, Recovery, Pilot, RatePositive, RateNegative };
inline bool isRateTest(BenchPulseMode mode) {
  return mode == BenchPulseMode::RatePositive || mode == BenchPulseMode::RateNegative;
}
enum class ReferenceAction : uint8_t { RecalibrateGyro, SaveGround };

struct VerticalPidGains {
  float kp, ki, kd;
};

inline bool validVerticalPidGains(const VerticalPidGains &gains) {
  return isfinite(gains.kp) && gains.kp >= 0.0f && gains.kp <= 20.0f &&
         isfinite(gains.ki) && gains.ki >= 0.0f && gains.ki <= 10.0f &&
         isfinite(gains.kd) && gains.kd >= 0.0f && gains.kd <= 2.0f;
}

struct WebSample {
  uint32_t sequence, timeMs, intervalUs, maxIntervalUs, maxWorkUs, missed, imuErrors, ackId;
  uint16_t sampleHz;
  uint8_t imuId, padBattery;
  bool padConnected, webPiloting;
  int8_t controlCore, webCore;
  esp_reset_reason_t resetReason;
  bool calibrated, ready, armed, running, webPulse;
  bool useMahony, mahonyValid, recovering;
  bool groundSaved, groundActive, piloting, flightProfile;
  bool correctionsEnabled[3];
  bool groundTurnPending;
  float verticalAcceleration, verticalAssist, verticalRequested, verticalSpeedEstimate;
  bool verticalAssistEnabled;
  bool xyEnabled, xyActive;
  float xyRoll, xyPitch;
  int32_t guideMs;
  VerticalPidGains verticalPid;
  float pilotRoll, pilotPitch, pilotYawRate, throttle;
  float pilotRollTrim, pilotPitchTrim, pilotDpadStep;
  uint8_t pilotTrimStorage;
  float roll, pitch, yaw, yawRate, motors[4];
  float tilt, levelingRoll, levelingPitch, motorBase;
  float rateTargetRoll, rateTargetPitch, rateMeasuredRoll, rateMeasuredPitch;
  uint32_t recoverySettledMs, lastRecoverySettledMs;
  uint32_t trialId;
  uint16_t trialCount;
  bool trialActive, trialFull;
  float mahony[3], complementary[3];
  float mahonyKp, complementaryAlpha;
  float accelOffsets[3];
  float trimRoll, trimPitch;
  int16_t raw[6];
  WebGains gains;
  bool gainsSaved;
  char ack[64];
  uint32_t stopMs;
  uint32_t referenceVersion, pulseCount, pulseMissed;
  uint16_t pulseLimited;
  bool pulseHasReadings, startReady[4];
  BenchPulseMode pulseMode;
  float pulseStartRoll, pulseStartPitch, pulsePwm[3][4];
  float pulsePeakRoll, pulsePeakPitch, pulseStopRoll, pulseStopPitch;
  char stopReason[96], benchStatus[96];
};

inline bool validPilotDpadStep(float step) {
  return isfinite(step) && step >= 0.5f && step <= 10.0f && step * 2.0f == roundf(step * 2.0f);
}

enum class WebAction : uint8_t { PilotWeb, Gains, Estimator, Reference, EstimatorTuning, AccelOffsets, AngleTrim, AxisCorrection, GroundPose, VerticalAssist, VerticalPid, ResetPilotTrim, PilotDpadStep, XyAssist, ImuTrial };
struct WebRequest {
  uint32_t id, timeMs;
  WebAction action;
  ReferenceAction referenceAction;
  WebGains gains;
  float mahonyKp, complementaryAlpha;
  float accelOffsets[3];
  float trimRoll, trimPitch;
  VerticalPidGains verticalPid;
  float pilotDpadStep;
  bool useMahony, correctionEnabled;
  uint8_t correctionAxis;
  uint8_t groundPose;
};

struct WebAxes { uint32_t timeMs; int16_t axes[4]; };

// Cada fila tem um produtor por operacao. A tarefa de controle nunca espera.
static QueueHandle_t webSamples = nullptr;
static QueueHandle_t webRequests = nullptr;
static QueueHandle_t webStops = nullptr;
static QueueHandle_t webAxes = nullptr;
static QueueHandle_t webHeartbeats = nullptr;
static TaskHandle_t webTaskHandle = nullptr;
static uint32_t httpNextId = 0;

inline void printPanelAddress(const IPAddress &ip) {
  Serial.println(ip);
}

inline void requestPanelAddress() {
  if (webTaskHandle) xTaskNotifyGive(webTaskHandle);
}

inline const char *webResetLabel(esp_reset_reason_t reason) {
  switch (reason) {
    case ESP_RST_BROWNOUT: return "Brownout (queda de tensao)";
    case ESP_RST_POWERON: return "Energizacao";
    case ESP_RST_EXT: return "Reset externo";
    case ESP_RST_SW: return "Reset por software";
    case ESP_RST_PANIC: return "Falha do firmware";
    case ESP_RST_INT_WDT:
    case ESP_RST_TASK_WDT:
    case ESP_RST_WDT: return "Watchdog";
    default: return "Outra causa";
  }
}

inline bool webParseGain(WebServer &server, const char *name, float &value) {
  String input = server.arg(name);
  if (input.length() == 0) return false;
  char *end = nullptr;
  const char *begin = input.c_str();
  const float parsed = strtof(begin, &end);
  if (end == begin || *end != '\0' || !isfinite(parsed)) return false;
  value = parsed;
  return true;
}

inline void webSendAck(WebServer &server, uint32_t id) {
  char body[44];
  snprintf(body, sizeof(body), "{\"id\":%lu}", static_cast<unsigned long>(id));
  server.send(202, "application/json", body);
}

inline void sendBenchLogPage(WebServer &server) {
  const unsigned long id = strtoul(server.arg("id").c_str(), nullptr, 10);
  const long offsetArg = server.arg("offset").toInt();
  if (offsetArg < 0 || offsetArg > BENCH_LOG_CAPACITY) {
    server.send(400, "text/plain", "Posicao invalida no ensaio");
    return;
  }
  const uint16_t offset = static_cast<uint16_t>(offsetArg);
  BenchLogInfo info{};
  BenchLogSample rows[BENCH_LOG_PAGE_SIZE];
  const uint16_t count = readBenchLogPage(static_cast<uint32_t>(id), offset, info, rows);
  if (!info.id || (id && id != info.id)) {
    server.send(404, "text/plain", "Ensaio indisponivel");
    return;
  }

  String csv;
  if (!csv.reserve(4400)) {
    server.send(503, "text/plain", "Memoria indisponivel");
    return;
  }
  if (offset == 0) {
    const auto mode = static_cast<BenchPulseMode>(info.mode);
    const char *modeLabel = "referencia";
    switch (mode) {
      case BenchPulseMode::Recovery: modeLabel = "retorno"; break;
      case BenchPulseMode::Pilot: modeLabel = "pilotado"; break;
      case BenchPulseMode::RatePositive: modeLabel = "taxa-roll-positivo-pitch-negativo"; break;
      case BenchPulseMode::RateNegative: modeLabel = "taxa-roll-negativo-pitch-positivo"; break;
      default: break;
    }
    char metadata[720];
    snprintf(metadata, sizeof(metadata),
        "#drort_ensaio_v1,%lu\n#modo,%s\n#perfil,%s\n#origem,%s\n#inicio_ms_desde_boot,%lu\n"
        "#estado,%s\n#duracao_ms,%lu\n#estabilizou_ms,%lu\n#buffer_cheio,%d\n#parada,%s\n"
        "#janela_rapida_ms,%u\n#periodo_rapido_ms,%u\n"
        "#fim_janela_intermediaria_ms,%u\n#periodo_intermediario_ms,%u\n#periodo_lento_ms,%u\n"
        "#fator_taxa_alvo,%.3g\n#limite_taxa_conjunta_dps,%.3g\n"
        "#ganhos_roll,%.9g,%.9g,%.9g,%.9g\n#ganhos_pitch,%.9g,%.9g,%.9g,%.9g\n#ganhos_yaw,%.9g,%.9g,%.9g\n",
        (unsigned long)info.id, info.hover.handTest ? "imu_sem_motores" : modeLabel,
        info.flightProfile ? "voo" : "bancada",
        info.hover.handTest ? "serial" : (info.fromWeb ? "painel" : "ps4"), (unsigned long)info.bootMs,
        info.active ? "ativo" : "encerrado", (unsigned long)info.durationMs,
        (unsigned long)info.settledMs, info.full, info.stopReason,
        unsigned(BENCH_LOG_FAST_WINDOW_MS), unsigned(BENCH_LOG_FAST_PERIOD_MS),
        unsigned(BENCH_LOG_MEDIUM_WINDOW_END_MS), unsigned(BENCH_LOG_MEDIUM_PERIOD_MS),
        unsigned(BENCH_LOG_SLOW_PERIOD_MS),
        info.targetScale, info.vectorRateLimit,
        info.gains[0], info.gains[1], info.gains[2], info.gains[3],
        info.gains[4], info.gains[5], info.gains[6], info.gains[7],
        info.gains[8], info.gains[9], info.gains[10]);
    csv += metadata;
    const HoverInfo &h = info.hover;
    char params[320];
    snprintf(params, sizeof(params),
             "#hover_diag_v1,1\n#imu_id,0x%02X\n#repouso_g,%.8g\n#mahony_kp,%.8g\n"
             "#assistencia_z,%d\n#ganhos_z,%.8g,%.8g,%.8g\n#trim_ps4_inicio_deg,%.4g,%.4g\n",
             unsigned(h.imuId), h.restG, h.mahonyKp, int(h.enabled), h.kpZ, h.kiZ, h.kdZ, h.trimRoll, h.trimPitch);
    csv += params;
    csv += h.handTest ? "#freio_xy,simulado\n" : (h.xyEnabled ? "#freio_xy,ligado\n" : "#freio_xy,desligado\n");
    csv += "#convencao_pitch,positivo_nariz_para_cima\n";
    if (isRateTest(mode)) {
      char schedule[120];
      snprintf(schedule, sizeof(schedule),
          "#periodo_nivelamento_ms,%u\n#periodo_pulso_taxa_ms,%u\n#inclinacao_disparo_taxa_deg,%.2f\n",
          unsigned(BENCH_LOG_RATE_LEVEL_PERIOD_MS), unsigned(BENCH_LOG_RATE_STEP_PERIOD_MS),
          RATE_TEST_ENTRY_TILT_DEG);
      csv += schedule;
    }
    csv += "ms,dt_us,roll_cdeg,pitch_cdeg,tilt_cdeg,target_r_cdps,rate_r_cdps,target_p_cdps,rate_p_cdps,"
           "p_r_dpwm,i_r_dpwm,d_r_dpwm,p_p_dpwm,i_p_dpwm,d_p_dpwm,mix_r_dpwm,mix_p_dpwm,"
           "base_dpwm,m1_dpwm,m2_dpwm,m3_dpwm,m4_dpwm,accel_mg,limitado,accel_rejeitado,"
           "yaw_cdeg,yaw_hold_cdeg,target_y_cdps,rate_y_cdps,mix_y_dpwm,"
           "stick_yaw,stick_throttle,stick_roll,stick_pitch,alvo_roll_cdeg,alvo_pitch_cdeg,"
           "accel_rejeitado_magnitude,imu_reduzindo_pwm,assist_vertical_dpwm,acc_clip,gyro_clip,"
           "ax_mundo_mms2,ay_mundo_mms2,az_mundo_mms2,az_filtrada_cms2,vz_recente_cms,"
           "pedido_z_dpwm,manual_dpwm,rms_roll_ddps,rms_pitch_ddps,n_ciclos,n_limite,n_rejeita,"
           "n_neutro,n_pid_z,bloqueio_z,inversoes_r,inversoes_p,amplitude_pwm,perda_base_pwm,"
           "vx_corpo_cms,vy_corpo_cms,freio_roll_cdeg,freio_pitch_cdeg\n";
  }
  for (uint16_t i = 0; i < count; ++i) {
    const BenchLogSample &s = rows[i];
    char line[480];
    const HoverLog &h = s.hover;
    snprintf(line, sizeof(line),
        "%lu,%u,%d,%d,%d,%d,%d,%d,%d,%d,%d,%d,%d,%d,%d,%d,%d,%u,%u,%u,%u,%u,%u,%d,%d,%d,%d,%d,%d,%d,"
        "%d,%d,%d,%d,%d,%d,%d,%d,%d,%d,%d,"
        "%d,%d,%d,%d,%d,%d,%d,%u,%u,%u,%u,%u,%u,%u,%u,%u,%u,%u,%u,%d,%d,%d,%d\n",
        (unsigned long)s.ms, unsigned(s.dtUs), s.roll, s.pitch, s.tilt,
        s.targetRoll, s.rateRoll, s.targetPitch, s.ratePitch,
        s.pRoll, s.iRoll, s.dRoll, s.pPitch, s.iPitch, s.dPitch, s.mixRoll, s.mixPitch,
        unsigned(s.base), unsigned(s.motors[0]), unsigned(s.motors[1]),
        unsigned(s.motors[2]), unsigned(s.motors[3]), unsigned(s.accel), s.limited, s.accelRejected,
        s.yaw, s.yawHold, s.targetYaw, s.rateYaw, s.mixYaw,
        s.stickYaw, s.stickThrottle, s.stickRoll, s.stickPitch, s.angleTargetRoll, s.angleTargetPitch,
        s.accelMagnitudeRejected, s.benchImuPowerLimited, s.verticalAssistTenths(), int(s.accelClip), int(s.gyroClip),
        h.axMm, h.ayMm, h.azMm, h.filteredCms2, h.velocityCms, h.requestTenths, h.manualTenths,
        unsigned(h.rmsRollTenths), unsigned(h.rmsPitchTenths), unsigned(h.n), unsigned(h.limited),
        unsigned(h.rejected), unsigned(h.neutral), unsigned(h.active), unsigned(h.inhibit),
        unsigned(h.reversalsR), unsigned(h.reversalsP), unsigned(h.spread), unsigned(h.loss),
        s.vxCms, s.vyCms, s.brakeRCdeg, s.brakePCdeg);
    csv += line;
  }
  server.sendHeader("Cache-Control", "no-store");
  server.sendHeader("X-Drort-Trial", String(info.id));
  server.sendHeader("X-Drort-Next", String(offset + count));
  server.sendHeader("X-Drort-Samples", String(info.count));
  server.send(200, "text/csv; charset=utf-8", csv);
}

inline void webTask(void *) {
  WebServer server(80);
  const char *headers[] = {"X-Drort-Session", "X-Drort-Open"};
  server.collectHeaders(headers, 2);
  char session[33]{};
  uint32_t lastSessionSeenMs = 0;
  constexpr uint32_t SESSION_IDLE_MS = 2500;
  auto authorized = [&]() {
    return session[0] != '\0' && server.header("X-Drort-Session") == session;
  };
  server.on("/", HTTP_GET, [&server]() {
    server.sendHeader("Cache-Control", "no-store");
    server.sendHeader("Content-Encoding", "gzip");
    server.send_P(200, PSTR("text/html; charset=utf-8"),
                  reinterpret_cast<PGM_P>(DRORT_PAGE_GZIP), sizeof(DRORT_PAGE_GZIP));
  });
  server.on("/api/ensaio", HTTP_GET, [&server]() { sendBenchLogPage(server); });
  server.on("/api/session", HTTP_POST, [&]() {
    if (server.header("X-Drort-Open") != "1") {
      server.send(403, "application/json", "{\"error\":\"Abra o painel do ESP32\"}");
      return;
    }
    const uint32_t now = millis();
    if (!authorized()) {
      WebSample state{};
      if (xQueuePeek(webSamples, &state, 0) != pdTRUE) {
        server.send(503, "application/json", "{\"error\":\"Aguardando o ESP32\"}");
        return;
      }
      if (state.armed || state.running ||
          (session[0] != '\0' && now - lastSessionSeenMs < SESSION_IDLE_MS)) {
        server.send(409, "application/json", "{\"error\":\"Comandos em uso em outro painel\"}");
        return;
      }
      snprintf(session, sizeof(session), "%08lx%08lx%08lx%08lx",
          (unsigned long)esp_random(), (unsigned long)esp_random(),
          (unsigned long)esp_random(), (unsigned long)esp_random());
    }
    lastSessionSeenMs = now;
    char body[64];
    snprintf(body, sizeof(body), "{\"session\":\"%s\"}", session);
    server.sendHeader("Cache-Control", "no-store");
    server.send(200, "application/json", body);
  });
  server.on("/api/live", HTTP_GET, [&server, &authorized, &lastSessionSeenMs]() {
    const bool unlocked = authorized();
    if (unlocked) {
      const uint32_t now = millis();
      lastSessionSeenMs = now;
      xQueueOverwrite(webHeartbeats, &now);
    }
    WebSample s{};
    if (xQueuePeek(webSamples, &s, 0) != pdTRUE) {
      server.send(503, "application/json", "{\"error\":\"Aguardando a IMU\"}");
      return;
    }
    char body[2624];
    const int length = snprintf(body, sizeof(body),
        "{\"seq\":%lu,\"ms\":%lu,\"r\":%.3f,\"p\":%.3f,\"y\":%.3f,\"yr\":%.3f,"
        "\"raw\":[%d,%d,%d,%d,%d,%d],\"m\":[%.2f,%.2f,%.2f,%.2f],"
        "\"accelOffsets\":[%.9g,%.9g,%.9g],"
        "\"angleTrim\":[%.9g,%.9g],"
        "\"groundTurnPending\":%d,\"verticalAcceleration\":%.3g,\"verticalAssist\":%.2f,\"verticalAssistEnabled\":%d,\"verticalPid\":[%.4g,%.4g,%.4g],\"verticalRequested\":%.2f,\"verticalSpeedEstimate\":%.2f,\"pilotTrim\":[%.1f,%.1f],\"pilotTrimStorage\":%u,\"pilotDpadStep\":%.1f,"
        "\"dt\":%lu,\"dtMax\":%lu,\"work\":%lu,\"hz\":%u,\"missed\":%lu,\"imuErrors\":%lu,"
        "\"controlCore\":%d,\"webCore\":%d,\"cal\":%d,\"ready\":%d,\"armed\":%d,\"run\":%d,\"webPulse\":%d,\"unlocked\":%d,"
        "\"padConnected\":%d,\"padBattery\":%u,\"webPiloting\":%d,"
        "\"useMahony\":%d,\"mahonyValid\":%d,\"mahony\":[%.3f,%.3f,%.3f],\"complementary\":[%.3f,%.3f,%.3f],"
        "\"mahonyKp\":%.9g,\"complementaryAlpha\":%.9g,"
        "\"xy\":[%d,%d,%.2f,%.2f],\"guideMs\":%ld,"
        "\"recovering\":%d,\"tilt\":%.3f,\"lev\":[%.3f,%.3f],\"base\":%.2f,"
        "\"boot\":\"%s\",\"rates\":[%.2f,%.2f,%.2f,%.2f],\"settledMs\":%lu,"
        "\"trial\":{\"id\":%lu,\"count\":%u,\"active\":%d,\"full\":%d},"
        "\"g\":[%.9g,%.9g,%.9g,%.9g,%.9g,%.9g,%.9g,%.9g,%.9g,%.9g,%.9g],\"gainsSaved\":%d,\"ackId\":%lu,\"ack\":\"%s\","
        "\"imuId\":%u,\"stopMs\":%lu,\"stopReason\":\"%s\",\"benchStatus\":\"%s\",\"ref\":%lu,"
        "\"groundSaved\":%d,\"groundActive\":%d,\"piloting\":%d,\"flightProfile\":%d,\"pilotTargets\":[%.2f,%.2f,%.2f],\"throttle\":%.3f,"
        "\"corrections\":[%d,%d,%d],"
        "\"startReady\":[%d,%d,%d,%d],\"pulse\":{\"count\":%lu,\"missed\":%lu,\"limited\":%u,\"readings\":%d,"
        "\"mode\":%u,\"settledMs\":%lu,\"startR\":%.3f,\"startP\":%.3f,\"peakR\":%.3f,\"peakP\":%.3f,\"stopR\":%.3f,\"stopP\":%.3f,"
        "\"pwm\":[[%.2f,%.2f,%.2f,%.2f],[%.2f,%.2f,%.2f,%.2f],[%.2f,%.2f,%.2f,%.2f]]}}",
        (unsigned long)s.sequence, (unsigned long)s.timeMs, s.roll, s.pitch, s.yaw, s.yawRate,
        s.raw[0], s.raw[1], s.raw[2], s.raw[3], s.raw[4], s.raw[5],
        s.motors[0], s.motors[1], s.motors[2], s.motors[3],
        s.accelOffsets[0], s.accelOffsets[1], s.accelOffsets[2],
        s.trimRoll, s.trimPitch,
        s.groundTurnPending, s.verticalAcceleration, s.verticalAssist, s.verticalAssistEnabled, s.verticalPid.kp, s.verticalPid.ki, s.verticalPid.kd, s.verticalRequested, s.verticalSpeedEstimate, s.pilotRollTrim, s.pilotPitchTrim, unsigned(s.pilotTrimStorage), s.pilotDpadStep,
        (unsigned long)s.intervalUs, (unsigned long)s.maxIntervalUs, (unsigned long)s.maxWorkUs,
        static_cast<unsigned>(s.sampleHz), (unsigned long)s.missed, (unsigned long)s.imuErrors,
        int(s.controlCore), int(s.webCore), s.calibrated, s.ready, s.armed, s.running, s.webPulse, unlocked,
        s.padConnected, unsigned(s.padBattery), s.webPiloting,
        s.useMahony, s.mahonyValid, s.mahony[0], s.mahony[1], s.mahony[2],
        s.complementary[0], s.complementary[1], s.complementary[2],
        s.mahonyKp, s.complementaryAlpha,
        s.xyEnabled, s.xyActive, s.xyRoll, s.xyPitch, long(s.guideMs),
        s.recovering, s.tilt, s.levelingRoll, s.levelingPitch, s.motorBase,
        webResetLabel(s.resetReason), s.rateTargetRoll, s.rateMeasuredRoll,
        s.rateTargetPitch, s.rateMeasuredPitch, (unsigned long)s.recoverySettledMs,
        (unsigned long)s.trialId, unsigned(s.trialCount), s.trialActive, s.trialFull,
        s.gains.angleR, s.gains.kpR, s.gains.kiR, s.gains.kdR, s.gains.angleP, s.gains.kpP, s.gains.kiP, s.gains.kdP,
        s.gains.kpY, s.gains.kiY, s.gains.kdY,
        s.gainsSaved, (unsigned long)s.ackId, s.ack, unsigned(s.imuId), (unsigned long)s.stopMs,
        s.stopReason, s.benchStatus, (unsigned long)s.referenceVersion,
        s.groundSaved, s.groundActive, s.piloting, s.flightProfile,
        s.pilotRoll, s.pilotPitch, s.pilotYawRate, s.throttle,
        s.correctionsEnabled[0], s.correctionsEnabled[1], s.correctionsEnabled[2],
        s.startReady[0], s.startReady[1], s.startReady[2], s.startReady[3],
        (unsigned long)s.pulseCount, (unsigned long)s.pulseMissed, unsigned(s.pulseLimited), s.pulseHasReadings,
        unsigned(s.pulseMode), (unsigned long)s.lastRecoverySettledMs, s.pulseStartRoll, s.pulseStartPitch,
        s.pulsePeakRoll, s.pulsePeakPitch, s.pulseStopRoll, s.pulseStopPitch,
        s.pulsePwm[0][0], s.pulsePwm[0][1], s.pulsePwm[0][2], s.pulsePwm[0][3],
        s.pulsePwm[1][0], s.pulsePwm[1][1], s.pulsePwm[1][2], s.pulsePwm[1][3],
        s.pulsePwm[2][0], s.pulsePwm[2][1], s.pulsePwm[2][2], s.pulsePwm[2][3]);
    if (length < 0 || size_t(length) >= sizeof(body)) {
      server.send(503, "application/json", "{\"error\":\"Telemetria excedeu o buffer\"}");
      return;
    }
    server.sendHeader("Cache-Control", "no-store");
    server.send(200, "application/json", body);
  });
  server.on("/api/control", HTTP_POST, [&server, &authorized]() {
    if (!authorized()) {
      server.send(403, "application/json", "{\"error\":\"Abra a sessao no painel\"}");
      return;
    }
    String op = server.arg("op");
    WebRequest req{};
    req.id = ++httpNextId;
    req.timeMs = millis();
    if (op == "stop") {
      xQueueOverwrite(webStops, &req.id);
      webSendAck(server, req.id);
      return;
    }
    if (op == "axes") {
      WebAxes input{req.timeMs, {}};
      const char *names[] = {"yaw", "throttle", "roll", "pitch"};
      for (unsigned i = 0; i < 4; ++i) {
        float axis;
        if (!webParseGain(server, names[i], axis) || fabsf(axis) > 1.0f) {
          server.send(400, "application/json", "{\"error\":\"Eixo invalido\"}");
          return;
        }
        input.axes[i] = static_cast<int16_t>(lroundf(axis * 512.0f));
      }
      xQueueOverwrite(webAxes, &input);
      server.send(204);
      return;
    }
    if (op == "webPilot") {
      req.action = WebAction::PilotWeb;
    } else if (op == "reference") {
      req.action = WebAction::Reference;
      const String reference = server.arg("reference");
      if (reference == "save") req.referenceAction = ReferenceAction::SaveGround;
      else if (reference == "use") req.referenceAction = ReferenceAction::RecalibrateGyro;
      else {
        server.send(400, "application/json", "{\"error\":\"Referencia desconhecida\"}");
        return;
      }
    } else if (op == "groundPose") {
      const String pose = server.arg("pose");
      if (pose != "1" && pose != "2" && pose != "cancel") {
        server.send(400, "application/json", "{\"error\":\"Escolha a etapa da calibracao\"}");
        return;
      }
      req.action = WebAction::GroundPose;
      req.groundPose = pose == "1" ? 1 : pose == "2" ? 2 : 0;
    } else if (op == "angleTrim") {
      req.action = WebAction::AngleTrim;
      if (!webParseGain(server, "roll", req.trimRoll) || !webParseGain(server, "pitch", req.trimPitch)) {
        server.send(400, "application/json", "{\"error\":\"Digite correcoes numericas finitas\"}");
        return;
      }
    } else if (op == "accelOffsets") {
      req.action = WebAction::AccelOffsets;
      if (!webParseGain(server, "x", req.accelOffsets[0]) ||
          !webParseGain(server, "y", req.accelOffsets[1]) ||
          !webParseGain(server, "z", req.accelOffsets[2]) || !webAccelOffsetsValid(req.accelOffsets)) {
        server.send(400, "application/json", "{\"error\":\"Digite offsets numericos finitos\"}");
        return;
      }
    } else if (op == "axisCorrection") {
      const String enabled = server.arg("enabled");
      const String axis = server.arg("axis");
      if ((enabled != "0" && enabled != "1") || (axis != "roll" && axis != "pitch" && axis != "yaw")) {
        server.send(400, "application/json", "{\"error\":\"Escolha um eixo e o estado da correcao\"}");
        return;
      }
      req.action = WebAction::AxisCorrection;
      req.correctionAxis = axis == "roll" ? 0 : axis == "pitch" ? 1 : 2;
      req.correctionEnabled = enabled == "1";
    } else if (op == "pilotDpadStep") {
      if (!webParseGain(server, "step", req.pilotDpadStep) || !validPilotDpadStep(req.pilotDpadStep)) {
        server.send(400, "application/json", "{\"error\":\"Use de 0,5 a 10 graus em incrementos de 0,5\"}");
        return;
      }
      req.action = WebAction::PilotDpadStep;
    } else if (op == "resetPilotTrim") {
      req.action = WebAction::ResetPilotTrim;
    } else if (op == "verticalPid") {
      if (!webParseGain(server, "kp", req.verticalPid.kp) ||
          !webParseGain(server, "ki", req.verticalPid.ki) ||
          !webParseGain(server, "kd", req.verticalPid.kd) ||
          !validVerticalPidGains(req.verticalPid)) {
        server.send(400, "application/json", "{\"error\":\"Ganhos verticais fora da faixa\"}");
        return;
      }
      req.action = WebAction::VerticalPid;
    } else if (op == "imuTrial") {
      req.action = WebAction::ImuTrial;
    } else if (op == "verticalAssist" || op == "xyAssist") {
      const String enabled = server.arg("enabled");
      if (enabled != "0" && enabled != "1") {
        server.send(400, "application/json", "{\"error\":\"Estado da assistencia invalido\"}");
        return;
      }
      req.action = op == "xyAssist" ? WebAction::XyAssist : WebAction::VerticalAssist;
      req.correctionEnabled = enabled == "1";
    } else if (op == "estimator") {
      const String source = server.arg("source");
      if (source != "mahony" && source != "complementary") {
        server.send(400, "application/json", "{\"error\":\"Filtro desconhecido\"}");
        return;
      }
      req.action = WebAction::Estimator;
      req.useMahony = source == "mahony";
    } else if (op == "estimatorTuning") {
      req.action = WebAction::EstimatorTuning;
      if (!webParseGain(server, "kp", req.mahonyKp) ||
          !webParseGain(server, "alpha", req.complementaryAlpha) ||
          !webEstimatorTuningValid(req.mahonyKp, req.complementaryAlpha)) {
        server.send(400, "application/json", "{\"error\":\"Digite ajustes de filtro numericos finitos\"}");
        return;
      }
    } else if (op == "gains") {
      req.action = WebAction::Gains;
      WebGains &g = req.gains;
      if (!webParseGain(server, "ar", g.angleR) ||
          !webParseGain(server, "pr", g.kpR) ||
          !webParseGain(server, "ir", g.kiR) ||
          !webParseGain(server, "dr", g.kdR) ||
          !webParseGain(server, "ap", g.angleP) ||
          !webParseGain(server, "pp", g.kpP) ||
          !webParseGain(server, "ip", g.kiP) ||
          !webParseGain(server, "dp", g.kdP) ||
          !webParseGain(server, "py", g.kpY) ||
          !webParseGain(server, "iy", g.kiY) ||
          !webParseGain(server, "dy", g.kdY) || !webGainsValid(g)) {
        server.send(400, "application/json", "{\"error\":\"Digite ganhos numericos finitos\"}");
        return;
      }
    } else {
      server.send(400, "application/json", "{\"error\":\"Comando desconhecido\"}");
      return;
    }
    if (xQueueSend(webRequests, &req, 0) != pdPASS) {
      server.send(503, "application/json", "{\"error\":\"Fila ocupada\"}");
      return;
    }
    webSendAck(server, req.id);
  });
  server.onNotFound([&server]() {
    server.send(404, "text/plain", "Pagina nao encontrada");
  });

  WiFi.persistent(false);
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(DRORT_WIFI_SSID, DRORT_WIFI_PASSWORD);
  bool serving = false;
  IPAddress announcedIp;
  for (;;) {
    const wl_status_t status = WiFi.status();
    const IPAddress ip = status == WL_CONNECTED ? WiFi.localIP() : IPAddress();
    const bool ipReady = static_cast<uint32_t>(ip) != 0;
    const bool requested = ulTaskNotifyTake(pdTRUE, 0) != 0;
    if (ipReady) {
      if (!serving) {
        serving = true;
        server.begin();
      }
      if (requested || !(ip == announcedIp)) printPanelAddress(ip);
      announcedIp = ip;
      server.handleClient();
    } else {
      if (serving) {
        serving = false;
        announcedIp = IPAddress();
        server.stop();
      }
    }
    vTaskDelay(pdMS_TO_TICKS(5) + 1);
  }
}

inline bool startWebPanel(int core) {
  webSamples = xQueueCreate(1, sizeof(WebSample));
  webRequests = xQueueCreate(4, sizeof(WebRequest));
  webStops = xQueueCreate(1, sizeof(uint32_t));
  webAxes = xQueueCreate(1, sizeof(WebAxes));
  webHeartbeats = xQueueCreate(1, sizeof(uint32_t));
  if (webSamples && webRequests && webStops && webAxes && webHeartbeats) {
    if (xTaskCreatePinnedToCore(webTask, "drort-web", 8192, nullptr, 1, &webTaskHandle, core) == pdPASS) return true;
  }
  const QueueHandle_t queues[] = {webSamples, webRequests, webStops, webAxes, webHeartbeats};
  for (const QueueHandle_t queue : queues) {
    if (queue) vQueueDelete(queue);
  }
  webSamples = webRequests = webStops = webAxes = webHeartbeats = nullptr;
  return false;
}
