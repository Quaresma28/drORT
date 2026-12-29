#pragma once

#include <math.h>

struct MahonyAttitude {
  float roll, pitch, yaw;
};

struct MahonyLeveling {
  float rollError, pitchError, tilt;
};

class MahonyIMU {
 public:
  float proportionalGain() const { return gravityGain; }
  void setProportionalGain(float gain) { gravityGain = gain; }

  void reset(float rollDeg, float pitchDeg, float levelRoll, float levelPitch,
             MahonyAttitude &result) {
    reference = fromTilt(levelRoll, levelPitch);
    orientation = fromTilt(rollDeg, pitchDeg);
    updateRelative(result);
  }

  bool gravityMatches(float ax, float ay, float az, float magnitude, float minAlignment) const {
    const Direction up = upInBody(orientation);
    return magnitude > 0.0f && ax * up.x + ay * up.y + az * up.z >= minAlignment * magnitude;
  }

  float projectAccelerationUp(float ax, float ay, float az) const {
    const Direction up = upInBody(orientation);
    return ax * up.x + ay * up.y + az * up.z;
  }

  // Mesma rotacao sensor -> mundo de projectAccelerationUp. O rumo e local.
  // Nao usa o trim do piloto.
  void projectHorizontal(float ax, float ay, float az, float &x, float &y) const {
    const Quaternion q = orientation;
    x = (1.0f - 2.0f * (q.y*q.y + q.z*q.z)) * ax +
        2.0f * (q.x*q.y - q.w*q.z) * ay + 2.0f * (q.x*q.z + q.w*q.y) * az;
    y = 2.0f * (q.x*q.y + q.w*q.z) * ax +
        (1.0f - 2.0f * (q.x*q.x + q.z*q.z)) * ay + 2.0f * (q.y*q.z - q.w*q.x) * az;
  }

  // Transposta de mundo <- estrutura. Usa a montagem calibrada e o yaw
  // do mesmo estimador que projetou a aceleracao. Velocidade Z aqui e zero.
  void horizontalToBody(float x, float y, float &bodyX, float &bodyY) const {
    const Quaternion q = relative;
    bodyX = (1.0f - 2.0f * (q.y*q.y + q.z*q.z)) * x +
            2.0f * (q.x*q.y + q.w*q.z) * y;
    bodyY = 2.0f * (q.x*q.y - q.w*q.z) * x +
            (1.0f - 2.0f * (q.x*q.x + q.z*q.z)) * y;
  }

  // A referencia e a rotacao fixa do sensor para a estrutura.
  void bodyRates(float &roll, float &pitch, float &yaw) const {
    const Quaternion r = reference;
    const float x = -pitch, y = roll, z = yaw;
    const float tx = 2.0f * (r.y*z - r.z*y);
    const float ty = 2.0f * (r.z*x - r.x*z);
    const float tz = 2.0f * (r.x*y - r.y*x);
    pitch = -(x + r.w*tx + r.y*tz - r.z*ty);
    roll = y + r.w*ty + r.z*tx - r.x*tz;
    yaw = z + r.w*tz + r.x*ty - r.y*tx;
  }

  void captureRateTestPose() {
    rateTestPose = orientation;
  }

  bool rateTestPoseWithin(float minAlignment) const {
    const Quaternion a = rateTestPose;
    const Quaternion b = orientation;
    return fabsf(a.w * b.w + a.x * b.x + a.y * b.y + a.z * b.z) >= minAlignment;
  }

  MahonyLeveling levelingError() const {
    return levelingFromUp(upInBody(relative));
  }

  static MahonyLeveling levelingErrorForAttitude(float rollDeg, float pitchDeg) {
    const float rollRad = rollDeg * RAD_PER_DEG;
    const float pitchRad = pitchDeg * RAD_PER_DEG;
    const float cosRoll = cosf(rollRad);
    return levelingFromUp({-sinf(rollRad), -sinf(pitchRad) * cosRoll, cosf(pitchRad) * cosRoll});
  }

  bool update(float gx, float gy, float gz, float ax, float ay, float az,
              bool trustAccel, float dt, MahonyAttitude &result) {
    gx *= RAD_PER_DEG;
    gy *= RAD_PER_DEG;
    gz *= RAD_PER_DEG;
    const Quaternion q = orientation;
    if (trustAccel) {
      const float magnitude = sqrtf(ax * ax + ay * ay + az * az);
      if (!isfinite(magnitude) || magnitude <= 0.0f) return false;
      ax /= magnitude;
      ay /= magnitude;
      az /= magnitude;
      const Direction up = upInBody(q);
      gx += gravityGain * (ay * up.z - az * up.y);
      gy += gravityGain * (az * up.x - ax * up.z);
      gz += gravityGain * (ax * up.y - ay * up.x);
    }

    const float h = 0.5f * dt;
    Quaternion next = {
        q.w - h * (q.x * gx + q.y * gy + q.z * gz),
        q.x + h * (q.w * gx + q.y * gz - q.z * gy),
        q.y + h * (q.w * gy - q.x * gz + q.z * gx),
        q.z + h * (q.w * gz + q.x * gy - q.y * gx)};
    const float norm = sqrtf(next.w * next.w + next.x * next.x +
                             next.y * next.y + next.z * next.z);
    if (!isfinite(norm) || norm <= 0.0f) return false;
    next = {next.w / norm, next.x / norm, next.y / norm, next.z / norm};
    orientation = next;
    updateRelative(result);
    return true;
  }

 private:
  struct Quaternion { float w, x, y, z; };
  struct Direction { float x, y, z; };
  static MahonyLeveling levelingFromUp(const Direction &up) {
    const float sine = sqrtf(up.x * up.x + up.y * up.y);
    const float tilt = atan2f(sine, up.z) / RAD_PER_DEG;
    if (sine < 0.0001f) {
      // Com os eixos Z opostos, qualquer eixo horizontal e uma solucao.
      return up.z < 0.0f ? MahonyLeveling{tilt, 0.0f, tilt}
                         : MahonyLeveling{0.0f, 0.0f, tilt};
    }
    const float scale = tilt / sine;
    // Z do drone x Z do repouso, no referencial atual do drone.
    return {up.x * scale, up.y * scale, tilt};
  }

  static Quaternion fromTilt(float rollDeg, float pitchDeg) {
    // O eixo X do sensor tem sinal oposto ao pitch do drone.
    const float x = -pitchDeg * RAD_PER_DEG * 0.5f;
    const float y = rollDeg * RAD_PER_DEG * 0.5f;
    return {cosf(x) * cosf(y), sinf(x) * cosf(y),
            cosf(x) * sinf(y), -sinf(x) * sinf(y)};
  }

  void updateRelative(MahonyAttitude &result) {
    // mundo <- sensor <- estrutura. O yaw nao gira o offset de montagem.
    const Quaternion r = reference;
    const Quaternion q = orientation;
    const float w = q.w*r.w + q.x*r.x + q.y*r.y + q.z*r.z;
    const float x = q.x*r.w - q.w*r.x - q.y*r.z + q.z*r.y;
    const float y = q.y*r.w - q.w*r.y - q.z*r.x + q.x*r.z;
    const float z = q.z*r.w - q.w*r.z - q.x*r.y + q.y*r.x;
    relative = {w, x, y, z};
    result.roll = asinf(fmaxf(-1.0f, fminf(1.0f, 2.0f * (w * y - z * x)))) / RAD_PER_DEG;
    result.pitch = -atan2f(2.0f * (w * x + y * z), 1.0f - 2.0f * (x * x + y * y)) / RAD_PER_DEG;
    result.yaw = atan2f(2.0f * (w * z + x * y), 1.0f - 2.0f * (y * y + z * z)) / RAD_PER_DEG;
  }

  static Direction upInBody(const Quaternion &q) {
    return {2.0f * (q.x * q.z - q.w * q.y),
            2.0f * (q.w * q.x + q.y * q.z),
            1.0f - 2.0f * (q.x * q.x + q.y * q.y)};
  }
  static constexpr float RAD_PER_DEG = 0.017453292519943295f;
  // Ganho proporcional do Mahony sobre o produto vetorial completo.
  // A correcao integral fica desativada. O offset do giro vem da calibracao.
  float gravityGain = 0.10f;
  Quaternion reference{1.0f, 0.0f, 0.0f, 0.0f};
  Quaternion orientation = reference;
  Quaternion relative{1.0f, 0.0f, 0.0f, 0.0f};
  Quaternion rateTestPose = reference;
};
