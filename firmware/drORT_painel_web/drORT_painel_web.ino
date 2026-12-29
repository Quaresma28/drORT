#define casa 

//#define casa



#include <Arduino.h>
#include <esp_crc.h>
#include <esp_littlefs.h>
#include <nvs.h>
#include <Preferences.h>
#include <algorithm>
#include <stddef.h>
#include <Wire.h>
#include <math.h>
#include <Bluepad32.h>
#include <controller/uni_gamepad.h>
#include "MahonyIMU.h"
#include "PainelWeb.h"
#include "DiagnosticoHover.h"
#include "FreioXY.h"
#if __has_include(<esp_arduino_version.h>)
  #include <esp_arduino_version.h>
#endif
#ifndef ESP_ARDUINO_VERSION_MAJOR
  #define ESP_ARDUINO_VERSION_MAJOR 2
#endif

// =====================================================
// drORT - CASCADE CONTROL V2.9.1
// ESP32 + MPU6500 + BLUEPAD32
// PS4 MODE 2 + CASCADE PID + MIXER X + PWM FISICO + FAILSAFE GRADUAL
// Versao de bancada da V2.9.1 com quatro saidas LEDC.
// drORT XYZ - frenagem opcional de curto prazo. Sem medicao de posicao ou altura.
// V2.9.2: giroscopio em +/-1000 graus/s, IMU a 1 kHz, I2C a 400 kHz e
// comando dos analogicos continuo (o nivelamento nao desliga ao mexer o stick).
// Perda do controle PS4 desarma e zera os quatro canais.
// =====================================================

// ---------------- I2C ----------------

#define SDA_PIN 21
#define SCL_PIN 22

const uint8_t MPU_ADDR_1 = 0x68;
const uint8_t MPU_ADDR_2 = 0x69;

// ---------------- IMU ----------------

const float ACC_SCALE = 16384.0f;
const float GYRO_SCALE = 32.8f; // +/-1000 graus/s (era +/-250, saturava em oscilacoes)

constexpr uint32_t SAMPLE_US = 5000; // 200 Hz
constexpr TickType_t CONTROL_PERIOD_TICKS = pdMS_TO_TICKS(SAMPLE_US / 1000);
static_assert(CONTROL_PERIOD_TICKS > 0 &&
              CONTROL_PERIOD_TICKS * 1000000ULL == SAMPLE_US * configTICK_RATE_HZ,
              "A frequencia de tick precisa representar o periodo de 5 ms");

constexpr UBaseType_t CONTROL_TASK_PRIORITY = 5; // acima do painel web (1) no mesmo nucleo
constexpr float COMPLEMENTARY_PERIOD_S = SAMPLE_US * 0.000001f;
float complementaryAlpha = 0.995f;

const int CALIBRATION_SAMPLES = 1500;

// ---------------- COMANDOS DO PILOTO (MODE 2 ADAPTADO) ----------------
// Mapeamento: RX=Roll, RY=Pitch, LX=Yaw, LY=Throttle incremental.
// O stick esquerdo vertical e auto-centralizante: empurrar para cima aumenta
// throttle; empurrar para baixo diminui; ao soltar, o valor fica retido.
// Base coletiva dos quatro motores. A partida rapida e exclusiva do PS4.
const float MAX_ROLL_COMMAND_DEG = 12.0f;
const float MAX_PITCH_COMMAND_DEG = 12.0f;
const float MAX_YAW_RATE_COMMAND_DPS = 60.0f;
constexpr float FLIGHT_TILT_COMMAND_DEG = 25.0f;
constexpr float FLIGHT_YAW_RATE_COMMAND_DPS = 135.0f;
constexpr float BENCH_MAX_MOTOR_BASE_PWM = 120.0f;
constexpr float FLIGHT_PWM_MAX = 255.0f;
constexpr float FLIGHT_THROTTLE_UP_PWM_PER_SECOND = 150.0f;
constexpr float PS4_START_PWM = 20.0f;        // Base inicial, nao e piso durante a descida.
constexpr float PS4_START_INPUT = 0.10f;     // Fracao do curso util apos a zona morta.
constexpr float PS4_FAST_UP_PWM_PER_SECOND = 225.0f;
constexpr float PS4_BOOST_FADE_PWM = 85.0f;
constexpr float PS4_BOOST_END_PWM = 120.0f;
static_assert(PS4_START_PWM > 0 && PS4_START_PWM < PS4_BOOST_FADE_PWM &&
              PS4_BOOST_FADE_PWM < PS4_BOOST_END_PWM && PS4_BOOST_END_PWM < FLIGHT_PWM_MAX,
              "Faixa de partida invalida");
constexpr float FLIGHT_THROTTLE_DOWN_PWM_PER_SECOND = 180.0f;
const float THROTTLE_RATE_PER_SECOND = 0.25f; // Stick total: 0 a 100% da faixa em ~4 s

// Sinais dos comandos do piloto. Se um eixo responder ao contrario no teste com
// o drone na mao (ver LEIA-ME), troque o sinal aqui: 1.0f <-> -1.0f.
constexpr float STICK_SIGN_ROLL = -1.0f;   // Comando para a direita pede roll negativo.
constexpr float STICK_SIGN_PITCH = 1.0f;   // valor original do codigo
constexpr float STICK_SIGN_YAW = -1.0f;    // valor original do codigo
constexpr float YAW_MIXER_SIGN = 1.0f;     // inverte o par diagonal que acelera no yaw

constexpr float PILOT_TRIM_STEP_DEG = 0.5f; // Resolucao do formato salvo na flash.
float pilotDpadStepDeg = 2.0f; // Graus por toque nas setas.
constexpr float PILOT_TRIM_MAX_DEG = 10.0f;
float pilotRollTrimDeg = 0.0f;
float pilotPitchTrimDeg = 0.0f;
uint8_t previousPilotDpad = 0;
enum class PilotTrimStorage : uint8_t { Default, Saved, Pending, Error };
PilotTrimStorage pilotTrimStorage = PilotTrimStorage::Default;
uint32_t savedPilotTrim = 0;
constexpr char PILOT_TRIM_FILE[] = "/drortcfg/pilot-trim-v2.bin";
constexpr char LEGACY_PILOT_TRIM_FILE[] = "/drortcfg/pilot-trim-v1.bin";
constexpr char PILOT_TRIM_TEMP_FILE[] = "/drortcfg/pilot-trim-v2.tmp";
constexpr char PILOT_DPAD_STEP_FILE[] = "/drortcfg/dpad-step-v1.bin";
constexpr char PILOT_DPAD_STEP_TEMP_FILE[] = "/drortcfg/dpad-step-v1.tmp";
float pilotRollTargetDeg = 0.0f;
float pilotPitchTargetDeg = 0.0f;
float pilotYawRateTargetDps = 0.0f;
float pilotThrottle01 = 0.0f;
float motorBasePWM = 0.0f;

// ---------------- PID EXTERNO ----------------

float KP_ANGLE_ROLL = 1.5f;
float KP_ANGLE_PITCH = 1.5f;

const float MAX_RATE_SETPOINT = 60.0f;

// ---------------- PID INTERNO ----------------

float KP_RATE_ROLL = 0.35f;
float KI_RATE_ROLL = 0.10f;
float KD_RATE_ROLL = 0.00f;

float KP_RATE_PITCH = 0.35f;
float KI_RATE_PITCH = 0.10f;
float KD_RATE_PITCH = 0.00f;

// Yaw: controle inicial de velocidade angular, sem referencia absoluta de rumo.
// O sinal foi medido no drORT: giro fisico para a direita -> rateYaw negativo;
// giro fisico para a esquerda -> rateYaw positivo.
float KP_RATE_YAW = DEFAULT_YAW_KP;
float KI_RATE_YAW = DEFAULT_YAW_KI;
float KD_RATE_YAW = DEFAULT_YAW_KD;
const float MAX_YAW_CORRECTION = 35.0f;              // era 15: pouco torque de yaw
constexpr float FLIGHT_MANUAL_YAW_CORRECTION = 60.0f; // era 26
// Feedforward de yaw: PWM diferencial aplicado na hora, proporcional a taxa pedida
// pelo stick. Sem ele o drone so comecava a girar quando o erro acumulava.
constexpr float YAW_FEEDFORWARD_PWM_PER_DPS = 0.12f;
constexpr float PILOT_CORRECTION_FRACTION = 0.45f; // da faixa de PWM, por eixo somado
constexpr float YAW_STILL_TIME_S = 2.0f;
constexpr float YAW_BIAS_TAU_S = 5.0f;
constexpr float YAW_REST_MAX_DPS = 2.0f;
constexpr float YAW_NEUTRAL_DEADBAND_DPS = 0.3f;
float yawBiasDps = 0.0f;
float yawStillTimeS = 0.0f;
float pilotYawHoldDeg = 0.0f; // Referencia apenas no CSV e na telemetria.

const float MAX_CORRECTION = 30.0f;

// ---------------- MIXER X / MOTORES ----------------
// A base PWM varia com o comando de throttle; a resposta real depende do motor e da carga.

// =====================================================
// VARIAVEIS GLOBAIS
// =====================================================

uint8_t mpuAddress = 0;
uint8_t mpuID = 0;

float gyroOffsetX = 0;
float gyroOffsetY = 0;
float gyroOffsetZ = 0;
float accelOffsets[3]{};
struct AngleTrim { float roll, pitch; };
AngleTrim savedAngleTrim{};
AngleTrim angleTrim{};
const char *storeAngleTrim(const AngleTrim &trim);
bool accelGroundNeedsSave = false;
bool groundFromTwoPoses = false;
constexpr uint32_t GROUND_TWO_POSES = 2;
bool groundTurnPending = false;
float groundFirstPose[3]{};
float verticalAcceleration = 0.0f;
float verticalAccelerationFiltered = 0.0f;
float verticalSpeedEstimate = 0.0f;
float verticalAssistPWM = 0.0f;
float verticalRequestedPWM = 0.0f;
bool verticalAssistEnabled = false;
bool xyEnabled = false;
FreioXY brakeXY;
VerticalPidGains verticalPidGains{3.0f, 0.0f, 0.0f};
float verticalIntegralPWM = 0.0f;
float verticalDerivative = 0.0f;
bool verticalPidActive = false;
float verticalGapS = 0.0f;
float verticalSlowAccel = 0.0f;
void resetVerticalPid();
constexpr float STANDARD_GRAVITY = 9.80665f;

float zeroRollAcc = 0;
float zeroPitchAcc = 0;

float roll = 0;
float pitch = 0;
float complementaryRoll = 0, complementaryPitch = 0;
MahonyIMU mahony;
MahonyAttitude mahonyAngles{};
MahonyLeveling leveling{};
bool useMahony = true, mahonyValid = false;

float rollAcc = 0;
float pitchAcc = 0;

float rateRoll = 0;
float ratePitch = 0;
float rateYaw = 0; // Velocidade angular no eixo Z, em graus/s

float errorAngleRoll = 0;
float errorAnglePitch = 0;

float rateSetpointRoll = 0;
float rateSetpointPitch = 0;
float rateSetpointYaw = 0;

float rateErrorRoll = 0;
float rateErrorPitch = 0;
float rateErrorYaw = 0;

float correctionRoll = 0;
float correctionPitch = 0;
float correctionYaw = 0;
float appliedYaw = 0;

float integralRoll = 0;
float integralPitch = 0;
float integralYaw = 0;

float previousRateRoll = 0;
float previousRatePitch = 0;
float previousRateYaw = 0;
float filteredDerivativeRoll = 0, filteredDerivativePitch = 0, filteredDerivativeYaw = 0;
constexpr float RATE_D_FILTER_TAU_S = 1.0f / (2.0f * PI * 20.0f);

float pRoll = 0, iRoll = 0, dRoll = 0;
float pPitch = 0, iPitch = 0, dPitch = 0;
float pYaw = 0, iYaw = 0, dYaw = 0;

float motorCommandPWM[4] = {0, 0, 0, 0};

// ---------------- SAIDAS PWM FISICAS ----------------
// Mapeamento documentado do drORT: M1=GPIO26, M2=GPIO17, M3=GPIO16, M4=GPIO13.
// Na PCB: M1=Q1 tras dir., M2=Q2 tras esq., M3=Q3 frente esq., M4=Q4 frente dir.
// PWM de 20 kHz e 10 bits: adequado para controle de motores DC escovados,
// mantendo resolucao suficiente e margem de clock no ESP32 classico.
const uint8_t MOTOR_PINS[4] = {26, 17, 16, 13};
const uint8_t MOTOR_PWM_CHANNELS[4] = {0, 1, 2, 3}; // Arduino-ESP32 2.x
const uint32_t MOTOR_PWM_FREQUENCY_HZ = 20000;
const uint8_t MOTOR_PWM_RESOLUTION_BITS = 10;
const uint16_t MOTOR_PWM_MAX_DUTY = (1U << MOTOR_PWM_RESOLUTION_BITS) - 1U;
constexpr float MOTOR_PWM_COMMAND_MAX = 200.0f;
bool flightProfileArmed = false;
bool axisCorrectionEnabled[3] = {true, true, true}; // Roll, pitch, yaw.
float axisCorrectionWeight[3] = {1.0f, 1.0f, 1.0f};
constexpr float AXIS_CORRECTION_TRANSITION_S = 0.25f;

float motorOutputLimit() {
  return flightProfileArmed ? FLIGHT_PWM_MAX : MOTOR_PWM_COMMAND_MAX;
}

bool motorPwmReady = false;
// Comando serial H, exclusivamente desarmado. Saidas inibidas ate reiniciar.
bool imuOnly = false, imuTrial = false;
uint8_t imuTrialStage = 0;
HoverAccumulator hoverWindow{};
HoverClipGuard hoverClipGuard{};
uint8_t verticalBlock = 0;
bool imuReady = false;
uint8_t consecutiveImuErrors = 0;
const uint8_t MAX_CONSECUTIVE_IMU_ERRORS = 3;

bool initializeMotorOutputs() {
  // Coloca todos os gates em LOW antes de configurar os timers LEDC.
  for (uint8_t i = 0; i < 4; i++) {
    pinMode(MOTOR_PINS[i], OUTPUT);
    digitalWrite(MOTOR_PINS[i], LOW);
  }

  for (uint8_t i = 0; i < 4; i++) {
#if ESP_ARDUINO_VERSION_MAJOR >= 3
    if (!ledcAttach(MOTOR_PINS[i], MOTOR_PWM_FREQUENCY_HZ, MOTOR_PWM_RESOLUTION_BITS)) {
      for (uint8_t j = 0; j < 4; j++) digitalWrite(MOTOR_PINS[j], LOW);
      motorPwmReady = false;
      return false;
    }
    ledcWrite(MOTOR_PINS[i], 0);
#else
    if (ledcSetup(MOTOR_PWM_CHANNELS[i], MOTOR_PWM_FREQUENCY_HZ, MOTOR_PWM_RESOLUTION_BITS) <= 0.0) {
      for (uint8_t j = 0; j < 4; j++) digitalWrite(MOTOR_PINS[j], LOW);
      motorPwmReady = false;
      return false;
    }
    ledcAttachPin(MOTOR_PINS[i], MOTOR_PWM_CHANNELS[i]);
    ledcWrite(MOTOR_PWM_CHANNELS[i], 0);
#endif
  }

  motorPwmReady = true;
  return true;
}

void writeMotorOutputs() {
  if (!motorPwmReady) return;

  const float outputLimit = motorOutputLimit();
  for (uint8_t i = 0; i < 4; i++) {
    const float command = imuOnly ? 0.0f : constrain(motorCommandPWM[i], 0.0f, outputLimit);
    // Mixer interno permanece 0..255; converte para a resolucao LEDC de 10 bits.
    uint32_t duty = (uint32_t)ceilf((command / 255.0f) * MOTOR_PWM_MAX_DUTY);
#if ESP_ARDUINO_VERSION_MAJOR >= 3
    ledcWrite(MOTOR_PINS[i], duty);
#else
    ledcWrite(MOTOR_PWM_CHANNELS[i], duty);
#endif
  }
}

// ---------------- RADIO / BLUEPAD32 ----------------
ControllerPtr controllers[BP32_MAX_GAMEPADS] = {nullptr};

const int16_t RADIO_DEADZONE = 25;
const uint16_t RADIO_CAL_SAMPLES = 150;
const uint32_t RADIO_CAL_DELAY_MS = 1500;
const uint32_t RADIO_CAL_INTERVAL_MS = 10;
const int16_t RADIO_CENTER_LIMIT = 80;
const uint32_t RADIO_TIMEOUT_MS = 300;

// Failsafe temporizado: reduz 8 pontos percentuais do throttle normalizado por segundo.
// O limite inferior do motor e 15% do PWM total (255), ou 38,25.
// Sem barometro, a rampa NAO mede velocidade vertical nem detecta o solo.
const float FAILSAFE_THROTTLE_RAMP_PER_SECOND = 0.08f;
const float FAILSAFE_MIN_PWM_PERCENT = 15.0f;
const float FAILSAFE_MIN_PWM = 255.0f * (FAILSAFE_MIN_PWM_PERCENT / 100.0f);

int32_t radioCenterSum[4] = {0, 0, 0, 0};
int16_t radioCenterOffset[4] = {0, 0, 0, 0};
int16_t radioRaw[4] = {0, 0, 0, 0};
int16_t radioCommand[4] = {0, 0, 0, 0};
uint16_t radioCalCount = 0;

bool radioCalibrated = false;
bool radioReady = false;
bool motorsArmed = false;

float pilotBaseLimit() {
  return flightProfileArmed ? FLIGHT_PWM_MAX : BENCH_MAX_MOTOR_BASE_PWM;
}

float pilotCollectivePWM() {
  const float manualBase = pilotThrottle01 * pilotBaseLimit();
  return constrain(manualBase + verticalAssistPWM, 0.0f, pilotBaseLimit());
}

float pilotCorrectionMargin(float collective) {
  // Nunca elevar a base para criar margem. No teto ainda podemos reduzi-la.
  return fminf(collective, 0.5f * motorOutputLimit());
}
bool requireArmRelease = true;
bool failsafeActive = false; // Mantem o PID ativo durante a rampa e no minimo de 15% PWM.
bool failsafeAtMinimum = false; // Indica que a rampa chegou ao limite inferior.
bool previousDisarmButton = false;
bool motorsStoppedByR2 = false;
bool webPilotActive = false;
uint32_t lastWebAxesMs = 0;
bool throttleCenteredAfterR2 = false;
uint32_t radioConnectedAtMs = 0;
uint32_t lastRadioPacketMs = 0;
uint32_t lastRadioCalSampleMs = 0;
uint32_t lastThrottleUpdateUs = 0;

bool pidInicializado = false;

// =====================================================
// CONTADORES DE DIAGNOSTICO
// =====================================================

uint32_t validReadings = 0;
uint32_t i2cErrors = 0;
uint32_t timingErrors = 0;
uint32_t missedSlots = 0;


// Diagnostico do tempo gasto somente na leitura da IMU + estimador + PID.

TickType_t controlWakeTick = 0;
uint32_t lastSampleUs = 0;

// =====================================================
// COMUNICACAO I2C
// =====================================================

bool writeRegister(uint8_t reg, uint8_t value) {

  Wire.beginTransmission(mpuAddress);
  Wire.write(reg);
  Wire.write(value);

  return Wire.endTransmission() == 0;
}

bool readRegisters(
  uint8_t reg,
  uint8_t quantity,
  uint8_t *data
) {

  Wire.beginTransmission(mpuAddress);
  Wire.write(reg);

  if (Wire.endTransmission(false) != 0) {
    return false;
  }

  size_t received = Wire.requestFrom(
    (uint8_t)mpuAddress,
    (size_t)quantity,
    (bool)true
  );

  if (received != quantity) {
    while (Wire.available()) Wire.read();
    return false;
  }

  for (uint8_t i = 0; i < quantity; i++) {
    data[i] = Wire.read();
  }

  return true;
}

int16_t combineBytes(uint8_t high, uint8_t low) {

  uint16_t value =
    ((uint16_t)high << 8) | low;

  return (int16_t)value;
}

// =====================================================
// IDENTIFICACAO DO SENSOR
// =====================================================

bool detectIMU() {

  const uint8_t addresses[] = {0x68, 0x69};

  for (uint8_t address : addresses) {

    mpuAddress = address;

    uint8_t id = 0;

    if (!readRegisters(0x75, 1, &id)) {
      continue;
    }

    if (id == 0x70 || id == 0x68) {

      mpuID = id;


      return true;
    }
  }

  return false;
}

// =====================================================
// CONFIGURACAO DA IMU
// =====================================================

bool configureIMU() {

  // Clock PLL do giroscopio X
  if (!writeRegister(0x6B, 0x01)) return false;

  delay(100);

  // Habilitar todos os eixos
  if (!writeRegister(0x6C, 0x00)) return false;

  // Giroscopio +/- 1000 graus/s. Em +/-250 o sinal satura em qualquer
  // oscilacao ou tranco e o PID de taxa passa a enxergar uma rotacao menor que a real.
  if (!writeRegister(0x1B, 0x10)) return false;

  // Acelerometro +/- 2g
  if (!writeRegister(0x1C, 0x00)) return false;

  // No MPU6050, CONFIG filtra acelerometro e giroscopio juntos.
  // No MPU6500, ACCEL_CONFIG2 ajusta o acelerometro independentemente.
  const bool hasSeparateAccelFilter = mpuID == 0x70;
  // MPU6500: giro a 41 Hz. MPU6050: giro a 20 Hz e acelerometro a 21 Hz.
  const uint8_t gyroConfig = hasSeparateAccelFilter ? 0x03 : 0x04;
  constexpr uint8_t separateAccelConfig = 0x06; // MPU6500: acelerometro a 5 Hz.
  if (!writeRegister(0x1A, gyroConfig)) return false;
  if (hasSeparateAccelFilter && !writeRegister(0x1D, separateAccelConfig)) return false;

  uint8_t configReadback = 0;
  if (!readRegisters(0x1B, 1, &configReadback) || (configReadback & 0x1F) != 0x10) return false;
  if (!readRegisters(0x1C, 1, &configReadback) || (configReadback & 0x18) != 0) return false;
  if (!readRegisters(0x1A, 1, &configReadback) ||
      (configReadback & 0x07) != gyroConfig) return false;
  if (hasSeparateAccelFilter &&
      (!readRegisters(0x1D, 1, &configReadback) || (configReadback & 0x0F) != separateAccelConfig)) return false;


  // Divisor 0: dados novos a 1 kHz. Com 200 Hz na IMU e 200 Hz no loop, sem
  // sincronismo, o loop as vezes lia a mesma amostra duas vezes e as vezes pulava
  // uma, o que gerava degraus na taxa e no termo D. O DLPF evita aliasing.
  if (!writeRegister(0x19, 0x00)) return false;

  return true;
}

// =====================================================
// LEITURA DOS SEIS EIXOS
// =====================================================

bool readIMU(
  int16_t &ax, int16_t &ay, int16_t &az,
  int16_t &gx, int16_t &gy, int16_t &gz
) {

  uint8_t data[14];

  if (!readRegisters(0x3B, 14, data)) {
    return false;
  }

  ax = combineBytes(data[0], data[1]);
  ay = combineBytes(data[2], data[3]);
  az = combineBytes(data[4], data[5]);

  gx = combineBytes(data[8], data[9]);
  gy = combineBytes(data[10], data[11]);
  gz = combineBytes(data[12], data[13]);

  return true;
}

// =====================================================
// MAPEAMENTO EXPERIMENTAL DO drORT
// =====================================================

void calculateAngles(
  float ax,
  float ay,
  float az,
  float &r,
  float &p
) {

  // Roll positivo: o mixer assume que o lado esquerdo desce. Confirmar na placa.
  r = atan2f(
    -ax,
    sqrtf(ay * ay + az * az)
  ) * 180.0f / PI;

  // Pitch positivo: nariz sobe.
  p = -atan2f(ay, az) * 180.0f / PI;
}

float normalizeAngle(float angle) {
  if (fabsf(angle) > 180.0f) {
    angle = fmodf(angle, 360.0f);
    if (angle > 180.0f) angle -= 360.0f;
    else if (angle < -180.0f) angle += 360.0f;
  }
  return angle;
}

void updateControlAttitude() {
  const bool useMahonyAttitude = useMahony && mahonyValid;
  roll = normalizeAngle((useMahonyAttitude ? mahonyAngles.roll : complementaryRoll) + angleTrim.roll);
  pitch = normalizeAngle((useMahonyAttitude ? mahonyAngles.pitch : complementaryPitch) + angleTrim.pitch);
  if (!mahonyValid) return;
  leveling = angleTrim.roll == 0.0f && angleTrim.pitch == 0.0f ? mahony.levelingError() :
      MahonyIMU::levelingErrorForAttitude(normalizeAngle(mahonyAngles.roll + angleTrim.roll),
                                        normalizeAngle(mahonyAngles.pitch + angleTrim.pitch));
}


// =====================================================
// RADIO PS4 / BLUEPAD32 - CALIBRACAO, MODE 2 E FAILSAFE
// =====================================================

void clearPilotCommands() {
  brakeXY.reset();
  for (int i = 0; i < 4; i++) radioCommand[i] = 0;
  pilotRollTargetDeg = 0.0f;
  pilotPitchTargetDeg = 0.0f;
  pilotYawRateTargetDps = 0.0f;
  pilotThrottle01 = 0.0f;
  resetVerticalPid();
}

void clearMotorCommands() {
  for (int i = 0; i < 4; i++) motorCommandPWM[i] = 0.0f;
  motorBasePWM = 0.0f;
  writeMotorOutputs(); // zera os quatro canais imediatamente no desarme/reset
}

struct RollSnapshot {
  float roll, target, rate, base, integral, left, right;
};

struct RollTracePoint {
  uint16_t ms;
  float roll, rate, pwmDiff, pitchPwmDiff, pitchFiltered, pitchAccel, pitchRate, accelG;
};

constexpr uint8_t TRACE_CAPACITY = 15;
struct RollReport {
  RollSnapshot summary[3];
  uint8_t count;
  uint32_t stopMs;
  float stopRoll, stopPitch;
  float stopPitchAccel, stopPitchRate, stopAccelG;
  uint16_t rejectedAccelSamples, rawAccelOutliers;
  float peakPitch;
  uint16_t limitedSamples;
  char stopReason[96];
  RollTracePoint trace[TRACE_CAPACITY];
};

constexpr size_t PERSISTED_REPORT_BYTES = offsetof(RollReport, trace);
RollReport lastRollReport{};


RollTracePoint rollTrace[TRACE_CAPACITY]{};
float peakPitch = 0.0f;
uint16_t correctionLimitedSamples = 0;
uint8_t traceCount = 0;
uint16_t nextTraceMs = 0;
uint32_t benchStopMs = 0;
float benchStopRoll = 0.0f;
float benchStopPitch = 0.0f;
float benchStopPitchAccel = 0.0f;
float benchStopPitchRate = 0.0f;
float benchStopAccelG = 0.0f;
float accelMagnitudeG = 0.0f;
float restAccelG = 1.0f;
float accelFaultBudgetS = 0.0f;
uint16_t rejectedAccelSamples = 0;
uint16_t rawAccelOutliers = 0;
float rawAccelFaultBudgetS = 0.0f;
constexpr uint8_t ACCEL_WINDOW_SIZE = 5;
float accelWindow[3][ACCEL_WINDOW_SIZE]{};
uint8_t accelWindowIndex = 0;
uint8_t accelWindowCount = 0;
constexpr float TEST_ACCEL_MAG_TOLERANCE_G = 0.15f;
constexpr float TEST_ACCEL_MAX_ANGLE_ERROR_DEG = 12.0f;
constexpr float TEST_ACCEL_MIN_ALIGNMENT = 0.9781476f; // Cosseno de 12 graus.
constexpr float TEST_ACCEL_FAULT_BUDGET_S = 0.075f;
constexpr float TEST_RAW_ACCEL_FAULT_BUDGET_S = 0.15f;
constexpr float STABILIZATION_ACCEL_FAULT_BUDGET_S = 0.50f;

float medianAccelAxis(const float *samples) {
  float ordered[ACCEL_WINDOW_SIZE];
  std::copy_n(samples, ACCEL_WINDOW_SIZE, ordered);
  std::sort(ordered, ordered + ACCEL_WINDOW_SIZE);
  return ordered[ACCEL_WINDOW_SIZE / 2];
}
char benchStopReason[96]{};
char benchStatus[96]{};

RollSnapshot firstRise{};
RollSnapshot largestDeviation{};
RollSnapshot lastSample{};
bool hasRollSummary = false;
constexpr float TEST_BASE_LOW = 60.0f;

constexpr float TEST_CORRECTION_MAX = 7.0f;
constexpr uint32_t TEST_DURATION_MS = 1400;
constexpr float TEST_CUTOFF_DEG = 7.0f;
constexpr float RATE_TEST_BASE_PWM = 80.0f;
constexpr float RATE_TEST_MAX_CORRECTION_PWM = 20.0f;
constexpr float RATE_TEST_TARGET_DPS = 12.0f;
constexpr float RATE_TEST_MIN_POSE_ALIGNMENT = 0.9945219f; // cos(12 graus / 2).
constexpr uint32_t RATE_TEST_STEP_MS = 350;
constexpr uint32_t RATE_TEST_BRAKE_MS = 1000;
constexpr uint32_t RATE_TEST_MAX_LEVEL_MS = 18000;
uint32_t rateTestStepStartedMs = 0;
constexpr float RECOVERY_CORRECTION_MAX = MOTOR_PWM_COMMAND_MAX * 0.5f;
constexpr float RECOVERY_RATE_GAIN = 1.75f;
constexpr float RECOVERY_RATE_MAX_DPS = 120.0f;
constexpr float RATE_INTEGRAL_LIMIT = 80.0f;
constexpr float PILOT_ROLL_INTEGRAL_RELEASE_DEG = 0.5f;
constexpr float PILOT_PITCH_INTEGRAL_RELEASE_DEG = 1.0f;
constexpr float PILOT_LEVEL_INTEGRAL_DECAY_S = 0.20f;
constexpr float PILOT_STICK_RATE_GAIN = 1.5f;
constexpr float FLIGHT_STICK_RATE_GAIN = 2.3f;
constexpr float FLIGHT_MANUAL_TILT_RATE_LIMIT_DPS = 90.0f;
constexpr float PILOT_LEVEL_PWM_PER_DEG = 2.5f;
constexpr float PILOT_LEVEL_ROLL_MAX_PWM = 16.0f;
constexpr float PILOT_LEVEL_PITCH_MAX_PWM = 14.0f;
constexpr float RECOVERY_TRIM_START_DEG = 20.0f;
constexpr float RECOVERY_TRIM_FULL_DEG = 8.0f;
constexpr float RECOVERY_TRIM_MAX_RATE_DPS = 20.0f;
constexpr float RECOVERY_FAR_INTEGRAL_PWM = 2.5f;
constexpr float RECOVERY_NEAR_INTEGRAL_PWM = 12.0f;
constexpr float RECOVERY_NEAR_INTEGRAL_SCALE = 3.0f;
bool testPulseActive = false;
bool mahonyGravityConsistent = false;
BenchPulseMode activePulseMode = BenchPulseMode::Normal, lastPulseMode = BenchPulseMode::Normal;
float pulseStartRoll = 0.0f, pulseStartPitch = 0.0f;
float lastPulseStartRoll = 0.0f, lastPulseStartPitch = 0.0f;
float pulsePwm[3][4]{}, lastPulsePwm[3][4]{};
float largestPulseCorrection = 0.0f;
uint32_t recoverySettledMs = 0, lastRecoverySettledMs = 0;
float recoveryStableS = 0.0f;
bool webOwnedPulse = false;
int8_t dashboardControlCore = -1, dashboardWebCore = -1;
esp_reset_reason_t dashboardResetReason = ESP_RST_UNKNOWN;
uint32_t lastWebHeartbeatMs = 0;
bool webHeartbeatSeen = false;
constexpr uint32_t WEB_LEASE_MS = 650;
constexpr uint32_t WEB_COMMAND_TTL_MS = 300;
uint32_t webAckId = 0;
char webAck[64]{};
int16_t webRawImu[6]{};
float webYawRelative = 0.0f;
uint32_t webLastIntervalUs = 0, webMaxIntervalUs = 0, webMaxWorkUs = 0;
uint32_t webLastSampleMs = 0, webSequence = 0, webPreviousValidReadings = 0;
bool testButtonsReady = false;
uint32_t testStartedMs = 0;
uint32_t benchReferenceVersion = 0;
uint32_t missedAtPulseStart = 0, missedAtPulseStop = 0;
uint32_t completedPulses = 0, lastPulseMissed = 0;
uint32_t nextBenchLogMs = 0;
uint16_t benchLogRemaining = 0;

bool saveBenchLogPending = false;
bool benchReferenceValid = false;
struct GroundReference { uint32_t imuId; float roll, pitch; };
GroundReference groundReference{};
bool groundReferenceSaved = false;
constexpr char BENCH_NAMESPACE[] = "drort-bench";
constexpr char GROUND_KEY[] = "ground-v2";
bool validGroundReference(const GroundReference &reference);
uint64_t packGroundReference(const GroundReference &reference);
GroundReference unpackGroundReference(uint64_t value);
bool saveGroundReference(const GroundReference &reference);
const char *markAccelGroundSaved();
bool readGroundFile(uint64_t &packed);
const char *storeGroundFile(uint64_t packed);
bool calibrateIMU(ReferenceAction action);
WebGains currentWebGains();

int16_t benchLogScaled(float value, float scale) {
  return static_cast<int16_t>(lroundf(constrain(value * scale, -32768.0f, 32767.0f)));
}

bool accelClipWindow = false, gyroClipWindow = false;
HoverInfo hoverInfo() {
  return {restAccelG, mahony.proportionalGain(), verticalPidGains.kp, verticalPidGains.ki,
          verticalPidGains.kd, pilotRollTrimDeg, pilotPitchTrimDeg, mpuID,
          verticalAssistEnabled && !imuOnly, imuOnly, xyEnabled && !imuOnly};
}

void recordBenchSample(float dt, bool limited, bool accelRejected, bool accelMagnitudeRejected) {
  if (!imuTrial && (!testPulseActive || motorBasePWM <= 0.0f)) return;

  const RollSnapshot current = {roll, 0.0f, rateRoll, motorBasePWM, iRoll,
      (motorCommandPWM[0] + motorCommandPWM[3]) * 0.5f,
      (motorCommandPWM[1] + motorCommandPWM[2]) * 0.5f};
  if (!hasRollSummary) {
    firstRise = current;
    largestDeviation = current;
    std::copy_n(motorCommandPWM, 4, pulsePwm[0]);
    hasRollSummary = true;
  } else if (fabsf(roll) > fabsf(largestDeviation.roll)) {
    largestDeviation = current;
  }
  lastSample = current;
  const float combinedCorrection = fabsf(correctionRoll) + fabsf(correctionPitch);
  if (combinedCorrection > largestPulseCorrection) {
    largestPulseCorrection = combinedCorrection;
    std::copy_n(motorCommandPWM, 4, pulsePwm[1]);
  }
  std::copy_n(motorCommandPWM, 4, pulsePwm[2]);
  if (fabsf(pitch) > fabsf(peakPitch)) peakPitch = pitch;
  const uint32_t elapsedMs = millis() - testStartedMs;
  if (benchLogRemaining && elapsedMs >= nextBenchLogMs) {
    BenchLogSample sample{};
    sample.ms = elapsedMs;
    sample.dtUs = static_cast<uint16_t>(lroundf(dt * 1000000.0f));
    sample.roll = benchLogScaled(roll, 100.0f);
    sample.pitch = benchLogScaled(pitch, 100.0f);
    sample.tilt = benchLogScaled(leveling.tilt, 100.0f);
    sample.targetRoll = benchLogScaled(rateSetpointRoll, 100.0f);
    sample.rateRoll = benchLogScaled(rateRoll, 100.0f);
    sample.targetPitch = benchLogScaled(rateSetpointPitch, 100.0f);
    sample.ratePitch = benchLogScaled(ratePitch, 100.0f);
    sample.yaw = benchLogScaled(useMahony ? mahonyAngles.yaw : webYawRelative, 100.0f);
    sample.yawHold = benchLogScaled(pilotYawHoldDeg, 100.0f);
    sample.targetYaw = benchLogScaled(rateSetpointYaw, 100.0f);
    sample.rateYaw = benchLogScaled(rateYaw, 100.0f);
    sample.pRoll = benchLogScaled(pRoll, 10.0f);
    sample.iRoll = benchLogScaled(iRoll, 10.0f);
    sample.dRoll = benchLogScaled(dRoll, 10.0f);
    sample.pPitch = benchLogScaled(pPitch, 10.0f);
    sample.iPitch = benchLogScaled(iPitch, 10.0f);
    sample.dPitch = benchLogScaled(dPitch, 10.0f);
    sample.mixRoll = benchLogScaled(correctionRoll, 10.0f);
    sample.mixPitch = benchLogScaled(correctionPitch, 10.0f);
    sample.mixYaw = benchLogScaled(appliedYaw, 10.0f);
    sample.base = static_cast<uint16_t>(lroundf(motorBasePWM * 10.0f));
    for (uint8_t i = 0; i < 4; ++i) sample.motors[i] = static_cast<uint16_t>(lroundf(motorCommandPWM[i] * 10.0f));
    sample.accel = static_cast<uint16_t>(lroundf(accelMagnitudeG * 1000.0f));
    sample.limited = limited;
    sample.accelClip = accelClipWindow;
    sample.gyroClip = gyroClipWindow;
    accelClipWindow = gyroClipWindow = false;
    sample.accelRejected = accelRejected;
    sample.accelMagnitudeRejected = accelRejected && accelMagnitudeRejected;
    sample.benchImuPowerLimited = false; // Preserva a coluna para comparar com CSVs anteriores.
    sample.setVerticalAssistPWM(verticalAssistPWM);
    sample.stickYaw = radioCommand[0];
    sample.stickThrottle = radioCommand[1];
    sample.stickRoll = radioCommand[2];
    sample.stickPitch = radioCommand[3];
    sample.vxCms = int8_t(lroundf(constrain(brakeXY.bodyX * 100.0f, -127.0f, 127.0f)));
    sample.vyCms = int8_t(lroundf(constrain(brakeXY.bodyY * 100.0f, -127.0f, 127.0f)));
    sample.brakeRCdeg = int8_t(lroundf(brakeXY.rollDeg * 100.0f));
    sample.brakePCdeg = int8_t(lroundf(brakeXY.pitchDeg * 100.0f));
    sample.hover = hoverWindow.take(verticalAccelerationFiltered, verticalSpeedEstimate,
                                   verticalRequestedPWM, pilotThrottle01 * pilotBaseLimit());
    if (!imuTrial && activePulseMode == BenchPulseMode::Pilot) {
      sample.angleTargetRoll = benchLogScaled(pilotRollTargetDeg + brakeXY.rollDeg, 100.0f);
      sample.angleTargetPitch = benchLogScaled(pilotPitchTargetDeg + brakeXY.pitchDeg, 100.0f);
    }
    if (imuTrial) {
      sample.targetRoll = sample.targetPitch = sample.targetYaw = 0;
      sample.pRoll = sample.pPitch = sample.iRoll = sample.iPitch = sample.dRoll = sample.dPitch = 0;
      sample.mixRoll = sample.mixPitch = sample.mixYaw = sample.yawHold = 0;
    }
    appendBenchLog(sample);
    --benchLogRemaining;
    const bool rateTest = !imuTrial && isRateTest(activePulseMode);
    const bool measuring = rateTestStepStartedMs != 0 &&
        millis() - rateTestStepStartedMs < RATE_TEST_STEP_MS + RATE_TEST_BRAKE_MS;
    const uint16_t periodMs = rateTest
        ? (measuring ? BENCH_LOG_RATE_STEP_PERIOD_MS : BENCH_LOG_RATE_LEVEL_PERIOD_MS)
        : benchLogPeriodMs(elapsedMs);
    nextBenchLogMs = elapsedMs - elapsedMs % periodMs + periodMs;
  }
  if (!imuTrial && traceCount < TRACE_CAPACITY && elapsedMs >= nextTraceMs) {
    rollTrace[traceCount++] = {static_cast<uint16_t>(elapsedMs), roll, rateRoll,
                                current.left - current.right, 2.0f * correctionPitch, pitch, pitchAcc, ratePitch, accelMagnitudeG};
    nextTraceMs += 100;
  }
}

bool calibrationRequested = false;
bool previousCalibrationButton = false;
ReferenceAction requestedReference = ReferenceAction::RecalibrateGyro;

ControllerPtr getConnectedGamepad();

void showPadColor(uint8_t red, uint8_t green, uint8_t blue) {
  ControllerPtr ctl = getConnectedGamepad();
  if (ctl != nullptr) ctl->setColorLED(red, green, blue);
}

void recalibrateBenchIMU(ReferenceAction action) {
  clearPilotCommands();
  clearMotorCommands();
  requireArmRelease = true;
  if (action == ReferenceAction::SaveGround) showPadColor(150, 0, 190);
  else showPadColor(0, 160, 180);
  const bool calibrated = calibrateIMU(action);
  if (calibrated) showPadColor(0, 60, 220);
  else showPadColor(220, 0, 0);
  const uint32_t now = micros();
  lastSampleUs = now;
  lastThrottleUpdateUs = now;
}

void serviceBenchLog() {
  if (motorsArmed) return;
  if (saveBenchLogPending) {
    saveBenchLogPending = false;
    lastRollReport = {};
    RollReport &report = lastRollReport;
    report.summary[0] = firstRise;
    report.summary[1] = largestDeviation;
    report.summary[2] = lastSample;
    report.count = traceCount;
    report.stopMs = benchStopMs;
    report.stopRoll = benchStopRoll;
    report.stopPitch = benchStopPitch;
    report.stopPitchAccel = benchStopPitchAccel;
    report.stopPitchRate = benchStopPitchRate;
    report.stopAccelG = benchStopAccelG;
    report.rejectedAccelSamples = rejectedAccelSamples;
    report.rawAccelOutliers = rawAccelOutliers;
    report.peakPitch = peakPitch;
    report.limitedSamples = correctionLimitedSamples;
    snprintf(report.stopReason, sizeof(report.stopReason), "%s", benchStopReason);
    std::copy_n(rollTrace, traceCount, report.trace);
    ++completedPulses;
    lastPulseMissed = missedAtPulseStop - missedAtPulseStart;
    lastPulseMode = activePulseMode;
    lastRecoverySettledMs = recoverySettledMs;
    lastPulseStartRoll = pulseStartRoll;
    lastPulseStartPitch = pulseStartPitch;
    for (uint8_t row = 0; row < 3; ++row) std::copy_n(pulsePwm[row], 4, lastPulsePwm[row]);
    Preferences storage;
    if (storage.begin(BENCH_NAMESPACE, false)) {
      storage.putBytes("gimbal-web-v1", &report, PERSISTED_REPORT_BYTES);
      storage.end();
    }
  }
}

void startImuTrial() {
  if (motorsArmed || testPulseActive || imuTrial || webPilotActive ||
      !imuReady || !motorPwmReady || consecutiveImuErrors || !benchReferenceValid ||
      !mahonyValid || !isfinite(restAccelG) || restAccelG < 0.5f) {
    Serial.println("H indisponivel. Confira IMU, calibracao e estado desarmado.");
    return;
  }
  imuOnly = true;
  imuTrial = true;
  imuTrialStage = 0;
  clearMotorCommands();
  clearPilotCommands();
  requireArmRelease = true;
  radioReady = false;
  useMahony = true;
  hoverWindow = {};
  hoverClipGuard = {};
  accelClipWindow = gyroClipWindow = false;
  hasRollSummary = false;
  nextBenchLogMs = 100;
  benchLogRemaining = BENCH_LOG_CAPACITY;
  const WebGains g = currentWebGains();
  const float gains[11] = {g.angleR, g.kpR, g.kiR, g.kdR, g.angleP, g.kpP, g.kiP, g.kdP,
                           g.kpY, g.kiY, g.kdY};
  testStartedMs = millis();
  beginBenchLog(testStartedMs, 0, false, false, gains, 0.0f, 0.0f, hoverInfo());
  snprintf(benchStatus, sizeof(benchStatus), "Teste IMU de 10 s. Motores bloqueados ate reiniciar.");
  Serial.println("H 0s - PARE. Aguarde a seta. Motores bloqueados ate reiniciar.");
}

void serviceImuTrial() {
  if (!imuTrial) return;
  const uint32_t ms = millis() - testStartedMs;
  if (!mahonyValid || consecutiveImuErrors || ms >= 10000) {
    const bool ok = mahonyValid && !consecutiveImuErrors;
    char reason[96]{};
    snprintf(reason, sizeof(reason), "%s", ok ? "Teste manual da IMU concluido" : "Falha da IMU durante o teste");
    finishBenchLog(ms, 0, reason);
    imuTrial = false;
    brakeXY.reset();
    snprintf(benchStatus, sizeof(benchStatus), "%s. Motores bloqueados ate reiniciar.", reason);
    Serial.println(ok ? "H 10s - baixe o CSV antes de repetir H." : "H interrompido: falha IMU.");
    return;
  }
  const uint8_t stage = uint8_t(ms / 2000);
  if (stage == imuTrialStage) return;
  imuTrialStage = stage;
  if (stage == 1) Serial.println("H 2s - DIREITA, depois pare na marca.");
  else if (stage == 3) Serial.println("H 6s - VOLTE para a esquerda, pare na origem.");
  else Serial.println("H - PARE e espere.");
}

void servicePanelSerial() {
  if (motorsArmed || !Serial.available()) return;
  const int command = Serial.read();
  if (command == 'H' || command == 'h') {
    startImuTrial();
  } else if (command == 'i' || command == 'I') {
    requestPanelAddress();
  } else if (!imuTrial && imuReady && motorPwmReady && (command == 'c' || command == 'C')) {
    recalibrateBenchIMU(ReferenceAction::RecalibrateGyro);
  }
}

void stopMotorRun(const char *message) {
  if (motorsArmed && testPulseActive) {
    if (!hasRollSummary) {
      firstRise = {roll, 0.0f, rateRoll, 0.0f, 0.0f, 0.0f, 0.0f};
      largestDeviation = firstRise;
      lastSample = firstRise;
    }
    benchStopMs = millis() - testStartedMs;
    missedAtPulseStop = missedSlots;
    benchStopRoll = roll;
    benchStopPitch = pitch;
    benchStopPitchAccel = pitchAcc;
    benchStopPitchRate = ratePitch;
    benchStopAccelG = accelMagnitudeG;
    snprintf(benchStopReason, sizeof(benchStopReason), "%s", message);
    finishBenchLog(benchStopMs, recoverySettledMs, benchStopReason);
    saveBenchLogPending = true;
  }
  testPulseActive = false;
  webOwnedPulse = false;
  testButtonsReady = false;
  integralRoll = 0.0f;
  integralPitch = 0.0f;
  iRoll = 0.0f;
  iPitch = 0.0f;
  clearPilotCommands();
  clearMotorCommands();
}

void disarmMotors(const char *message) {
  stopMotorRun(message);
  webPilotActive = false;
  motorsStoppedByR2 = false;
  throttleCenteredAfterR2 = false;
  motorsArmed = false;
  flightProfileArmed = false;
  failsafeActive = false;
  failsafeAtMinimum = false;
  radioReady = false;
  if (benchReferenceValid) showPadColor(0, 60, 220);
  else showPadColor(220, 130, 0);
}

void beginFailsafe(const char *reason) {
  if (!motorsArmed) return;

  requireArmRelease = true;
  disarmMotors(reason);
}

void resetRadioCalibration() {
  requireArmRelease = true;
  for (int i = 0; i < 4; i++) {
    radioCenterSum[i] = 0;
    radioCenterOffset[i] = 0;
    radioRaw[i] = 0;
    radioCommand[i] = 0;
  }
  radioCalCount = 0;
  radioCalibrated = false;
  radioReady = false;
  motorsArmed = false;
  flightProfileArmed = false;
  failsafeActive = false;
  failsafeAtMinimum = false;
  previousDisarmButton = false;
  lastRadioPacketMs = 0;
  lastThrottleUpdateUs = micros();
  clearPilotCommands();
  clearMotorCommands();
}

void onConnectedController(ControllerPtr ctl) {
  for (int i = 0; i < BP32_MAX_GAMEPADS; i++) {
    if (controllers[i] == nullptr) {
      controllers[i] = ctl;
      previousPilotDpad = ctl->dpad();
      if (webPilotActive) {
        radioCalibrated = false;
        radioCalCount = 0;
        std::fill_n(radioCenterSum, 4, 0);
        radioConnectedAtMs = lastRadioCalSampleMs = millis();
        return;
      }
      if (failsafeActive) {
        ctl->setColorLED(180, 180, 180); // PS4 conectado; aguardando centro dos sticks.
        return;
      }
      resetRadioCalibration();
      radioConnectedAtMs = millis();
      lastRadioCalSampleMs = radioConnectedAtMs;
      ctl->setColorLED(180, 180, 180); // PS4 conectado; aguardando centro dos sticks.
      return;
    }
  }
}

void onDisconnectedController(ControllerPtr ctl) {
  for (int i = 0; i < BP32_MAX_GAMEPADS; i++) {
    if (controllers[i] == ctl) {
      controllers[i] = nullptr;
      if (webPilotActive) {
        radioCalibrated = false;
        return;
      }
      if (motorsArmed) {
        beginFailsafe("[BANCADA] PS4 desconectado; PWM zerado.");
      } else {
        resetRadioCalibration();
      }
      return;
    }
  }
}

ControllerPtr getConnectedGamepad() {
  for (int i = 0; i < BP32_MAX_GAMEPADS; i++) {
    ControllerPtr ctl = controllers[i];
    if (ctl != nullptr && ctl->isConnected() && ctl->isGamepad()) return ctl;
  }
  return nullptr;
}

int16_t applyRadioDeadzone(int16_t value, int16_t deadzone) {
  int magnitude = abs((int)value);
  if (magnitude <= deadzone) return 0;
  int adjusted = (magnitude - deadzone) * 512 / (512 - deadzone);
  if (adjusted > 512) adjusted = 512;
  return (value < 0) ? -adjusted : adjusted;
}

bool radioAxesCenteredForCalibration() {
  for (int i = 0; i < 4; i++) {
    if (abs((int)radioRaw[i]) > RADIO_CENTER_LIMIT) return false;
  }
  return true;
}

bool benchStartAnglesReady(BenchPulseMode mode) {
  if (mode == BenchPulseMode::Normal) return fabsf(roll) <= 3.0f && fabsf(pitch) <= 3.0f;
  if (mode == BenchPulseMode::Pilot) {
    return benchReferenceValid && mahonyValid;
  }
  return axisCorrectionEnabled[0] && axisCorrectionEnabled[1] && mahonyValid && mahonyGravityConsistent;
}

void beginBenchPulse(bool fromWeb, BenchPulseMode mode) {
  brakeXY.reset();
  hoverWindow = {};
  hoverClipGuard = {};
  accelClipWindow = gyroClipWindow = false;
  traceCount = 0;
  nextTraceMs = 0;
  hasRollSummary = false;
  recoverySettledMs = 0;
  recoveryStableS = 0.0f;
  activePulseMode = mode;
  rateTestStepStartedMs = 0;
  pidInicializado = false;
  if (mode != BenchPulseMode::Normal) useMahony = true;
  updateControlAttitude();
  pulseStartRoll = roll;
  pulseStartPitch = pitch;
  pilotYawHoldDeg = mahonyAngles.yaw;

  pilotThrottle01 = 0.0f;
  resetVerticalPid();
  integralYaw = 0.0f;
  largestPulseCorrection = -1.0f;
  integralRoll = 0.0f;
  integralPitch = 0.0f;
  peakPitch = 0.0f;
  correctionLimitedSamples = 0;
  rejectedAccelSamples = 0;
  accelFaultBudgetS = 0.0f;
  rawAccelOutliers = 0;
  rawAccelFaultBudgetS = 0.0f;
  testStartedMs = millis();
  const WebGains g = currentWebGains();
  const float gains[11] = {g.angleR, g.kpR, g.kiR, g.kdR, g.angleP, g.kpP, g.kiP, g.kdP,
                           g.kpY, g.kiY, g.kdY};
  const bool recovery = mode == BenchPulseMode::Recovery;
  const float rateGain = recovery ? RECOVERY_RATE_GAIN :
      (mode == BenchPulseMode::Pilot
        ? (flightProfileArmed ? FLIGHT_STICK_RATE_GAIN : PILOT_STICK_RATE_GAIN)
        : 1.0f);
  beginBenchLog(testStartedMs, static_cast<uint8_t>(mode), fromWeb, flightProfileArmed, gains,
                rateGain,
                recovery ? RECOVERY_RATE_MAX_DPS : 0.0f, hoverInfo());
  nextBenchLogMs = 0;
  benchLogRemaining = BENCH_LOG_CAPACITY;
  missedAtPulseStart = missedSlots;
  testPulseActive = true;
  webOwnedPulse = fromWeb;
  benchStatus[0] = '\0';
  showPadColor(0, 210, 0);
}

void updatePilotTargets() {
  const float rollLimit = flightProfileArmed ? FLIGHT_TILT_COMMAND_DEG : MAX_ROLL_COMMAND_DEG;
  const float pitchLimit = flightProfileArmed ? FLIGHT_TILT_COMMAND_DEG : MAX_PITCH_COMMAND_DEG;
  const float yawRateLimit = flightProfileArmed ? FLIGHT_YAW_RATE_COMMAND_DPS : MAX_YAW_RATE_COMMAND_DPS;
  // Telemetria e limitacao de curso continuam no referencial fisico.
  const float rollOffset = flightProfileArmed ? pilotRollTrimDeg : 0.0f;
  const float pitchOffset = flightProfileArmed ? pilotPitchTrimDeg : 0.0f;
  pilotRollTargetDeg = constrain(STICK_SIGN_ROLL * (float(radioCommand[2]) / 512.0f) *
                                 rollLimit - rollOffset, -rollLimit, rollLimit);
  pilotPitchTargetDeg = constrain(STICK_SIGN_PITCH * (float(radioCommand[3]) / 512.0f) *
                                  pitchLimit - pitchOffset, -pitchLimit, pitchLimit);
  pilotYawRateTargetDps = STICK_SIGN_YAW * ((float)radioCommand[0] / 512.0f) * yawRateLimit;
}

static uint32_t encodePilotTrim(float roll, float pitch) {
  const uint32_t rollCode = uint32_t(lroundf(roll / PILOT_TRIM_STEP_DEG) + 20);
  const uint32_t pitchCode = uint32_t(lroundf(pitch / PILOT_TRIM_STEP_DEG) + 20);
  return 0x54530000u | (rollCode << 8) | pitchCode;
}

static void updatePilotTrimFromDpad(uint8_t dpad, bool allowed) {
  const uint8_t pressed = dpad & ~previousPilotDpad;
  previousPilotDpad = dpad;
  if (!allowed) return;
  const int rollSteps = int((pressed & DPAD_RIGHT) != 0) - int((pressed & DPAD_LEFT) != 0);
  const int pitchSteps = int((pressed & DPAD_UP) != 0) - int((pressed & DPAD_DOWN) != 0);
  const float previousRoll = pilotRollTrimDeg;
  const float previousPitch = pilotPitchTrimDeg;
  pilotRollTrimDeg = constrain(pilotRollTrimDeg + rollSteps * pilotDpadStepDeg,
                               -PILOT_TRIM_MAX_DEG, PILOT_TRIM_MAX_DEG);
  pilotPitchTrimDeg = constrain(pilotPitchTrimDeg + pitchSteps * pilotDpadStepDeg,
                                -PILOT_TRIM_MAX_DEG, PILOT_TRIM_MAX_DEG);
  if (pilotRollTrimDeg != previousRoll || pilotPitchTrimDeg != previousPitch) {
    pilotTrimStorage = encodePilotTrim(pilotRollTrimDeg, pilotPitchTrimDeg) == savedPilotTrim
        ? PilotTrimStorage::Saved : PilotTrimStorage::Pending;
  }
}

void updatePilotCommands(ControllerPtr ctl) {
  // Ordem Bluepad32: LX, LY, RX, RY.
  for (int i = 0; i < 4; i++) {
    int16_t corrected = radioRaw[i] - radioCenterOffset[i];
    radioCommand[i] = applyRadioDeadzone(corrected, RADIO_DEADZONE);
  }

  // MODE 2 adaptado para DualShock 4:
  // Stick direito X = Roll; direita positiva -> alvo de roll negativo.
  // Stick direito Y = Pitch; para frente/cima (RY negativo) -> nariz para baixo.
  // Stick esquerdo X = Yaw; direita positiva -> setpoint de yaw negativo,
  // pois o giroscopio do drORT mede giro fisico para a direita como negativo.
  // Stick esquerdo Y = throttle incremental; a integracao temporal ocorre
  // em updateIncrementalThrottle(), chamado a cada loop.
  // Sinal Bluepad32: LY negativo = stick para cima (aumenta);
  // LY positivo = stick para baixo (diminui); centro = manter.
  updatePilotTrimFromDpad(ctl->dpad(), flightProfileArmed && motorsArmed && testPulseActive &&
                         activePulseMode == BenchPulseMode::Pilot && !failsafeActive &&
                         !ctl->b() && !ctl->r2());
  updatePilotTargets();

  // Botao circulo = B no Bluepad32: desarmamento fisico imediato.
  bool disarmPressed = ctl->b();
  if (disarmPressed && !previousDisarmButton) {
    requireArmRelease = true;
    disarmMotors("[COMANDO] Botao circulo: DESARMADO.");
  }
  previousDisarmButton = disarmPressed;

  if (ctl->r2()) {
    throttleCenteredAfterR2 = false;
    if (motorsArmed && !motorsStoppedByR2) {
      stopMotorRun("[COMANDO] R2: PWM zerado; armado.");
      motorsStoppedByR2 = true;
      snprintf(benchStatus, sizeof(benchStatus), "R2: motores parados. Solte R2, centralize e suba o analogico esquerdo.");
    }
    testButtonsReady = false;
    if (ctl->a()) requireArmRelease = true;
    return;
  }

  if (motorsStoppedByR2) {
    if (radioCommand[1] == 0) {
      throttleCenteredAfterR2 = true;
    } else if (throttleCenteredAfterR2) {
      throttleCenteredAfterR2 = false;
      if (radioCommand[1] < 0 && !disarmPressed && !ctl->a() &&
          motorsArmed && radioReady && motorPwmReady && imuReady &&
          consecutiveImuErrors == 0 && benchStartAnglesReady(BenchPulseMode::Pilot)) {
        motorsStoppedByR2 = false;
        beginBenchPulse(false, BenchPulseMode::Pilot);
        lastThrottleUpdateUs = micros();
      }
    }
    return;
  }

  bool sticksNeutral = true;
  for (int i = 0; i < 4; i++) {
    if (abs((int)radioCommand[i]) > 30) sticksNeutral = false;
  }

  const bool calibrationButton = ctl->y();
  if (calibrationButton && !previousCalibrationButton && !motorsArmed &&
      !disarmPressed && !ctl->a()) {
    calibrationRequested = true;
    requestedReference = ctl->l1() ? ReferenceAction::SaveGround : ReferenceAction::RecalibrateGyro;
  }
  previousCalibrationButton = calibrationButton;

  const bool armButton = ctl->a(); // Cruz (X) no DualShock 4.
  const bool freshArmPress = armButton && !requireArmRelease;
  if (!armButton) requireArmRelease = false;
  const char *armBlock = nullptr;
  if (!benchReferenceValid) {
    armBlock = "deixe o drone imovel e aperte triangulo";
  } else if (!mahonyValid) armBlock = "Mahony invalido: recalibre o giroscopio";
  else if (!motorPwmReady || consecutiveImuErrors != 0) armBlock = "falha IMU/PWM";
  else if (!radioReady) armBlock = "radio ainda nao pronto";
  else if (disarmPressed) armBlock = "solte o circulo";

  else if (pilotThrottle01 > 0.001f) armBlock = "throttle precisa estar em zero";
  else if (radioCommand[1] != 0) armBlock = "voo: centralize o throttle";

  const bool pilotPressed = ctl->r1() && !ctl->l1();
  const bool pulsePressed = pilotPressed;
  if (motorsArmed && !pulsePressed) testButtonsReady = true;
  if (motorsArmed && !testPulseActive && testButtonsReady && pulsePressed) {
    testButtonsReady = false;
    constexpr BenchPulseMode mode = BenchPulseMode::Pilot;
    const char *pulseBlock = nullptr;
    if (disarmPressed || armButton) {
      pulseBlock = "solte X e circulo antes de iniciar";
    } else if (flightProfileArmed && radioCommand[1] != 0) {
      pulseBlock = "voo: centralize o throttle";
    } else if (!benchReferenceValid || (useMahony && !mahonyValid) || consecutiveImuErrors != 0) {
      pulseBlock = "confira a IMU e o repouso capturado";
    } else if (!benchStartAnglesReady(mode)) {
      pulseBlock = "recalibre o giroscopio para iniciar";
    }
    if (!pulseBlock) {
      beginBenchPulse(false, mode);
    } else {
      showPadColor(220, 0, 0);
      snprintf(benchStatus, sizeof(benchStatus), "Ensaio: %s", pulseBlock);
    }
  }

  if (testPulseActive && activePulseMode != BenchPulseMode::Pilot && !sticksNeutral) {
    requireArmRelease = true;
    disarmMotors("[DOIS-EIXOS] Analogico deslocado; PWM zerado.");
    return;
  }
  if (!freshArmPress) return;
  requireArmRelease = true;
  if (motorsArmed) return;
  if (armBlock) {
    showPadColor(220, 0, 0);
    snprintf(benchStatus, sizeof(benchStatus), "Armamento: %s", armBlock);
    return;
  }

  hasRollSummary = false;
  flightProfileArmed = true;
  motorsArmed = true;
  groundTurnPending = false;
  if (flightProfileArmed && !groundReferenceSaved) {
    snprintf(benchStatus, sizeof(benchStatus), "Voo armado com referencia temporaria");
  } else {
    benchStatus[0] = '\0';
  }
  showPadColor(0, 210, 0);
}

void updateIncrementalThrottle() {
  // Integrador do throttle fisico e rampa temporizada do failsafe.
  uint32_t nowUs = micros();
  if (lastThrottleUpdateUs == 0) {
    lastThrottleUpdateUs = nowUs;
    return;
  }

  uint32_t elapsedUs = nowUs - lastThrottleUpdateUs;
  lastThrottleUpdateUs = nowUs;

  // Limita dt para evitar saltos grandes apos uma pausa do loop.
  float dt = elapsedUs * 0.000001f;
  if (dt > 0.020f) dt = 0.020f;

  if (failsafeActive) {
    // Mantem o PID ativo e reduz a base ate 15% do PWM total.
    // Ao chegar ao minimo, permanece nesse valor: sem sensor de pouso,
    // nao e seguro cortar os motores automaticamente por tempo.
    if (!failsafeAtMinimum) {
      const float failsafeMinThrottle = FAILSAFE_MIN_PWM / pilotBaseLimit();
      pilotThrottle01 -= FAILSAFE_THROTTLE_RAMP_PER_SECOND * dt;
      if (pilotThrottle01 <= failsafeMinThrottle) {
        pilotThrottle01 = failsafeMinThrottle;
        failsafeAtMinimum = true;
      }
    }
    return;
  }

  if (!radioReady || !motorsArmed) {
    pilotThrottle01 = 0.0f;
    return;
  }

  // Bluepad32: LY negativo = stick para cima; LY positivo = para baixo.
  float throttleInput = -(float)radioCommand[1] / 512.0f;
  throttleInput = constrain(throttleInput, -1.0f, 1.0f);

  float flightThrottleRate = throttleInput < 0.0f
      ? FLIGHT_THROTTLE_DOWN_PWM_PER_SECOND : FLIGHT_THROTTLE_UP_PWM_PER_SECOND;
  if (flightProfileArmed && !webPilotActive && throttleInput > 0.0f) {
    // So dispara ao sair do zero. Mantem a parada e a retomada do R2.
    if (motorsStoppedByR2) return;
    if (pilotThrottle01 <= 0.0f) {
      if (throttleInput < PS4_START_INPUT) return;
      pilotThrottle01 = PS4_START_PWM / FLIGHT_PWM_MAX;
      return;
    }
    // Reduz continuamente a aceleracao extra antes da faixa de sustentacao.
    const float base = pilotThrottle01 * FLIGHT_PWM_MAX;
    const float boost = constrain((PS4_BOOST_END_PWM - base) /
        (PS4_BOOST_END_PWM - PS4_BOOST_FADE_PWM), 0.0f, 1.0f);
    flightThrottleRate += boost * (PS4_FAST_UP_PWM_PER_SECOND - FLIGHT_THROTTLE_UP_PWM_PER_SECOND);
  }
  const float throttleRate = flightProfileArmed ? flightThrottleRate / pilotBaseLimit()
                                                 : THROTTLE_RATE_PER_SECOND;
  pilotThrottle01 += throttleInput * throttleRate * dt;
  pilotThrottle01 = constrain(pilotThrottle01, 0.0f, 1.0f);
}

void updateRadio() {
  // BP32.update() sincroniza os estados e dispara callbacks de conexao.
  bool newData = BP32.update();
  uint32_t now = millis();

  // O failsafe e travado: reconectar nao retoma o voo.
  // O botao circulo continua habilitado para desarmar depois do pouso.
  if (failsafeActive) {
    if (newData) {
      for (int i = 0; i < BP32_MAX_GAMEPADS; i++) {
        ControllerPtr ctl = controllers[i];
        if (ctl == nullptr || !ctl->isConnected() || !ctl->isGamepad() || !ctl->hasData()) continue;

        lastRadioPacketMs = now;
        bool disarmPressed = ctl->b();
        if (disarmPressed && !previousDisarmButton) {
    requireArmRelease = true;
          disarmMotors("[FAILSAFE] Desarme manual solicitado pelo botao circulo.");
        }
        previousDisarmButton = disarmPressed;
        break;
      }
    }
    radioReady = false;
    return;
  }

  if (newData) {
    for (int i = 0; i < BP32_MAX_GAMEPADS; i++) {
      ControllerPtr ctl = controllers[i];
      if (ctl == nullptr || !ctl->isConnected() || !ctl->isGamepad() || !ctl->hasData()) continue;

      radioRaw[0] = (int16_t)ctl->axisX();
      radioRaw[1] = (int16_t)ctl->axisY();
      radioRaw[2] = (int16_t)ctl->axisRX();
      radioRaw[3] = (int16_t)ctl->axisRY();
      lastRadioPacketMs = now;

      if (!radioCalibrated) {
        if (now - radioConnectedAtMs < RADIO_CAL_DELAY_MS) break;

        // Impede calibracao se o usuario estiver segurando um stick fora do centro.
        if (!radioAxesCenteredForCalibration()) {
          for (int j = 0; j < 4; j++) radioCenterSum[j] = 0;
          radioCalCount = 0;
          break;
        }

        if (now - lastRadioCalSampleMs >= RADIO_CAL_INTERVAL_MS) {
          lastRadioCalSampleMs = now;
          for (int j = 0; j < 4; j++) radioCenterSum[j] += radioRaw[j];
          radioCalCount++;

          if (radioCalCount >= RADIO_CAL_SAMPLES) {
            for (int j = 0; j < 4; j++) {
              radioCenterOffset[j] = (int16_t)(radioCenterSum[j] / RADIO_CAL_SAMPLES);
            }
            radioCalibrated = true;
            if (benchReferenceValid) ctl->setColorLED(0, 60, 220);
            else ctl->setColorLED(220, 130, 0);
          }
        }
        break;
      }

      radioReady = true;
      updatePilotCommands(ctl);
      break; // Somente um controle e usado.
    }
  }

  ControllerPtr ctl = getConnectedGamepad();
  bool dataFresh = (ctl != nullptr) && radioCalibrated &&
                   (lastRadioPacketMs != 0) &&
                   ((uint32_t)(now - lastRadioPacketMs) <= RADIO_TIMEOUT_MS);

  if (!dataFresh) {
    if (motorsArmed) {
      beginFailsafe("[BANCADA] Sem dados do PS4 por 300 ms; PWM zerado.");
    } else {
      radioReady = false;
      clearPilotCommands();
      clearMotorCommands();
    }
  } else {
    radioReady = true;
  }
}

// =====================================================
// CALIBRACAO
// =====================================================

bool validGroundReference(const GroundReference &reference) {
  return reference.imuId == mpuID && fabsf(reference.roll) <= 45.0f && fabsf(reference.pitch) <= 45.0f;
}

uint64_t packGroundReference(const GroundReference &reference) {
  const uint32_t roll = lroundf(reference.roll * 100.0f) + 4500;
  const uint32_t pitch = lroundf(reference.pitch * 100.0f) + 4500;
  return (uint64_t(reference.imuId) << 32) | (uint64_t(roll) << 16) | pitch;
}

GroundReference unpackGroundReference(uint64_t value) {
  const int32_t roll = int32_t((value >> 16) & 0xffff) - 4500;
  const int32_t pitch = int32_t(value & 0xffff) - 4500;
  return {uint32_t(value >> 32), roll / 100.0f, pitch / 100.0f};
}

void loadGroundReference() {
  uint64_t packed = 0;
  if (readGroundFile(packed)) {
    const GroundReference reference = unpackGroundReference(packed);
    if (validGroundReference(reference)) {
      groundReference = reference;
      groundReferenceSaved = true;
      return;
    }
  }
  nvs_handle_t handle;
  if (nvs_open(BENCH_NAMESPACE, NVS_READONLY, &handle) == ESP_OK) {
    const esp_err_t error = nvs_get_u64(handle, GROUND_KEY, &packed);
    nvs_close(handle);
    if (error == ESP_OK) {
      const GroundReference reference = unpackGroundReference(packed);
      if (validGroundReference(reference)) {
        groundReference = reference;
        groundReferenceSaved = true;
        return;
      }
    }
  }

  Preferences storage;
  if (!storage.begin("drort-level", true)) return;
  GroundReference reference{};
  const size_t size = storage.getBytes("ground-v1", &reference, sizeof(reference));
  storage.end();
  if (size == sizeof(reference) && validGroundReference(reference)) {
    groundReference = reference;
    groundReferenceSaved = true;
  }
}

bool saveGroundReference(const GroundReference &reference) {
  if (!validGroundReference(reference)) {
    snprintf(benchStatus, sizeof(benchStatus), "Falha na calibracao: confira o nivel do chao");
    return false;
  }
  const uint64_t packed = packGroundReference(reference);
  const char *error = storeGroundFile(packed);
  if (error) {
    snprintf(benchStatus, sizeof(benchStatus), "%s", error);
    return false;
  }
  groundReference = unpackGroundReference(packed);
  groundReferenceSaved = true;
  return true;
}

void initializeAttitude(float initialRoll, float initialPitch, float acceleration) {
  restAccelG = acceleration;
  verticalAcceleration = 0.0f;
  accelWindowCount = 0;
  accelWindowIndex = 0;
  zeroRollAcc = groundReferenceSaved ? groundReference.roll : initialRoll;
  zeroPitchAcc = groundReferenceSaved ? -groundReference.pitch : initialPitch;
  complementaryRoll = normalizeAngle(initialRoll - zeroRollAcc);
  complementaryPitch = normalizeAngle(initialPitch - zeroPitchAcc);
  mahony.reset(initialRoll, initialPitch, zeroRollAcc, zeroPitchAcc, mahonyAngles);
  webYawRelative = mahonyAngles.yaw;
  mahonyValid = true;
  updateControlAttitude();
  mahonyGravityConsistent = true;
  integralRoll = integralPitch = integralYaw = 0.0f;
  pidInicializado = false;
  benchReferenceValid = true;
  ++benchReferenceVersion;
}

bool captureRestImu(int samplesToCollect, float (&means)[6]) {
  int16_t minimum[6] = {32767, 32767, 32767, 32767, 32767, 32767};
  int16_t maximum[6] = {-32768, -32768, -32768, -32768, -32768, -32768};
  int32_t sums[6]{};

  for (int i = 0; i < samplesToCollect; i++) {

    int16_t ax, ay, az;
    int16_t gx, gy, gz;

    if (!readIMU(ax, ay, az, gx, gy, gz)) {
      snprintf(benchStatus, sizeof(benchStatus), "Falha na calibracao: leitura da IMU");
      return false;
    }

    const int16_t samples[6] = {ax, ay, az, gx, gy, gz};
    for (int axis = 0; axis < 6; axis++) {
      sums[axis] += samples[axis];
      if (samples[axis] < minimum[axis]) minimum[axis] = samples[axis];
      if (samples[axis] > maximum[axis]) maximum[axis] = samples[axis];
    }
    delay(5);
  }

  for (int axis = 0; axis < 6; axis++) {
    const float spread = float(maximum[axis]) - float(minimum[axis]);
    if (spread > (axis < 3 ? 0.12f * ACC_SCALE : 8.0f * GYRO_SCALE)) {
      snprintf(benchStatus, sizeof(benchStatus), "Falha na calibracao: deixe o drone imovel e tente novamente");
      return false;
    }
    means[axis] = float(sums[axis]) / samplesToCollect;
  }
  return true;
}

bool calibrateIMU(ReferenceAction action) {
  const bool saveLevel = action == ReferenceAction::SaveGround;
  benchReferenceValid = false;
  mahonyValid = false;
  float means[6];
  delay(saveLevel ? 2000 : 500);
  if (!captureRestImu(saveLevel ? CALIBRATION_SAMPLES : 400, means)) return false;

  const float meanAX = (means[0] - accelOffsets[0]) / ACC_SCALE;
  const float meanAY = (means[1] - accelOffsets[1]) / ACC_SCALE;
  const float meanAZ = (means[2] - accelOffsets[2]) / ACC_SCALE;

  float initialRoll, initialPitch;
  calculateAngles(meanAX, meanAY, meanAZ, initialRoll, initialPitch);
  const float acceleration = sqrtf(meanAX * meanAX + meanAY * meanAY + meanAZ * meanAZ);
  if (!isfinite(acceleration) || acceleration < 0.85f || acceleration > 1.15f ||
      (saveLevel && meanAZ < 0.7071f * acceleration)) {
    snprintf(benchStatus, sizeof(benchStatus), "Falha na calibracao: confira repouso e posicao do drone");
    return false;
  }
  // A referencia na flash preserva o sinal antigo para ler calibracoes existentes.
  const bool storageOk = !saveLevel || saveGroundReference({mpuID, initialRoll, -initialPitch});
  if (!storageOk && !groundReferenceSaved) return false;
  if (saveLevel && storageOk && (accelGroundNeedsSave || groundFromTwoPoses)) {
    if (const char *error = markAccelGroundSaved()) {
      groundReferenceSaved = false;
      snprintf(benchStatus, sizeof(benchStatus), "%s", error);
      return false;
    }
  }

  gyroOffsetX = means[3];
  gyroOffsetY = means[4];
  gyroOffsetZ = means[5];
  yawBiasDps = yawStillTimeS = 0.0f;
  initializeAttitude(initialRoll, initialPitch, acceleration);
  if (storageOk) {
    snprintf(benchStatus, sizeof(benchStatus), "%s", saveLevel ? "Nivel do chao gravado na flash"
        : groundReferenceSaved ? "Giroscopio recalibrado. Nivel do chao preservado"
                               : "Giroscopio recalibrado. Referencia temporaria ativa");
  }

  return storageOk;
}

// =====================================================
// PID INTERNO DE VELOCIDADE
// =====================================================

float pilotLevelCorrection(float angleError, float maxCorrection) {
  return constrain(PILOT_LEVEL_PWM_PER_DEG * angleError, -maxCorrection, maxCorrection);
}

float ratePID(
  float error,
  float measuredRate,
  float dt,
  float kp,
  float ki,
  float kd,
  float outputLimit,
  float proportionalOffset,
  float integralLimit,
  float integralScale,
  float &integral,
  float &previousRate,
  float &filteredDerivative,
  float &pTerm,
  float &iTerm,
  float &dTerm
) {

  pTerm = kp * error + proportionalOffset;

  // Filtra a derivada da medicao para atenuar o ruido no termo D.
  if (dt > 0.0001f && pidInicializado) {
    const float derivative = (measuredRate - previousRate) / dt;
    filteredDerivative += dt / (RATE_D_FILTER_TAU_S + dt) * (derivative - filteredDerivative);
  } else {
    filteredDerivative = 0.0f;
  }

  dTerm = -kd * filteredDerivative;

  float candidateIntegral =
    constrain(
      integral + error * dt * integralScale,
      -integralLimit,
      integralLimit
    );

  float candidateOutput =
    pTerm + ki * candidateIntegral + dTerm;

  // Anti-windup
  const float integralChange = ki * (candidateIntegral - integral);
  bool pushingHigh =
    candidateOutput > outputLimit && integralChange > 0.0f;

  bool pushingLow =
    candidateOutput < -outputLimit && integralChange < 0.0f;

  if (ki != 0.0f && !pushingHigh && !pushingLow) {
    integral = candidateIntegral;
  }

  iTerm = ki * integral;

  previousRate = measuredRate;

  float output = pTerm + iTerm + dTerm;

  return constrain(
    output,
    -outputLimit,
    outputLimit
  );
}

// =====================================================
// MIXER X / SAIDAS DOS MOTORES
// =====================================================

static float pilotPitchExtraMargin(float collective) {
  if (pilotThrottle01 <= 0.0f || !axisCorrectionEnabled[1]) return 0.0f;
  const float stickFraction = fminf(1.0f, fabsf(float(radioCommand[3])) / 512.0f);
  // Reserva proporcional ao stick. Some continuamente quando o throttle vai a zero.
  return stickFraction * fminf(18.0f, 0.40f * collective);
}

void calculateMotorMixer(bool recovering, bool rateStepActive) {
  const bool active = motorsArmed && radioReady && testPulseActive;
  const bool pilot = active && activePulseMode == BenchPulseMode::Pilot;
  motorBasePWM = pilot ? pilotCollectivePWM() : (active ? TEST_BASE_LOW : 0.0f);
  if (active && rateStepActive) {
    motorBasePWM = RATE_TEST_BASE_PWM;
  } else if (active && recovering) {
    motorBasePWM = fmaxf(motorBasePWM, fabsf(correctionRoll) + fabsf(correctionPitch));
  }
  // Posicao na PCB (vista de cima, frente = Q3/Q4): M3 frente esq., M4 frente dir.,
  // M2 tras esq., M1 tras dir. (Mn e acionado pelo MOSFET Qn).
  const float outputLimit = motorOutputLimit();
  if (pilot) {
    const float yawRoom = fmaxf(0.0f, pilotCorrectionMargin(motorBasePWM)
        - fabsf(correctionRoll) - fabsf(correctionPitch));
    const float yaw = constrain(YAW_MIXER_SIGN * correctionYaw, -yawRoom, yawRoom);
    appliedYaw = yaw;
    const float mix[4] = {correctionRoll - correctionPitch - yaw, -correctionRoll - correctionPitch + yaw,
                          -correctionRoll + correctionPitch - yaw, correctionRoll + correctionPitch + yaw};
    float hi = mix[0];
    float lo = mix[0];
    for (uint8_t i = 1; i < 4; ++i) {
      hi = fmaxf(hi, mix[i]);
      lo = fminf(lo, mix[i]);
    }
    const float pitchMargin = pilotPitchExtraMargin(motorBasePWM);
    const float boost = fminf(pitchMargin, fmaxf(0.0f, -lo - motorBasePWM));
    motorBasePWM = fminf(motorBasePWM + boost, outputLimit - hi);
    for (uint8_t i = 0; i < 4; ++i) {
      motorCommandPWM[i] = active ? constrain(motorBasePWM + mix[i], 0.0f, outputLimit) : 0.0f;
    }
    return;
  }
  appliedYaw = 0.0f;
  const float correction[4] = {correctionRoll - correctionPitch, -correctionRoll - correctionPitch,
                               -correctionRoll + correctionPitch, correctionRoll + correctionPitch};
  for (uint8_t i = 0; i < 4; ++i) {
    motorCommandPWM[i] = active ? constrain(motorBasePWM + correction[i], 0.0f, outputLimit) : 0.0f;
  }
}

// =====================================================
// ATUALIZACAO DO ESTIMADOR E PID
// =====================================================

void resetVerticalPid() {
  verticalGapS = verticalSlowAccel = 0.0f;
  verticalAssistPWM = verticalAccelerationFiltered = verticalSpeedEstimate = 0.0f;
  verticalIntegralPWM = verticalDerivative = verticalRequestedPWM = 0.0f;
  verticalPidActive = false;
}

void updateVerticalAssist(bool piloting, bool trustedAccel, float dt) {
  // O ajuste vertical usa a margem restante da base manual.
  constexpr float maxTiltDeg = 20.0f;
  // Amortece variacoes recentes de velocidade. A IMU nao mede altura.
  // A banda do PID nao deve eliminar o sinal antes de integrar a velocidade.
  constexpr float filterTauS = 0.12f;
  constexpr float deadbandMps2 = 0.08f;
  constexpr float speedNoiseMps2 = 0.025f;
  constexpr float derivativeTauS = 0.20f;
  constexpr float integralDecayTauS = 1.0f;
  constexpr float slewPwmPerSecond = 20.0f;
  constexpr float speedDecayTauS = 1.10f;
  constexpr float speedDeadbandMps = 0.012f;
  constexpr float brakeGain = 16.0f;
  constexpr float maxBrakePwm = 10.0f;
  const bool invalidState = motorsStoppedByR2 || !isfinite(dt) || dt < 0.001f || dt > 0.020f ||
      !isfinite(leveling.tilt) || !isfinite(pilotThrottle01);
  verticalBlock = (!verticalAssistEnabled ? 1 : 0) | (radioCommand[1] ? 2 : 0) |
      (!trustedAccel ? 4 : 0) | (leveling.tilt > maxTiltDeg ? 8 : 0) |
      (pilotThrottle01 <= 0 ? 16 : 0) |
      ((!piloting || !flightProfileArmed || !motorsArmed || !radioReady || failsafeActive ||
         invalidState || !useMahony || !mahonyValid || !isfinite(verticalAcceleration)) ? 32 : 0) |
      (hoverClipGuard.remaining ? 64 : 0);
  // Corte imediato em falha, saturacao da IMU, R2, perda de radio ou inclinacao alta.
  if (!verticalAssistEnabled || !piloting || !flightProfileArmed || !motorsArmed ||
      !radioReady || failsafeActive || invalidState || !useMahony || !mahonyValid ||
      pilotThrottle01 <= 0.0f || hoverClipGuard.remaining ||
      leveling.tilt > maxTiltDeg || !isfinite(verticalAcceleration)) {
    resetVerticalPid();
    return;
  }
  if (!trustedAccel) {
    // Nunca aplicar PWM auxiliar nem acumular erro com uma leitura rejeitada.
    // Em lacunas breves, conservar apenas memoria atenuada do estimador.
    verticalGapS += dt;
    verticalPidActive = false;
    verticalAssistPWM = verticalRequestedPWM = verticalIntegralPWM = verticalDerivative = 0.0f;
    if (verticalGapS >= 0.040f || radioCommand[1] != 0) {
      resetVerticalPid();
    } else {
      verticalAccelerationFiltered *= 0.035f / (0.035f + dt);
      verticalSpeedEstimate *= 0.050f / (0.050f + dt);
    }
    return;
  }
  verticalGapS = 0.0f;

  const float previousAccel = verticalAccelerationFiltered;
  verticalAccelerationFiltered += dt / (filterTauS + dt) *
      (verticalAcceleration - verticalAccelerationFiltered);
  // Na estimativa de velocidade, atenua a parte persistente do sinal.
  // Um erro constante de gravidade nao deve sustentar o freio. Limita a
  // contribuicao de impulsos fortes e nunca inverte o sinal da aceleracao.
  verticalSlowAccel += dt / (1.0f + dt) *
      (constrain(verticalAccelerationFiltered, -0.35f, 0.35f) - verticalSlowAccel);
  // Na reversao, limita a compensacao ao modulo da propria leitura.
  const float offset = verticalSlowAccel * verticalAccelerationFiltered > 0.0f
      ? fabsf(verticalSlowAccel) : -fminf(fabsf(verticalSlowAccel), fabsf(verticalAccelerationFiltered));
  const float recentAccel = copysignf(fmaxf(0.0f,
      fabsf(verticalAccelerationFiltered) - offset - speedNoiseMps2),
      verticalAccelerationFiltered);
  // Impede que um impulso forte prolongue o freio alem da sua faixa util.
  constexpr float maxSpeed = speedDeadbandMps + maxBrakePwm / brakeGain;
  verticalSpeedEstimate = constrain((verticalSpeedEstimate + recentAccel * dt) *
      speedDecayTauS / (speedDecayTauS + dt), -maxSpeed, maxSpeed);
  if (radioCommand[1] != 0) {
    verticalAssistPWM = verticalRequestedPWM = verticalIntegralPWM = verticalDerivative = 0.0f;
    verticalPidActive = false;
    return;
  }
  const float excess = fmaxf(0.0f, fabsf(verticalAccelerationFiltered) - deadbandMps2);
  const float error = -copysignf(excess, verticalAccelerationFiltered);
  if (verticalPidActive) {
    const float slope = (verticalAccelerationFiltered - previousAccel) / dt;
    verticalDerivative += dt / (derivativeTauS + dt) * (slope - verticalDerivative);
  }
  verticalPidActive = true;
  const float proportional = verticalPidGains.kp * error;
  const float derivative = -verticalPidGains.kd * verticalDerivative;
  const float speedExcess = fmaxf(0.0f, fabsf(verticalSpeedEstimate) - speedDeadbandMps);
  const float braking = constrain(-copysignf(speedExcess, verticalSpeedEstimate) * brakeGain,
                                  -maxBrakePwm, maxBrakePwm);
  const float correctionWithoutIntegral = proportional + derivative + braking;
  // Integral com decaimento para reduzir o efeito de um vies persistente da IMU.
  const float manualBase = pilotThrottle01 * pilotBaseLimit();
  const float minCorrection = -manualBase;
  const float maxCorrection = fminf(pilotBaseLimit(), motorOutputLimit()) - manualBase;
  const float integralBase = constrain(
      verticalIntegralPWM * integralDecayTauS / (integralDecayTauS + dt),
      minCorrection, maxCorrection);
  const float candidate = constrain(integralBase + verticalPidGains.ki * error * dt,
                                    minCorrection, maxCorrection);
  const float delta = candidate - integralBase;
  const float total = correctionWithoutIntegral + candidate;
  const bool saturating = (total > maxCorrection && delta > 0.0f) ||
                          (total < minCorrection && delta < 0.0f);
  verticalIntegralPWM = saturating ? integralBase : candidate;
  verticalRequestedPWM = correctionWithoutIntegral + verticalIntegralPWM;
  const float target = constrain(verticalRequestedPWM,
                                 minCorrection, maxCorrection);
  const float step = slewPwmPerSecond * dt;
  verticalAssistPWM = constrain(verticalAssistPWM, minCorrection, maxCorrection);
  verticalAssistPWM += constrain(target - verticalAssistPWM, -step, step);
}

bool updateControl(float dt) {
  const bool piloting = testPulseActive && activePulseMode == BenchPulseMode::Pilot;
  const bool rateTest = testPulseActive && isRateTest(activePulseMode);
  const uint32_t nowMs = millis();
  const uint32_t rateStepElapsed = nowMs - rateTestStepStartedMs;
  const bool rateStepActive = rateTest && rateTestStepStartedMs != 0 &&
      rateStepElapsed < RATE_TEST_STEP_MS + RATE_TEST_BRAKE_MS;
  const bool recovering = testPulseActive &&
      (activePulseMode == BenchPulseMode::Recovery || (rateTest && !rateStepActive));
  const bool useGravityVector = recovering || piloting || rateTest || imuTrial;

  int16_t ax, ay, az;
  int16_t gx, gy, gz;

  if (!readIMU(ax, ay, az, gx, gy, gz)) {
    hoverClipGuard.update(false, false);
    brakeXY.reset();
    resetVerticalPid();
    return false;
  }

  validReadings++;
  const bool accelClipped = abs(int(ax)) >= 32760 || abs(int(ay)) >= 32760 || abs(int(az)) >= 32760;
  const bool gyroClipped = abs(int(gx)) >= 32760 || abs(int(gy)) >= 32760 || abs(int(gz)) >= 32760;
  if (testPulseActive || imuTrial) {
    accelClipWindow |= accelClipped;
    gyroClipWindow |= gyroClipped;
  }
  webRawImu[0] = ax; webRawImu[1] = ay; webRawImu[2] = az;
  webRawImu[3] = gx; webRawImu[4] = gy; webRawImu[5] = gz;

  // Acelerometro em g
  float axG = (ax - accelOffsets[0]) / ACC_SCALE;
  float ayG = (ay - accelOffsets[1]) / ACC_SCALE;
  float azG = (az - accelOffsets[2]) / ACC_SCALE;
  accelMagnitudeG = sqrtf(axG * axG + ayG * ayG + azG * azG);

  // Angulos absolutos
  float absoluteRoll;
  float absolutePitch;

  calculateAngles(
    axG, ayG, azG,
    absoluteRoll,
    absolutePitch
  );

  // Remover referencia inicial
  rollAcc = normalizeAngle(
    absoluteRoll - zeroRollAcc
  );

  pitchAcc = normalizeAngle(
    absolutePitch - zeroPitchAcc
  );

  // Giroscopio conforme mapeamento validado
  rateRoll =
    (gy - gyroOffsetY) / GYRO_SCALE;

  ratePitch =
    (gyroOffsetX - gx) / GYRO_SCALE;

  // Eixo Z do giroscopio: velocidade angular de yaw em graus/s.
  // O PID de velocidade yaw usa o setpoint enviado pelo stick esquerdo X.
  const float measuredYaw = (gz - gyroOffsetZ) / GYRO_SCALE;
  const bool resting = !motorsArmed && benchReferenceValid &&
      fabsf(accelMagnitudeG - restAccelG) < 0.05f &&
      fabsf(rateRoll) < YAW_REST_MAX_DPS && fabsf(ratePitch) < YAW_REST_MAX_DPS &&
      fabsf(measuredYaw) < YAW_REST_MAX_DPS;
  if (resting) {
    yawStillTimeS = fminf(YAW_STILL_TIME_S, yawStillTimeS + dt);
    if (yawStillTimeS >= YAW_STILL_TIME_S) {
      yawBiasDps += dt / (YAW_BIAS_TAU_S + dt) * (measuredYaw - yawBiasDps);
    }
  } else {
    yawStillTimeS = 0.0f;
  }
  rateYaw = measuredYaw - yawBiasDps;
  if (benchReferenceValid) webYawRelative = normalizeAngle(webYawRelative + rateYaw * dt);

  // Predicao pelo giro; gravidade so corrige a predicao quando coerente.
  const float predictedRoll = normalizeAngle(complementaryRoll + rateRoll * dt);
  const float predictedPitch = normalizeAngle(complementaryPitch + ratePitch * dt);
  accelWindow[0][accelWindowIndex] = axG;
  accelWindow[1][accelWindowIndex] = ayG;
  accelWindow[2][accelWindowIndex] = azG;
  accelWindowIndex = (accelWindowIndex + 1) % ACCEL_WINDOW_SIZE;
  if (accelWindowCount < ACCEL_WINDOW_SIZE) accelWindowCount++;

  float rollInnovation = normalizeAngle(rollAcc - predictedRoll);
  float pitchInnovation = normalizeAngle(pitchAcc - predictedPitch);
  mahonyGravityConsistent = mahonyValid &&
      fabsf(accelMagnitudeG - restAccelG) <= TEST_ACCEL_MAG_TOLERANCE_G &&
      mahony.gravityMatches(axG, ayG, azG, accelMagnitudeG, TEST_ACCEL_MIN_ALIGNMENT);
  const bool rawConsistent = useGravityVector ? mahonyGravityConsistent :
      fabsf(accelMagnitudeG - restAccelG) <= TEST_ACCEL_MAG_TOLERANCE_G &&
      fabsf(rollInnovation) <= TEST_ACCEL_MAX_ANGLE_ERROR_DEG &&
      fabsf(pitchInnovation) <= TEST_ACCEL_MAX_ANGLE_ERROR_DEG;
  float filteredMagnitude = accelMagnitudeG;
  if ((testPulseActive || imuTrial) && accelWindowCount == ACCEL_WINDOW_SIZE) {
    const float x = medianAccelAxis(accelWindow[0]);
    const float y = medianAccelAxis(accelWindow[1]);
    const float z = medianAccelAxis(accelWindow[2]);
    float medianRoll, medianPitch;
    calculateAngles(x, y, z, medianRoll, medianPitch);
    filteredMagnitude = sqrtf(x * x + y * y + z * z);
    axG = x;
    ayG = y;
    azG = z;
    rollInnovation = normalizeAngle(medianRoll - zeroRollAcc - predictedRoll);
    pitchInnovation = normalizeAngle(medianPitch - zeroPitchAcc - predictedPitch);
  }
  const bool complementaryRejects =
      fabsf(rollInnovation) > TEST_ACCEL_MAX_ANGLE_ERROR_DEG ||
      fabsf(pitchInnovation) > TEST_ACCEL_MAX_ANGLE_ERROR_DEG;
  const bool accelMagnitudeRejected = fabsf(filteredMagnitude - restAccelG) > TEST_ACCEL_MAG_TOLERANCE_G;
  const bool rejectAccel = (testPulseActive || imuTrial) &&
      (accelMagnitudeRejected ||
       (useGravityVector ? !mahony.gravityMatches(axG, ayG, azG, filteredMagnitude, TEST_ACCEL_MIN_ALIGNMENT)
                   : complementaryRejects));
  float accelWeight = 0.0f;
  if (!rejectAccel) {
    const float nominalAccelWeight = 1.0f - complementaryAlpha;
    // Para alpha experimental fora de [0, 1], use o peso assinado direto.
    accelWeight = nominalAccelWeight;
    if (complementaryAlpha >= 0.0f && complementaryAlpha <= 1.0f) {
      accelWeight = (dt * nominalAccelWeight) /
          (COMPLEMENTARY_PERIOD_S * complementaryAlpha + dt * nominalAccelWeight);
    }
  }
  const float nextComplementaryRoll = predictedRoll + accelWeight * rollInnovation;
  const float nextComplementaryPitch = predictedPitch + accelWeight * pitchInnovation;
  if (isfinite(nextComplementaryRoll) && isfinite(nextComplementaryPitch)) {
    complementaryRoll = normalizeAngle(nextComplementaryRoll);
    complementaryPitch = normalizeAngle(nextComplementaryPitch);
  } else if (!useMahony && motorsArmed) {
    requireArmRelease = true;
    disarmMotors("[IMU-CHECK] Calculo do complementar nao finito; PWM zerado.");
    return true;
  }

  const bool trustedAccel = !rejectAccel && !accelMagnitudeRejected;
  const bool blockClip = hoverClipGuard.update(accelClipped || gyroClipped, trustedAccel);
  // Independente da duracao do CSV. Em H calcula a resposta simulada,
  // com as saidas inibidas. No voo, libera o piloto ao mover os sticks.
  const bool xyFlight = xyEnabled && piloting && flightProfileArmed && motorsArmed &&
      radioReady && !motorsStoppedByR2 && !failsafeActive && pilotThrottle01 > 0.0f &&
      axisCorrectionEnabled[0] && axisCorrectionEnabled[1];
  const bool neutralXY = !radioCommand[0] && !radioCommand[1] && !radioCommand[2] && !radioCommand[3];
  const bool xyValid = (imuTrial || xyFlight) && useMahony && benchReferenceValid &&
      mahonyValid && trustedAccel && !blockClip && leveling.tilt < 15.0f &&
      fabsf(rateRoll) < 80.0f && fabsf(ratePitch) < 80.0f && fabsf(rateYaw) < 80.0f;
  brakeXY.update(mahony, xyValid, imuTrial || neutralXY, dt,
                 -ratePitch, rateRoll, rateYaw, axG, ayG, azG, restAccelG);
  if (benchReferenceValid && mahonyValid) {
    const bool trustGravity = trustedAccel && !accelClipped;
    mahonyValid = mahony.update(-ratePitch, rateRoll, rateYaw, axG, ayG, azG,
                                trustGravity, dt, mahonyAngles);
    if (mahonyValid) {
      // Usa a gravidade medida em repouso para compensar o desvio de escala.
      const float projectedG = mahony.projectAccelerationUp(axG, ayG, azG);
      verticalAcceleration = (projectedG / restAccelG - 1.0f) * STANDARD_GRAVITY;
    }
  }
  if (useMahony && benchReferenceValid && !mahonyValid && motorsArmed) {
    requireArmRelease = true;
    disarmMotors("[IMU-CHECK] Mahony invalido; PWM zerado.");
    return true;
  }
  updateControlAttitude();
  if (!mahonyValid || !(leveling.tilt < 15.0f)) brakeXY.reset();
  updateVerticalAssist(piloting, trustedAccel && !blockClip, dt);
  if (useMahony && mahonyValid) mahony.bodyRates(rateRoll, ratePitch, rateYaw);
  float axWorld = 0, ayWorld = 0;
  const bool logMotion = (testPulseActive || imuTrial) && benchLogRemaining && mahonyValid;
  if (logMotion) {
    mahony.projectHorizontal(axG, ayG, azG, axWorld, ayWorld);
    axWorld *= STANDARD_GRAVITY / restAccelG;
    ayWorld *= STANDARD_GRAVITY / restAccelG;
  }
  if (imuOnly) {
    if (imuTrial && logMotion) {
      hoverWindow.add(dt, axWorld, ayWorld, verticalAcceleration, rateRoll, ratePitch, false,
                      rejectAccel, true, false, verticalBlock, motorCommandPWM, 0, 0);
      recordBenchSample(dt, false, rejectAccel, accelMagnitudeRejected);
    }
    return true;
  }
  if (rateStepActive && !mahony.rateTestPoseWithin(RATE_TEST_MIN_POSE_ALIGNMENT)) {
    requireArmRelease = true;
    disarmMotors("[TAXA] Deslocamento desde a partida excedeu 12 graus; PWM zerado.");
    return true;
  }

  if (testPulseActive) {
    if (rawConsistent) {
      rawAccelFaultBudgetS = fmaxf(0.0f, rawAccelFaultBudgetS - 0.5f * dt);
    } else {
      if (rawAccelOutliers < UINT16_MAX) rawAccelOutliers++;
      rawAccelFaultBudgetS += dt;
    }
    if (rejectAccel) {
      if (rejectedAccelSamples < UINT16_MAX) rejectedAccelSamples++;
      accelFaultBudgetS += dt;
    } else {
      // No modo piloto, o corte exige rejeicao filtrada consecutiva.
      accelFaultBudgetS = piloting ? 0.0f : fmaxf(0.0f, accelFaultBudgetS - 0.5f * dt);
    }
    // Retorno e pilotado rejeitam picos brutos pela mediana e continuam pelo giro.
    const float accelFaultLimit = useGravityVector ? STABILIZATION_ACCEL_FAULT_BUDGET_S : TEST_ACCEL_FAULT_BUDGET_S;
    const bool filteredFault = accelFaultBudgetS >= accelFaultLimit;
    const bool rawFault = !useGravityVector && rawAccelFaultBudgetS >= TEST_RAW_ACCEL_FAULT_BUDGET_S;
    // O pilotado continua pelo giro quando a referencia de gravidade e rejeitada.
    if (filteredFault && (!piloting || failsafeActive)) {
      requireArmRelease = true;
      const char *reason = "[IMU-CHECK] Sinal filtrado incoerente; PWM zerado.";
      if (piloting) {
        reason = "[IMU-CHECK] Acelerometro incoerente por 0,50 s continuos; PWM zerado.";
      } else if (useGravityVector) {
        reason = "[IMU-CHECK] Tempo acumulado de rejeicao do acelerometro excedido; PWM zerado.";
      }
      disarmMotors(reason);
      return true;
    }
    if (rawFault) {
      requireArmRelease = true;
      disarmMotors("[IMU-CHECK] Excesso de picos brutos; PWM zerado.");
      return true;
    }
  }

  if (testPulseActive && activePulseMode == BenchPulseMode::Normal &&
      (fabsf(roll) >= TEST_CUTOFF_DEG || fabsf(pitch) >= TEST_CUTOFF_DEG)) {
    requireArmRelease = true;
    disarmMotors("[DOIS-EIXOS] Limite de inclinacao relativo ao repouso; PWM zerado.");
    return true;
  }

  const float weightStep = dt / AXIS_CORRECTION_TRANSITION_S;
  for (uint8_t i = 0; i < 3; ++i) {
    const float target = axisCorrectionEnabled[i] ? 1.0f : 0.0f;
    axisCorrectionWeight[i] = testPulseActive
        ? axisCorrectionWeight[i] + constrain(target - axisCorrectionWeight[i], -weightStep, weightStep)
        : target;
  }
  const float rollWeight = axisCorrectionWeight[0];
  const float pitchWeight = axisCorrectionWeight[1];
  const float yawWeight = axisCorrectionWeight[2];

  // PID EXTERNO: ANGULO

  errorAngleRoll = recovering ? leveling.rollError : -roll;
  errorAnglePitch = recovering ? leveling.pitchError : -pitch;
  if (piloting) {
    const float rollOffset = flightProfileArmed ? pilotRollTrimDeg : 0.0f;
    const float pitchOffset = flightProfileArmed ? pilotPitchTrimDeg : 0.0f;
    const float rollForPid = roll + rollOffset;
    const float pitchForPid = pitch + pitchOffset;
    // Converte também o alvo físico limitado para o referencial do PID.
    errorAngleRoll = (pilotRollTargetDeg + rollOffset + brakeXY.rollDeg) - rollForPid;
    errorAnglePitch = (pilotPitchTargetDeg + pitchOffset + brakeXY.pitchDeg) - pitchForPid;
  }

  rateSetpointRoll = KP_ANGLE_ROLL * errorAngleRoll;
  rateSetpointPitch = KP_ANGLE_PITCH * errorAnglePitch;
  if (rateStepActive) {
    const float direction = activePulseMode == BenchPulseMode::RatePositive ? 1.0f : -1.0f;
    const float target = rateStepElapsed < RATE_TEST_STEP_MS ? direction * RATE_TEST_TARGET_DPS : 0.0f;
    rateSetpointRoll = target;
    rateSetpointPitch = -target;
  }
  if (piloting) {
    // O ganho extra do stick cresce junto com o stick (antes ele entrava de uma vez
    // ao sair da zona morta e o drone dava um tranco).
    const float stickRateGain = flightProfileArmed ? FLIGHT_STICK_RATE_GAIN : PILOT_STICK_RATE_GAIN;
    const float rollStick = fminf(1.0f, fabsf(float(radioCommand[2])) / 512.0f);
    const float pitchStick = fminf(1.0f, fabsf(float(radioCommand[3])) / 512.0f);
    rateSetpointRoll *= 1.0f + (stickRateGain - 1.0f) * rollStick;
    rateSetpointPitch *= 1.0f + (stickRateGain - 1.0f) * pitchStick;
  }
  if (rollWeight == 0.0f) rateSetpointRoll = 0.0f;
  if (pitchWeight == 0.0f) rateSetpointPitch = 0.0f;
  if (recovering) {
    const float rateMagnitude = sqrtf(rateSetpointRoll * rateSetpointRoll +
                                      rateSetpointPitch * rateSetpointPitch);
    const float scale = rateMagnitude > RECOVERY_RATE_MAX_DPS / RECOVERY_RATE_GAIN
        ? RECOVERY_RATE_MAX_DPS / rateMagnitude : RECOVERY_RATE_GAIN;
    // Limita a taxa conjunta sem mudar a proporcao entre roll e pitch.
    rateSetpointRoll *= scale;
    rateSetpointPitch *= scale;
  } else {
    const bool manualFlight = piloting && flightProfileArmed;
    // Mesmo limite com e sem stick: o drone nao muda de comportamento ao soltar o analogico.
    const float rollRateLimit = manualFlight ? FLIGHT_MANUAL_TILT_RATE_LIMIT_DPS : MAX_RATE_SETPOINT;
    const float pitchRateLimit = manualFlight ? FLIGHT_MANUAL_TILT_RATE_LIMIT_DPS : MAX_RATE_SETPOINT;
    rateSetpointRoll = constrain(rateSetpointRoll, -rollRateLimit, rollRateLimit);
    rateSetpointPitch = constrain(rateSetpointPitch, -pitchRateLimit, pitchRateLimit);
  }

  // PID INTERNO: VELOCIDADE ANGULAR

  rateErrorRoll = rateSetpointRoll - rateRoll;
  rateErrorPitch = rateSetpointPitch - ratePitch;


  // YAW: o stick esquerdo horizontal comanda velocidade angular.
  // Convencao medida no drORT: giro para a direita = rateYaw negativo.
  // Por isso, stick para a direita gera setpoint negativo.
  const bool manualYaw = piloting && pilotYawRateTargetDps != 0.0f;
  rateSetpointYaw = piloting ? pilotYawRateTargetDps : 0.0f;
  if (manualYaw) pilotYawHoldDeg = mahonyAngles.yaw;
  // Com o stick neutro, freia a taxa medida sem perseguir o rumo integrado.
  rateErrorYaw = !manualYaw && fabsf(rateYaw) < YAW_NEUTRAL_DEADBAND_DPS
      ? 0.0f : rateSetpointYaw - rateYaw;
  const float yawLimit = piloting && flightProfileArmed
      ? FLIGHT_MANUAL_YAW_CORRECTION : MAX_YAW_CORRECTION;
  const float yawFeedforward = manualYaw ? YAW_FEEDFORWARD_PWM_PER_DPS * rateSetpointYaw : 0.0f;

  const bool integrate = motorsArmed && radioReady && testPulseActive &&
      (!piloting || pilotThrottle01 > 0.0f);
  if (recovering && integrate && recoverySettledMs == 0) {
    const bool awaitingRateStep = rateTest && rateTestStepStartedMs == 0;
    const float tiltLimit = awaitingRateStep ? RATE_TEST_ENTRY_TILT_DEG : 1.0f;
    const bool nearLevel = leveling.tilt <= tiltLimit && rateRoll * rateRoll + ratePitch * ratePitch <= 25.0f;
    recoveryStableS = nearLevel ? recoveryStableS + dt : 0.0f;
    if (recoveryStableS >= 0.2f) {
      if (awaitingRateStep) {
        mahony.captureRateTestPose();
        rateTestStepStartedMs = nowMs;
        recoveryStableS = 0.0f;
        integralRoll = integralPitch = 0.0f;
        nextBenchLogMs = 0;
      } else {
        recoverySettledMs = nowMs - testStartedMs;
        if (rateTest) {
          requireArmRelease = true;
          disarmMotors("[TAXA] Retorno ao nivel concluido; PWM zerado.");
          return true;
        }
      }
    }
  }
  const float collective = pilotCollectivePWM();
  const float combinedPilotLimit = PILOT_CORRECTION_FRACTION * motorOutputLimit();
  const float pilotRollLimit = fminf(combinedPilotLimit, pilotCorrectionMargin(collective));
  const float correctionLimit = rateStepActive ? RATE_TEST_MAX_CORRECTION_PWM
      : piloting ? fminf(combinedPilotLimit, pilotRollLimit + pilotPitchExtraMargin(collective))
      : (recovering ? RECOVERY_CORRECTION_MAX : TEST_CORRECTION_MAX);
  const float ratePidLimit = useGravityVector ? correctionLimit : MAX_CORRECTION;
  if (!integrate || rollWeight == 0.0f) integralRoll = 0.0f;
  if (!integrate || pitchWeight == 0.0f) integralPitch = 0.0f;
  float integralLimitRoll = RATE_INTEGRAL_LIMIT;
  float integralLimitPitch = RATE_INTEGRAL_LIMIT;
  float integralScale = 1.0f;
  if (recovering) {
    const float blend = constrain((RECOVERY_TRIM_START_DEG - leveling.tilt) /
        (RECOVERY_TRIM_START_DEG - RECOVERY_TRIM_FULL_DEG), 0.0f, 1.0f);
    const float limitPwm = RECOVERY_FAR_INTEGRAL_PWM +
        blend * (RECOVERY_NEAR_INTEGRAL_PWM - RECOVERY_FAR_INTEGRAL_PWM);
    integralLimitRoll = KI_RATE_ROLL != 0.0f ? limitPwm / fabsf(KI_RATE_ROLL) : 0.0f;
    integralLimitPitch = KI_RATE_PITCH != 0.0f ? limitPwm / fabsf(KI_RATE_PITCH) : 0.0f;
    integralRoll = constrain(integralRoll, -integralLimitRoll, integralLimitRoll);
    integralPitch = constrain(integralPitch, -integralLimitPitch, integralLimitPitch);
    // A integracao acelera perto do nivel somente quando a rotacao ja desacelerou.
    if (rateRoll * rateRoll + ratePitch * ratePitch <=
        RECOVERY_TRIM_MAX_RATE_DPS * RECOVERY_TRIM_MAX_RATE_DPS) {
      integralScale += blend * (RECOVERY_NEAR_INTEGRAL_SCALE - 1.0f);
    }
  }
  const bool pilotLeveling = piloting && integrate;
  // PRINCIPAL CORRECAO: antes este termo de nivelamento (2,5 PWM por grau, ate
  // 16 PWM) so existia com o stick no centro. Ao mexer o analogico ele sumia de uma
  // vez e o drone perdia a forca que o mantinha nivelado: caia para o lado
  // desbalanceado em vez de seguir o stick. Agora ele sempre puxa para o angulo
  // pedido pelo stick (zero no centro), sem descontinuidade.
  const bool pilotRollLeveling = pilotLeveling;
  const bool pilotPitchLeveling = pilotLeveling;
  const float rollAngleCorrection = pilotRollLeveling
      ? pilotLevelCorrection(errorAngleRoll, PILOT_LEVEL_ROLL_MAX_PWM)
      : 0.0f;
  const float pitchAngleCorrection = pilotPitchLeveling
      ? pilotLevelCorrection(errorAnglePitch, PILOT_LEVEL_PITCH_MAX_PWM)
      : 0.0f;

  // Dissipa o integral antigo quando ele passa a empurrar para fora do nivel.
  if (pilotRollLeveling &&
      fabsf(errorAngleRoll) > PILOT_ROLL_INTEGRAL_RELEASE_DEG &&
      errorAngleRoll * (KI_RATE_ROLL * integralRoll) < 0.0f) {
    integralRoll *= PILOT_LEVEL_INTEGRAL_DECAY_S / (PILOT_LEVEL_INTEGRAL_DECAY_S + dt);
  }
  if (pilotPitchLeveling &&
      fabsf(errorAnglePitch) > PILOT_PITCH_INTEGRAL_RELEASE_DEG &&
      errorAnglePitch * (KI_RATE_PITCH * integralPitch) < 0.0f) {
    integralPitch *= PILOT_LEVEL_INTEGRAL_DECAY_S / (PILOT_LEVEL_INTEGRAL_DECAY_S + dt);
  }
  const float oldIntegralRoll = integralRoll;
  const float oldIntegralPitch = integralPitch;
  if (rollWeight > 0.0f) {
    ratePID(rateErrorRoll, rateRoll, dt, KP_RATE_ROLL,
          integrate ? KI_RATE_ROLL : 0.0f, KD_RATE_ROLL, piloting ? pilotRollLimit : ratePidLimit,
          rollAngleCorrection, integralLimitRoll, axisCorrectionEnabled[0] ? integralScale : 0.0f,
          integralRoll, previousRateRoll, filteredDerivativeRoll, pRoll, iRoll, dRoll);
  } else {
    previousRateRoll = rateRoll;
    filteredDerivativeRoll = pRoll = iRoll = dRoll = 0.0f;
  }
  if (pitchWeight > 0.0f) {
    ratePID(rateErrorPitch, ratePitch, dt, KP_RATE_PITCH,
          integrate ? KI_RATE_PITCH : 0.0f, KD_RATE_PITCH, ratePidLimit,
          pitchAngleCorrection, integralLimitPitch, axisCorrectionEnabled[1] ? integralScale : 0.0f,
          integralPitch, previousRatePitch, filteredDerivativePitch, pPitch, iPitch, dPitch);
  } else {
    previousRatePitch = ratePitch;
    filteredDerivativePitch = pPitch = iPitch = dPitch = 0.0f;
  }

  const float requestedRoll = pRoll + iRoll + dRoll;
  const float requestedPitch = pPitch + iPitch + dPitch;
  if (integrate && rollWeight * fabsf(requestedRoll) + pitchWeight * fabsf(requestedPitch) > correctionLimit) {
    // Bloqueia o integral que pediria ainda mais correcao na saturacao.
    if (requestedRoll * (KI_RATE_ROLL * (integralRoll - oldIntegralRoll)) > 0.0f) integralRoll = oldIntegralRoll;
    if (requestedPitch * (KI_RATE_PITCH * (integralPitch - oldIntegralPitch)) > 0.0f) integralPitch = oldIntegralPitch;
    iRoll = KI_RATE_ROLL * integralRoll;
    iPitch = KI_RATE_PITCH * integralPitch;
  }

  correctionRoll = rollWeight * (pRoll + iRoll + dRoll);
  if (piloting && isfinite(correctionRoll)) {
    correctionRoll = constrain(correctionRoll, -pilotRollLimit, pilotRollLimit);
  }
  correctionPitch = pitchWeight * (pPitch + iPitch + dPitch);
  const float totalCorrection = fabsf(correctionRoll) + fabsf(correctionPitch);
  if (motorsArmed && (!isfinite(totalCorrection))) {
    requireArmRelease = true;
    disarmMotors("[CONTROLE] Correcao nao finita; PWM zerado.");
    return true;
  }
  const bool mixerLimited = totalCorrection > correctionLimit;
  if (mixerLimited) {
    const float scale = correctionLimit / totalCorrection;
    correctionRoll *= scale;
    correctionPitch *= scale;
    if (integrate && correctionLimitedSamples < UINT16_MAX) correctionLimitedSamples++;
  }

  // Anti-windup de yaw com a margem efetiva DESTE ciclo.
  const float yawBudget = fminf(yawLimit, fmaxf(0.0f, pilotCorrectionMargin(collective)
      - fabsf(correctionRoll) - fabsf(correctionPitch)));
  if (piloting && motorsArmed && radioReady && yawWeight > 0.0f && pilotThrottle01 > 0.0f) {
    const float yawOutput = ratePID(
      rateErrorYaw,
      rateYaw,
      dt,
      KP_RATE_YAW,
      KI_RATE_YAW,
      KD_RATE_YAW,
      yawBudget,
      yawFeedforward,
      RATE_INTEGRAL_LIMIT,
      1.0f,
      integralYaw,
      previousRateYaw,
      filteredDerivativeYaw,
      pYaw,
      iYaw,
      dYaw
    );
    correctionYaw = yawWeight * yawOutput;
  } else {
    rateSetpointYaw = correctionYaw = integralYaw = 0.0f;
    previousRateYaw = rateYaw;
    filteredDerivativeYaw = 0.0f;
    pYaw = iYaw = dYaw = 0.0f;
  }

  if (motorsArmed && !isfinite(correctionYaw)) {
    requireArmRelease = true;
    disarmMotors("[CONTROLE] Yaw nao finito; PWM zerado.");
    return true;
  }
  pidInicializado = true;

  // Calcula o mixer e atualiza os quatro canais PWM fisicos.
  calculateMotorMixer(recovering, rateStepActive);
  if (logMotion && motorBasePWM > 0.0f) {
    const bool neutral = !(radioCommand[0] || radioCommand[1] || radioCommand[2] || radioCommand[3]);
    hoverWindow.add(dt, axWorld, ayWorld, verticalAcceleration, rateRoll, ratePitch,
                    mixerLimited, rejectAccel, neutral, verticalPidActive, verticalBlock,
                    motorCommandPWM, collective, motorBasePWM);
  }
  recordBenchSample(dt, mixerLimited, rejectAccel, accelMagnitudeRejected);
  writeMotorOutputs();

  return true;
}

bool webLeaseIsFresh(uint32_t now) {
  return webHeartbeatSeen && now - lastWebHeartbeatMs <= WEB_LEASE_MS;
}

constexpr char PID_COMPACT_KEY[] = "pid-compact-v2";
constexpr char PID_FULL_KEY[] = "pid-full-v2";
constexpr uint64_t PID_LOAD_FULL = UINT64_MAX;
constexpr char PID_FS_LABEL[] = "spiffs";
constexpr char PID_FS_MOUNT[] = "/drortcfg";
constexpr char PID_LEGACY_FILE[] = "/drortcfg/pid-v3.bin";
constexpr char PID_FILE[] = "/drortcfg/pid-v4.bin";
constexpr char PID_TEMP_FILE[] = "/drortcfg/pid-v4.tmp";
constexpr char GROUND_FILE[] = "/drortcfg/ground-v3.bin";
constexpr char GROUND_TEMP_FILE[] = "/drortcfg/ground-v3.tmp";
constexpr char LEGACY_ATTITUDE_FILE[] = "/drortcfg/attitude-v1.bin";
constexpr char ATTITUDE_FILE[] = "/drortcfg/attitude-v2.bin";
constexpr char ATTITUDE_TEMP_FILE[] = "/drortcfg/attitude-v2.tmp";
constexpr char ANGLE_TRIM_FILE[] = "/drortcfg/angle-trim-v1.bin";
constexpr char ANGLE_TRIM_TEMP_FILE[] = "/drortcfg/angle-trim-v1.tmp";
struct LegacyAttitudeSettings {
  uint32_t gyroImuId;
  float mahonyKp, alpha, gyroOffsets[3];
};
struct AttitudeSettings {
  uint32_t accelImuId, groundReferenceMode;
  float mahonyKp, alpha, accelOffsets[3];
};
const char *storeAttitudeSettings(const AttitudeSettings &settings);
AttitudeSettings attitudeSettings{0, 0, mahony.proportionalGain(), complementaryAlpha, {}};
bool attitudeSettingsSaved = false;
bool gainsSaved = false;

WebGains currentWebGains() {
  return {KP_ANGLE_ROLL, KP_RATE_ROLL, KI_RATE_ROLL, KD_RATE_ROLL,
          KP_ANGLE_PITCH, KP_RATE_PITCH, KI_RATE_PITCH, KD_RATE_PITCH,
          KP_RATE_YAW, KI_RATE_YAW, KD_RATE_YAW};
}

void applyWebGains(const WebGains &g) {
  KP_ANGLE_ROLL = g.angleR;
  KP_RATE_ROLL = g.kpR;
  KI_RATE_ROLL = g.kiR;
  KD_RATE_ROLL = g.kdR;
  KP_ANGLE_PITCH = g.angleP;
  KP_RATE_PITCH = g.kpP;
  KI_RATE_PITCH = g.kiP;
  KD_RATE_PITCH = g.kdP;
  KP_RATE_YAW = g.kpY;
  KI_RATE_YAW = g.kiY;
  KD_RATE_YAW = g.kdY;
  integralRoll = integralPitch = integralYaw = 0.0f;
  pidInicializado = false;
}

WebGains unpackPidGains(uint64_t packed) {
  const uint32_t r = uint32_t(packed >> 32);
  const uint32_t p = uint32_t(packed);
  return {((r >> 23) + 20) / 100.0f, (((r >> 16) & 0x7f) + 10) / 200.0f,
          ((r >> 8) & 0xff) / 1000.0f, (r & 0xff) / 100000.0f,
          ((p >> 23) + 20) / 100.0f, (((p >> 16) & 0x7f) + 10) / 200.0f,
          ((p >> 8) & 0xff) / 1000.0f, (p & 0xff) / 100000.0f,
          DEFAULT_YAW_KP, DEFAULT_YAW_KI, DEFAULT_YAW_KD};
}

bool loadBenchPidGains(WebGains &gains) {
  nvs_handle_t handle;
  if (nvs_open(BENCH_NAMESPACE, NVS_READONLY, &handle) != ESP_OK) return false;
  uint64_t packed = 0;
  esp_err_t error = nvs_get_u64(handle, PID_COMPACT_KEY, &packed);
  if (error == ESP_OK) {
    if (packed == PID_LOAD_FULL) {
      size_t size = sizeof(LegacyWebGains);
      error = nvs_get_blob(handle, PID_FULL_KEY, &gains, &size);
      if (error == ESP_OK && size != sizeof(LegacyWebGains)) error = ESP_ERR_INVALID_SIZE;
    } else {
      gains = unpackPidGains(packed);
    }
  }
  nvs_close(handle);
  return error == ESP_OK && webGainsValid(gains);
}

const char *mountConfigStorage(bool initializeBlank) {
  if (esp_littlefs_mounted(PID_FS_LABEL)) return nullptr;
  esp_vfs_littlefs_conf_t config{};
  config.base_path = PID_FS_MOUNT;
  config.partition_label = PID_FS_LABEL;
  const esp_err_t error = esp_vfs_littlefs_register(&config);
  if (error == ESP_OK) return nullptr;
  if (!initializeBlank || error != ESP_FAIL) return "Falha ao montar a area de configuracao";

  const esp_partition_t *partition = esp_partition_find_first(
      ESP_PARTITION_TYPE_DATA, ESP_PARTITION_SUBTYPE_DATA_SPIFFS, PID_FS_LABEL);
  if (!partition) return "Falha: particao de configuracao ausente";
  // Inicializa apenas uma particao integralmente apagada.
  uint8_t block[512];
  for (size_t offset = 0; offset < partition->size; offset += sizeof(block)) {
    const size_t count = std::min<size_t>(sizeof(block), partition->size - offset);
    if (esp_partition_read(partition, offset, block, count) != ESP_OK) {
      return "Falha ao ler a particao de configuracao";
    }
    for (size_t i = 0; i < count; ++i) {
      if (block[i] != 0xff) return "Falha: area de configuracao ocupada ou ilegivel";
    }
  }
  config.format_if_mount_failed = true;
  if (esp_vfs_littlefs_register(&config) != ESP_OK) return "Falha ao inicializar a area de configuracao";
  return nullptr;
}

template <typename Config>
bool readConfigFile(const char *path, Config &value) {
  FILE *file = fopen(path, "rb");
  if (!file) return false;
  uint32_t checksum = 0;
  const bool complete = fread(&value, sizeof(value), 1, file) == 1 &&
      fread(&checksum, sizeof(checksum), 1, file) == 1 && fgetc(file) == EOF && !ferror(file);
  fclose(file);
  return complete && checksum == esp_crc32_le(0, reinterpret_cast<const uint8_t *>(&value), sizeof(value));
}

template <typename Config>
const char *writeConfigFile(const char *path, const char *tempPath, const Config &value) {
  FILE *file = fopen(tempPath, "wb");
  if (!file) return "Falha ao abrir arquivo na flash";
  const uint32_t checksum = esp_crc32_le(0, reinterpret_cast<const uint8_t *>(&value), sizeof(value));
  const bool written = fwrite(&value, sizeof(value), 1, file) == 1 &&
      fwrite(&checksum, sizeof(checksum), 1, file) == 1;
  const bool closed = fclose(file) == 0;
  const char *error = nullptr;
  Config verified{};
  if (!written || !closed) {
    error = "Falha ao gravar arquivo na flash";
  } else if (!readConfigFile(tempPath, verified) || memcmp(&value, &verified, sizeof(value)) != 0) {
    error = "Falha ao conferir arquivo na flash";
  } else if (rename(tempPath, path) != 0) {
    error = "Falha ao publicar arquivo na flash";
  }
  if (error) remove(tempPath);
  return error;
}

static void loadPilotTrim() {
  uint32_t stored = 0;
  if (mountConfigStorage(false)) return;
  uint8_t stepInHalfDegrees = 0;
  if (readConfigFile(PILOT_DPAD_STEP_FILE, stepInHalfDegrees) &&
      validPilotDpadStep(stepInHalfDegrees * 0.5f)) {
    pilotDpadStepDeg = stepInHalfDegrees * 0.5f;
  }
  const bool loaded = readConfigFile(PILOT_TRIM_FILE, stored) &&
      (stored & 0xFFFF0000u) == 0x54530000u;
  const bool legacy = !loaded && readConfigFile(LEGACY_PILOT_TRIM_FILE, stored) &&
      (stored & 0xFFFF0000u) == 0x54520000u;
  esp_vfs_littlefs_unregister(PID_FS_LABEL);
  if (!loaded && !legacy) return;
  const int rollCode = (stored >> 8) & 0xFF;
  const int pitchCode = stored & 0xFF;
  if (rollCode > 40 || pitchCode > 40) return;
  const float direction = legacy ? -1.0f : 1.0f;
  pilotRollTrimDeg = direction * (rollCode - 20) * PILOT_TRIM_STEP_DEG;
  pilotPitchTrimDeg = direction * (pitchCode - 20) * PILOT_TRIM_STEP_DEG;
  if (legacy) {
    pilotTrimStorage = PilotTrimStorage::Pending;
  } else {
    savedPilotTrim = stored;
    pilotTrimStorage = PilotTrimStorage::Saved;
  }
}

static const char *storePilotDpadStep(float step) {
  if (step == pilotDpadStepDeg) return nullptr;
  const uint8_t stepInHalfDegrees = static_cast<uint8_t>(step * 2.0f);
  const char *failure = mountConfigStorage(true);
  if (!failure) {
    failure = writeConfigFile(PILOT_DPAD_STEP_FILE, PILOT_DPAD_STEP_TEMP_FILE, stepInHalfDegrees);
    esp_vfs_littlefs_unregister(PID_FS_LABEL);
  }
  lastSampleUs = micros();
  if (!failure) pilotDpadStepDeg = step;
  return failure;
}

static const char *storePilotTrim() {
  const uint32_t stored = encodePilotTrim(pilotRollTrimDeg, pilotPitchTrimDeg);
  const char *failure = nullptr;
  if (stored != savedPilotTrim) {
    failure = mountConfigStorage(true);
    if (!failure) {
      failure = writeConfigFile(PILOT_TRIM_FILE, PILOT_TRIM_TEMP_FILE, stored);
      esp_vfs_littlefs_unregister(PID_FS_LABEL);
    }
    lastSampleUs = micros();
  }
  pilotTrimStorage = failure ? PilotTrimStorage::Error : PilotTrimStorage::Saved;
  if (!failure) savedPilotTrim = stored;
  return failure;
}

bool readGroundFile(uint64_t &packed) {
  if (mountConfigStorage(false)) return false;
  const bool loaded = readConfigFile(GROUND_FILE, packed);
  esp_vfs_littlefs_unregister(PID_FS_LABEL);
  return loaded;
}

const char *storeGroundFile(uint64_t packed) {
  const char *error = mountConfigStorage(true);
  if (error) return error;
  uint64_t existing = 0;
  if (!readConfigFile(GROUND_FILE, existing) || existing != packed) {
    error = writeConfigFile(GROUND_FILE, GROUND_TEMP_FILE, packed);
  }
  esp_vfs_littlefs_unregister(PID_FS_LABEL);
  return error;
}

void loadAttitudeSettings() {
  if (mountConfigStorage(false)) return;
  AttitudeSettings saved{};
  const bool valid = readConfigFile(ATTITUDE_FILE, saved) &&
      webEstimatorTuningValid(saved.mahonyKp, saved.alpha) && webAccelOffsetsValid(saved.accelOffsets);
  LegacyAttitudeSettings legacy{};
  const bool legacyValid = !valid && readConfigFile(LEGACY_ATTITUDE_FILE, legacy) &&
      webEstimatorTuningValid(legacy.mahonyKp, legacy.alpha);
  AngleTrim trim{};
  if (readConfigFile(ANGLE_TRIM_FILE, trim) && isfinite(trim.roll) && isfinite(trim.pitch)) {
    savedAngleTrim = trim;
    angleTrim = {normalizeAngle(trim.roll), normalizeAngle(trim.pitch)};
  }
  esp_vfs_littlefs_unregister(PID_FS_LABEL);
  if (valid) {
    attitudeSettings = saved;
    attitudeSettingsSaved = true;
    if (saved.accelImuId == mpuID) {
      std::copy_n(saved.accelOffsets, 3, accelOffsets);
      groundFromTwoPoses = saved.groundReferenceMode == GROUND_TWO_POSES;
      accelGroundNeedsSave = saved.groundReferenceMode == 1;
      if (groundFromTwoPoses) {
        groundReference = {mpuID, 0.0f, 0.0f};
        groundReferenceSaved = true;
      }
    }
  } else if (legacyValid) {
    attitudeSettings.mahonyKp = legacy.mahonyKp;
    attitudeSettings.alpha = legacy.alpha;
  }
  mahony.setProportionalGain(attitudeSettings.mahonyKp);
  complementaryAlpha = attitudeSettings.alpha;
}

const char *storeAngleTrim(const AngleTrim &trim) {
  if (trim.roll == savedAngleTrim.roll && trim.pitch == savedAngleTrim.pitch) return nullptr;
  const char *error = mountConfigStorage(true);
  if (!error) {
    error = writeConfigFile(ANGLE_TRIM_FILE, ANGLE_TRIM_TEMP_FILE, trim);
    esp_vfs_littlefs_unregister(PID_FS_LABEL);
  }
  const uint32_t now = micros();
  lastSampleUs = now;
  if (!error) {
    savedAngleTrim = trim;
    angleTrim = {normalizeAngle(trim.roll), normalizeAngle(trim.pitch)};
    updateControlAttitude();
    ++benchReferenceVersion;
  }
  return error;
}

const char *storeAttitudeSettings(const AttitudeSettings &settings) {
  if (attitudeSettingsSaved && memcmp(&settings, &attitudeSettings, sizeof(settings)) == 0) return nullptr;
  const char *error = mountConfigStorage(true);
  if (!error) {
    error = writeConfigFile(ATTITUDE_FILE, ATTITUDE_TEMP_FILE, settings);
    esp_vfs_littlefs_unregister(PID_FS_LABEL);
  }
  const uint32_t now = micros();
  lastSampleUs = now;
  if (!error) {
    attitudeSettings = settings;
    attitudeSettingsSaved = true;
  }
  return error;
}

const char *markAccelGroundSaved() {
  AttitudeSettings settings = attitudeSettings;
  settings.groundReferenceMode = 0;
  const char *error = storeAttitudeSettings(settings);
  if (!error) accelGroundNeedsSave = groundFromTwoPoses = false;
  return error;
}

const char *captureGroundPose(bool second) {
  if (second && !groundTurnPending) return "Recusado: capture primeiro a posicao inicial";
  float means[6];
  const bool captured = captureRestImu(200, means);
  lastSampleUs = micros();
  if (!captured) return benchStatus;
  if (means[2] < 0.7071f * ACC_SCALE) return "Recusado: apoie o drone de pe e imovel";
  if (!second) {
    std::copy_n(means, 3, groundFirstPose);
    groundTurnPending = true;
    return "Primeira posicao capturada. Gire 180 graus no chao.";
  }
  if (fabsf(means[2] - groundFirstPose[2]) > 0.12f * ACC_SCALE) {
    return "Recusado: mantenha o drone apoiado na mesma superficie";
  }

  AttitudeSettings settings = attitudeSettings;
  settings.accelImuId = mpuID;
  settings.groundReferenceMode = GROUND_TWO_POSES;
  for (uint8_t axis = 0; axis < 3; ++axis) {
    settings.accelOffsets[axis] = (groundFirstPose[axis] + means[axis]) * 0.5f;
  }
  settings.accelOffsets[2] -= ACC_SCALE;
  if (const char *error = storeAttitudeSettings(settings)) return error;

  std::copy_n(settings.accelOffsets, 3, accelOffsets);
  groundReference = {mpuID, 0.0f, 0.0f};
  groundReferenceSaved = groundFromTwoPoses = true;
  accelGroundNeedsSave = groundTurnPending = false;
  if (benchReferenceValid) {
    const float x = (means[0] - accelOffsets[0]) / ACC_SCALE;
    const float y = (means[1] - accelOffsets[1]) / ACC_SCALE;
    const float z = (means[2] - accelOffsets[2]) / ACC_SCALE;
    float initialRoll, initialPitch;
    calculateAngles(x, y, z, initialRoll, initialPitch);
    initializeAttitude(initialRoll, initialPitch, sqrtf(x * x + y * y + z * z));
  }
  return "Nivel e acelerometro salvos na flash";
}

const char *applyAccelOffsets(const float (&offsets)[3]) {
  int16_t ax, ay, az, gx, gy, gz;
  if (!readIMU(ax, ay, az, gx, gy, gz)) {
    return "Falha: IMU sem leitura de gravidade";
  }
  const float x = (ax - offsets[0]) / ACC_SCALE;
  const float y = (ay - offsets[1]) / ACC_SCALE;
  const float z = (az - offsets[2]) / ACC_SCALE;
  const float norm = sqrtf(x * x + y * y + z * z);
  if (!isfinite(norm) || norm <= 0.0f) return "Recusado: offsets anulam a leitura do acelerometro";
  if (std::equal(offsets, offsets + 3, accelOffsets)) return nullptr;

  AttitudeSettings settings = attitudeSettings;
  settings.accelImuId = mpuID;
  settings.groundReferenceMode = 1;
  std::copy_n(offsets, 3, settings.accelOffsets);
  if (const char *error = storeAttitudeSettings(settings)) return error;

  std::copy_n(offsets, 3, accelOffsets);
  accelGroundNeedsSave = true;
  groundTurnPending = groundFromTwoPoses = false;
  groundReferenceSaved = false;
  requireArmRelease = true;
  if (benchReferenceValid) {
    float initialRoll, initialPitch;
    calculateAngles(x, y, z, initialRoll, initialPitch);
    initializeAttitude(initialRoll, initialPitch, norm);
  }
  return nullptr;
}

void loadWebGains() {
  const WebGains defaults = currentWebGains();
  WebGains gains = defaults;
  bool loadedFromFile = false;
  if (!mountConfigStorage(false)) {
    loadedFromFile = readConfigFile(PID_FILE, gains) && webGainsValid(gains);
    if (!loadedFromFile) {
      gains = defaults;
      LegacyWebGains legacy{};
      if (readConfigFile(PID_LEGACY_FILE, legacy)) {
        memcpy(&gains, legacy, sizeof(legacy));
        loadedFromFile = webGainsValid(gains);
      }
    }
    esp_vfs_littlefs_unregister(PID_FS_LABEL);
  }
  if (!loadedFromFile && !loadBenchPidGains(gains)) {
    Preferences storage;
    if (!storage.begin("drort-pid", true)) return;
    gains = defaults;
    const size_t bytes = storage.getBytes("roll-pitch-v1", &gains, sizeof(LegacyWebGains));
    storage.end();
    if (bytes != sizeof(LegacyWebGains) || !webGainsValid(gains)) return;
  }
  applyWebGains(gains);
  gainsSaved = true;
}

bool storeWebGains(const WebGains &g, char (&failure)[64]) {
  if (!webGainsValid(g)) {
    snprintf(failure, sizeof(failure), "Recusado: ganhos numericos finitos necessarios");
    return false;
  }
  const WebGains current = currentWebGains();
  if (gainsSaved && memcmp(&g, &current, sizeof(g)) == 0) return true;

  const char *error = mountConfigStorage(true);
  if (!error) {
    error = writeConfigFile(PID_FILE, PID_TEMP_FILE, g);
    esp_vfs_littlefs_unregister(PID_FS_LABEL);
  }
  // A gravacao ocorre desarmada e pode consumir varios periodos da IMU.
  const uint32_t now = micros();
  lastSampleUs = now;
  if (error) {
    snprintf(failure, sizeof(failure), "%s", error);
    return false;
  }
  applyWebGains(g);
  gainsSaved = true;
  return true;
}

void webRespond(uint32_t id, const char *message) {
  webAckId = id;
  snprintf(webAck, sizeof(webAck), "%s", message);
}

void serviceWebStop() {
  if (!webStops) return;
  uint32_t stopId = 0;
  if (xQueueReceive(webStops, &stopId, 0) == pdTRUE) {
    xQueueReset(webRequests);
    requireArmRelease = true;
    disarmMotors("[WEB] Corte pelo painel; PWM zerado.");
    webRespond(stopId, "Motores desativados");
  }
}

void serviceWebRequests() {
  if (!webRequests) return;
  uint32_t heartbeat = 0;
  if (xQueueReceive(webHeartbeats, &heartbeat, 0) == pdTRUE) {
    webHeartbeatSeen = true;
    lastWebHeartbeatMs = heartbeat;
  }
  const uint32_t now = millis();
  if (webPilotActive) {
    WebAxes input{};
    if (xQueueReceive(webAxes, &input, 0) == pdTRUE &&
        now - input.timeMs <= WEB_COMMAND_TTL_MS) {
      lastWebAxesMs = input.timeMs;
      std::copy_n(input.axes, 4, radioCommand);
      updatePilotTargets();
    }
    if (now - lastWebAxesMs > WEB_LEASE_MS) {
      requireArmRelease = true;
      disarmMotors("[WEB] Comandos do navegador interrompidos; PWM zerado.");
    }
  }
  if (webOwnedPulse && !webLeaseIsFresh(now)) {
    requireArmRelease = true;
    disarmMotors("[WEB] Painel perdeu o sinal; PWM zerado.");
  }

  WebRequest request{};
  if (xQueueReceive(webRequests, &request, 0) != pdTRUE) return;
  if (millis() - request.timeMs > WEB_COMMAND_TTL_MS) {
    webRespond(request.id, "Expirado: envie o comando novamente");
    return;
  }
  if (request.action == WebAction::ImuTrial) {
    if (motorsArmed || testPulseActive || imuTrial || webPilotActive) {
      webRespond(request.id, "Recusado: desarme e aguarde o fim do teste");
      return;
    }
    startImuTrial();
    webRespond(request.id, imuTrial ? "Guia iniciado. Motores bloqueados ate reiniciar." :
                                    "Teste indisponivel. Confira a IMU e a calibracao.");
    return;
  }
  if (imuOnly) {
    webRespond(request.id, "Somente IMU. Reinicie para sair do teste.");
    return;
  }
  if (request.action == WebAction::PilotWeb) {
    if (motorsArmed || testPulseActive || !webLeaseIsFresh(now) ||
        !imuReady || !motorPwmReady || consecutiveImuErrors != 0 ||
        !benchStartAnglesReady(BenchPulseMode::Pilot)) {
      webRespond(request.id, "Recusado: confira sessao, IMU e referencia de nivel");
      return;
    }
    clearPilotCommands();
    clearMotorCommands();
    xQueueReset(webAxes);
    requireArmRelease = true;
    flightProfileArmed = true;
    motorsArmed = radioReady = webPilotActive = true;
    lastWebAxesMs = now;
    lastThrottleUpdateUs = micros();
    beginBenchPulse(true, BenchPulseMode::Pilot);
    webRespond(request.id, "Pilotagem pelo navegador iniciada");
    return;
  }
  if (request.action == WebAction::EstimatorTuning) {
    if (motorsArmed || testPulseActive || !webEstimatorTuningValid(request.mahonyKp, request.complementaryAlpha)) {
      webRespond(request.id, "Recusado: desarme e confira os ajustes do filtro");
      return;
    }
    AttitudeSettings settings = attitudeSettings;
    settings.mahonyKp = request.mahonyKp;
    settings.alpha = request.complementaryAlpha;
    const char *error = storeAttitudeSettings(settings);
    if (!error) {
      mahony.setProportionalGain(settings.mahonyKp);
      complementaryAlpha = settings.alpha;
    }
    webRespond(request.id, error ? error : "Filtros aplicados e salvos na flash");
    return;
  }
  if (request.action == WebAction::Estimator) {
    if (motorsArmed || testPulseActive) {
      webRespond(request.id, "Recusado: desarme antes de trocar o filtro");
      return;
    }
    if (!benchReferenceValid || (request.useMahony && !mahonyValid)) {
      webRespond(request.id, groundReferenceSaved ? "Recusado: recalibre o giroscopio pelo triangulo"
                                                 : "Recusado: salve primeiro o nivel do chao");
      return;
    }
    useMahony = request.useMahony;
    updateControlAttitude();
    integralRoll = integralPitch = 0.0f;
    pidInicializado = false;
    webRespond(request.id, useMahony ? "Mahony 6 eixos ativo" : "Complementar ativo");
    return;
  }
  if (request.action == WebAction::Gains) {
    if (motorsArmed || testPulseActive) {
      const float iRollBefore = KI_RATE_ROLL * integralRoll;
      const float iPitchBefore = KI_RATE_PITCH * integralPitch;
      const float iYawBefore = KI_RATE_YAW * integralYaw;
      applyWebGains(request.gains);
      if (KI_RATE_ROLL != 0.0f) integralRoll = constrain(iRollBefore / KI_RATE_ROLL, -RATE_INTEGRAL_LIMIT, RATE_INTEGRAL_LIMIT);
      if (KI_RATE_PITCH != 0.0f) integralPitch = constrain(iPitchBefore / KI_RATE_PITCH, -RATE_INTEGRAL_LIMIT, RATE_INTEGRAL_LIMIT);
      if (KI_RATE_YAW != 0.0f) integralYaw = constrain(iYawBefore / KI_RATE_YAW, -RATE_INTEGRAL_LIMIT, RATE_INTEGRAL_LIMIT);
      gainsSaved = false;
      webRespond(request.id, "Ganhos aplicados em RAM");
      return;
    }
    char failure[64]{};
    const bool saved = storeWebGains(request.gains, failure);
    webRespond(request.id, saved ? "Ganhos aplicados e salvos na flash" : failure);
    return;
  }
  if (request.action == WebAction::Reference) {
    if (motorsArmed || testPulseActive || !motorPwmReady || !imuReady) {
      webRespond(request.id, "Recusado: desarme e confira a IMU");
      return;
    }
    if (request.referenceAction == ReferenceAction::SaveGround) groundTurnPending = false;
    recalibrateBenchIMU(request.referenceAction);
    webRespond(request.id, benchStatus);
    return;
  }
  if (request.action == WebAction::GroundPose) {
    if (motorsArmed || testPulseActive || !imuReady) {
      webRespond(request.id, "Recusado: desarme e confira a IMU");
      return;
    }
    if (request.groundPose == 0) {
      groundTurnPending = false;
      webRespond(request.id, "Captura de duas posicoes cancelada");
    } else {
      webRespond(request.id, captureGroundPose(request.groundPose == 2));
    }
    return;
  }
  if (request.action == WebAction::AngleTrim) {
    if (motorsArmed || testPulseActive || !isfinite(request.trimRoll) || !isfinite(request.trimPitch)) {
      webRespond(request.id, "Recusado: desarme e confira as correcoes");
      return;
    }
    const char *error = storeAngleTrim({request.trimRoll, request.trimPitch});
    webRespond(request.id, error ? error : "Correcoes angulares salvas na flash");
    return;
  }
  if (request.action == WebAction::AccelOffsets) {
    if (motorsArmed || testPulseActive || !motorPwmReady || !imuReady ||
        !webAccelOffsetsValid(request.accelOffsets)) {
      webRespond(request.id, "Recusado: desarme e confira a IMU e os offsets");
      return;
    }
    const char *error = applyAccelOffsets(request.accelOffsets);
    if (!error) snprintf(benchStatus, sizeof(benchStatus), "%s", accelGroundNeedsSave
        ? "Acelerometro salvo. O nivel do chao pode ser salvo novamente."
        : "Offsets do acelerometro aplicados");
    webRespond(request.id, error ? error : benchStatus);
    return;
  }
  if (request.action == WebAction::AxisCorrection) {
    if (request.correctionAxis >= 3) {
      webRespond(request.id, "Recusado: eixo desconhecido");
      return;
    }
    if (!request.correctionEnabled && request.correctionAxis < 2 && testPulseActive &&
        (activePulseMode == BenchPulseMode::Recovery || isRateTest(activePulseMode))) {
      webRespond(request.id, "Recusado: este ensaio usa roll e pitch");
      return;
    }
    if (request.correctionAxis == 2 && request.correctionEnabled && !axisCorrectionEnabled[2]) {
      pilotYawHoldDeg = mahonyAngles.yaw;
    }
    axisCorrectionEnabled[request.correctionAxis] = request.correctionEnabled;
    webRespond(request.id, request.correctionEnabled ? "Correcao do eixo ligada" : "Correcao do eixo desligada");
    return;
  }
  if (request.action == WebAction::PilotDpadStep) {
    if (motorsArmed || testPulseActive) {
      webRespond(request.id, "Desarme antes de alterar o passo do trim");
      return;
    }
    if (!validPilotDpadStep(request.pilotDpadStep)) {
      webRespond(request.id, "Passo do trim invalido");
      return;
    }
    const char *failure = storePilotDpadStep(request.pilotDpadStep);
    webRespond(request.id, failure ? failure : "Passo do trim aplicado e salvo");
    return;
  }

  if (request.action == WebAction::ResetPilotTrim) {
    if (motorsArmed || testPulseActive) {
      webRespond(request.id, "Desarme antes de zerar o trim do PS4");
      return;
    }
    pilotRollTrimDeg = pilotPitchTrimDeg = 0.0f;
    const char *failure = storePilotTrim();
    webRespond(request.id, failure ? failure : "Trim do PS4 zerado e salvo");
    return;
  }

  if (request.action == WebAction::VerticalPid) {
    if (motorsArmed || testPulseActive) {
      webRespond(request.id, "Desarme antes de alterar o PID vertical");
      return;
    }
    if (!validVerticalPidGains(request.verticalPid)) {
      webRespond(request.id, "Ganhos verticais invalidos");
      return;
    }
    verticalPidGains = request.verticalPid;
    resetVerticalPid();
    webRespond(request.id, "PID vertical aplicado ate reiniciar");
    return;
  }

  if (request.action == WebAction::XyAssist) {
    if (motorsArmed || testPulseActive) {
      webRespond(request.id, "Desarme antes de alterar a frenagem lateral");
      return;
    }
    xyEnabled = request.correctionEnabled;
    brakeXY.reset();
    webRespond(request.id, xyEnabled ? "Freio lateral ligado" : "Freio lateral desligado");
    return;
  }
  if (request.action == WebAction::VerticalAssist) {
    if (motorsArmed || testPulseActive) {
      webRespond(request.id, "Desarme antes de alterar a assistencia vertical");
      return;
    }
    verticalAssistEnabled = request.correctionEnabled;
    resetVerticalPid();
    webRespond(request.id, verticalAssistEnabled ? "Assistencia vertical ligada" : "Assistencia vertical desligada");
    return;
  }

  webRespond(request.id, "Comando indisponivel");
}

void publishWebSample() {
  if (!webSamples) return;
  const uint32_t now = millis();
  const uint32_t elapsed = now - webLastSampleMs;
  if (elapsed < 200) return;

  WebSample sample{};
  sample.sequence = ++webSequence;
  sample.timeMs = now;
  sample.intervalUs = webLastIntervalUs;
  sample.maxIntervalUs = webMaxIntervalUs;
  sample.maxWorkUs = webMaxWorkUs;
  sample.sampleHz = static_cast<uint16_t>((validReadings - webPreviousValidReadings) * 1000.0f / elapsed);
  sample.missed = missedSlots;
  sample.imuErrors = i2cErrors;
  sample.ackId = webAckId;
  sample.controlCore = dashboardControlCore;
  sample.webCore = dashboardWebCore;
  sample.resetReason = dashboardResetReason;
  sample.calibrated = benchReferenceValid;
  sample.ready = radioReady;
  sample.webPiloting = webPilotActive;
  ControllerPtr pad = getConnectedGamepad();
  sample.padConnected = pad != nullptr;
  if (sample.padConnected) sample.padBattery = pad->battery();
  sample.armed = motorsArmed;
  sample.flightProfile = flightProfileArmed;
  sample.running = testPulseActive;
  sample.recovering = testPulseActive && activePulseMode == BenchPulseMode::Recovery;
  sample.piloting = testPulseActive && activePulseMode == BenchPulseMode::Pilot;
  sample.groundSaved = groundReferenceSaved;
  sample.groundActive = benchReferenceValid && groundReferenceSaved;
  sample.pilotRoll = pilotRollTargetDeg;
  sample.pilotRollTrim = pilotRollTrimDeg;
  sample.pilotPitchTrim = pilotPitchTrimDeg;
  sample.pilotTrimStorage = static_cast<uint8_t>(pilotTrimStorage);
  sample.pilotDpadStep = pilotDpadStepDeg;
  sample.pilotPitch = pilotPitchTargetDeg;
  sample.pilotYawRate = rateSetpointYaw;
  sample.throttle = pilotThrottle01;
  sample.webPulse = webOwnedPulse;
  sample.roll = roll; sample.pitch = pitch;
  sample.yaw = useMahony && mahonyValid ? mahonyAngles.yaw : webYawRelative;
  sample.yawRate = rateYaw;
  std::copy_n(accelOffsets, 3, sample.accelOffsets);
  sample.trimRoll = savedAngleTrim.roll;
  sample.trimPitch = savedAngleTrim.pitch;
  sample.groundTurnPending = groundTurnPending;
  sample.verticalAcceleration = isfinite(verticalAcceleration) ? verticalAcceleration : 0.0f;
  sample.verticalAssist = verticalAssistPWM;
  sample.verticalRequested = verticalRequestedPWM;
  sample.verticalSpeedEstimate = verticalSpeedEstimate;
  sample.verticalAssistEnabled = verticalAssistEnabled;
  sample.xyEnabled = xyEnabled;
  sample.xyActive = brakeXY.active;
  sample.xyRoll = brakeXY.rollDeg;
  sample.xyPitch = brakeXY.pitchDeg;
  sample.guideMs = imuTrial ? int32_t(now - testStartedMs) : (imuOnly ? -2 : -1);
  sample.verticalPid = verticalPidGains;
  sample.useMahony = useMahony;
  sample.mahonyKp = mahony.proportionalGain();
  sample.complementaryAlpha = complementaryAlpha;
  sample.mahonyValid = mahonyValid;
  sample.tilt = leveling.tilt;
  sample.levelingRoll = leveling.rollError;
  sample.levelingPitch = leveling.pitchError;
  sample.motorBase = motorBasePWM;
  std::copy_n(axisCorrectionEnabled, 3, sample.correctionsEnabled);
  sample.rateTargetRoll = rateSetpointRoll;
  sample.rateMeasuredRoll = rateRoll;
  sample.rateTargetPitch = rateSetpointPitch;
  sample.rateMeasuredPitch = ratePitch;
  sample.recoverySettledMs = recoverySettledMs;
  sample.lastRecoverySettledMs = lastRecoverySettledMs;
  const BenchLogInfo log = readBenchLogInfo();
  sample.trialId = log.id;
  sample.trialCount = log.count;
  sample.trialActive = log.active;
  sample.trialFull = log.full;
  sample.mahony[0] = normalizeAngle(mahonyAngles.roll + angleTrim.roll);
  sample.mahony[1] = normalizeAngle(mahonyAngles.pitch + angleTrim.pitch);
  sample.mahony[2] = mahonyAngles.yaw;
  sample.complementary[0] = normalizeAngle(complementaryRoll + angleTrim.roll);
  sample.complementary[1] = normalizeAngle(complementaryPitch + angleTrim.pitch);
  sample.complementary[2] = webYawRelative;
  sample.imuId = mpuID;
  sample.stopMs = lastRollReport.stopMs;
  sample.referenceVersion = benchReferenceVersion;
  sample.pulseCount = completedPulses;
  sample.pulseMissed = lastPulseMissed;
  sample.pulseLimited = lastRollReport.limitedSamples;
  sample.pulseHasReadings = lastRollReport.count > 0;
  sample.startReady[0] = benchStartAnglesReady(BenchPulseMode::Normal);
  sample.startReady[1] = benchStartAnglesReady(BenchPulseMode::Recovery);
  sample.startReady[2] = benchStartAnglesReady(BenchPulseMode::Pilot);
  sample.startReady[3] = benchStartAnglesReady(BenchPulseMode::RatePositive);
  sample.pulseMode = lastPulseMode;
  sample.pulseStartRoll = lastPulseStartRoll;
  sample.pulseStartPitch = lastPulseStartPitch;
  for (uint8_t row = 0; row < 3; ++row) std::copy_n(lastPulsePwm[row], 4, sample.pulsePwm[row]);
  sample.pulsePeakRoll = lastRollReport.summary[1].roll;
  sample.pulsePeakPitch = lastRollReport.peakPitch;
  sample.pulseStopRoll = lastRollReport.stopRoll;
  sample.pulseStopPitch = lastRollReport.stopPitch;
  snprintf(sample.stopReason, sizeof(sample.stopReason), "%s", lastRollReport.stopReason);
  snprintf(sample.benchStatus, sizeof(sample.benchStatus), "%s", benchStatus);
  std::copy_n(motorCommandPWM, 4, sample.motors);
  std::copy_n(webRawImu, 6, sample.raw);
  sample.gains = currentWebGains();
  sample.gainsSaved = gainsSaved;
  snprintf(sample.ack, sizeof(sample.ack), "%s", webAck);
  xQueueOverwrite(webSamples, &sample);
  webLastSampleMs = now;
  webPreviousValidReadings = validReadings;
  webMaxIntervalUs = webMaxWorkUs = 0;
}

void setup() {
  dashboardResetReason = esp_reset_reason();
  Serial.begin(115200);
  delay(1500);

  initializeMotorOutputs();

  // I2C rapido: a leitura de 14 bytes cai de ~1,7 ms para ~0,45 ms.
  Wire.begin(SDA_PIN, SCL_PIN);
  Wire.setClock(400000);

  imuReady = detectIMU() && configureIMU();
  loadAttitudeSettings();
  if (imuReady && motorPwmReady) {
    if (!accelGroundNeedsSave && !groundFromTwoPoses) loadGroundReference();
    calibrateIMU(ReferenceAction::RecalibrateGyro);
  }
  if (!motorPwmReady) {
    snprintf(benchStatus, sizeof(benchStatus), "Falha ao inicializar PWM. Motores bloqueados.");
  } else if (!imuReady) {
    snprintf(benchStatus, sizeof(benchStatus), "Falha ao inicializar IMU. Motores bloqueados.");
  } else {
    BP32.setup(&onConnectedController, &onDisconnectedController);
    BP32.enableVirtualDevice(false);
  }
  dashboardControlCore = static_cast<int8_t>(xPortGetCoreID());
  // Divisao dos dois nucleos:
  // - nucleo 0: radio Bluetooth (PS4), Bluepad32, Wi-Fi e pilha de rede;
  // - nucleo 1: controle de voo (prioridade alta) e servidor do painel
  //   (prioridade baixa, usa o tempo livre entre os ciclos de 5 ms).
  // Antes o painel ficava no nucleo 0 com a menor prioridade de todas e o
  // Bluetooth do PS4 tomava o tempo dele: o painel parecia travado.
  // Com a prioridade maior, o controle interrompe o painel na hora.
  vTaskPrioritySet(nullptr, CONTROL_TASK_PRIORITY);
  dashboardWebCore = dashboardControlCore;
  Preferences storage;
  if (storage.begin(BENCH_NAMESPACE, true)) {
    if (storage.getBytesLength("gimbal-web-v1") == PERSISTED_REPORT_BYTES) {
      storage.getBytes("gimbal-web-v1", &lastRollReport, PERSISTED_REPORT_BYTES);
      lastRollReport.stopReason[sizeof(lastRollReport.stopReason) - 1] = '\0';
    }
    storage.end();
  }
  loadWebGains();
  loadPilotTrim();
  if (DRORT_WIFI_SSID[0] != '\0') startWebPanel(dashboardWebCore);
  webLastSampleMs = millis();
  webPreviousValidReadings = validReadings;
  const uint32_t now = micros();
  lastSampleUs = now;
  lastThrottleUpdateUs = now;
  controlWakeTick = xTaskGetTickCount();
}

// =====================================================
// LOOP PRINCIPAL
// =====================================================

void loop() {
  if (!motorPwmReady || !imuReady) {
    servicePanelSerial();
    publishWebSample();
    delay(20);
    return;
  }

  const TickType_t ticksSinceWake = xTaskGetTickCount() - controlWakeTick;
  if (ticksSinceWake > CONTROL_PERIOD_TICKS) {
    const TickType_t skipped = (ticksSinceWake - 1) / CONTROL_PERIOD_TICKS;
    missedSlots += skipped;
    controlWakeTick += skipped * CONTROL_PERIOD_TICKS;
  }
  vTaskDelayUntil(&controlWakeTick, CONTROL_PERIOD_TICKS);

  serviceWebStop();
  serviceBenchLog();
  servicePanelSerial();

  if (imuOnly) {
    BP32.update();
  } else if (webPilotActive) {
    // O PS4 pode desarmar, mas os eixos pertencem ao navegador nesta sessao.
    BP32.update();
    ControllerPtr pad = getConnectedGamepad();
    if (pad != nullptr && pad->b()) {
      requireArmRelease = true;
      disarmMotors("[COMANDO] Circulo: desarme da pilotagem web.");
    }
  } else {
    updateRadio();
  }
  serviceWebStop();
  serviceWebRequests();
  if (pilotTrimStorage == PilotTrimStorage::Pending && !motorsArmed && !testPulseActive) {
    storePilotTrim();
  }
  if (calibrationRequested) {
    calibrationRequested = false;
    if (!motorsArmed) recalibrateBenchIMU(requestedReference);
  }
  if (testPulseActive && activePulseMode == BenchPulseMode::Pilot) updateIncrementalThrottle();
  if (testPulseActive && isRateTest(activePulseMode)) {
    const uint32_t nowMs = millis();
    if (rateTestStepStartedMs == 0 && nowMs - testStartedMs >= RATE_TEST_MAX_LEVEL_MS) {
      requireArmRelease = true;
      disarmMotors("[TAXA] Nivel inicial nao atingido; PWM zerado.");
    } else if (rateTestStepStartedMs != 0 &&
               nowMs - rateTestStepStartedMs >= RATE_TEST_STEP_MS + RATE_TEST_BRAKE_MS + RATE_TEST_MAX_LEVEL_MS) {
      requireArmRelease = true;
      disarmMotors("[TAXA] Nivel final nao atingido; PWM zerado.");
    }
  }
  if (testPulseActive && activePulseMode == BenchPulseMode::Normal &&
      millis() - testStartedMs >= TEST_DURATION_MS) {
    requireArmRelease = true;
    disarmMotors("[PULSO] Tempo encerrado; PWM zerado.");
  }
  uint32_t now = micros();

  uint32_t elapsedUs = now - lastSampleUs;
  webLastIntervalUs = elapsedUs;
  if (elapsedUs > webMaxIntervalUs) webMaxIntervalUs = elapsedUs;

  lastSampleUs = now;

  float dt = elapsedUs / 1000000.0f;

  if (dt < 0.001f || dt > 0.020f) {
    hoverClipGuard.update(false, false);
    brakeXY.reset();
    resetVerticalPid();
    timingErrors++;
    if (dt > 0.020f && testPulseActive) {
      requireArmRelease = true;
      disarmMotors("[WEB] Loop atrasou mais de 20 ms; PWM zerado.");
    }

  } else {

    uint32_t workStartUs = micros();
    bool updateOK = updateControl(dt);
    uint32_t workUs = micros() - workStartUs;
    if (workUs > webMaxWorkUs) webMaxWorkUs = workUs;

    if (!updateOK) {
      i2cErrors++;
      if (consecutiveImuErrors < 255) consecutiveImuErrors++;
      if (motorsArmed && consecutiveImuErrors >= MAX_CONSECUTIVE_IMU_ERRORS) {
        disarmMotors("[FALHA] Tres leituras consecutivas da IMU falharam; PWM zerado.");
      }
    } else {
      consecutiveImuErrors = 0;
    }
  }

  if (imuTrial) serviceImuTrial();
  // Mantem os canais PWM sincronizados com o ultimo calculo do mixer.
  writeMotorOutputs();

  publishWebSample();
}
