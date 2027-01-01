// Copyright (c) 2024 Oleg Kalachev <okalachev@gmail.com>
// Repository: https://github.com/okalachev/flix

// Parameters storage in flash memory
// drORT: mesma tabela do Flix, sem os itens de Wi-Fi, MAVLink, log, SBUS, LED e bateria.

#include <Preferences.h>
#include "util.h"

Preferences storage;

struct Parameter {
	const char *name; // max length is 15
	Value value; // pointer to the variable
	float initial; // default value
	float cache; // what's stored in flash
	void (*callback)(); // called after parameter change
	Parameter(const char *name, Value value, void (*callback)() = nullptr) : name(name), value(value), callback(callback) {};
};

Parameter parameters[] = {
	// control
	{"CTL_RATE_R_P", &rollRatePID.p},
	{"CTL_RATE_R_I", &rollRatePID.i},
	{"CTL_RATE_R_D", &rollRatePID.d},
	{"CTL_RATE_R_WU", &rollRatePID.windup},
	{"CTL_RATE_R_D_A", &rollRatePID.lpf.alpha},
	{"CTL_RATE_P_P", &pitchRatePID.p},
	{"CTL_RATE_P_I", &pitchRatePID.i},
	{"CTL_RATE_P_D", &pitchRatePID.d},
	{"CTL_RATE_P_WU", &pitchRatePID.windup},
	{"CTL_RATE_P_D_A", &pitchRatePID.lpf.alpha},
	{"CTL_RATE_Y_P", &yawRatePID.p},
	{"CTL_RATE_Y_I", &yawRatePID.i},
	{"CTL_RATE_Y_D", &yawRatePID.d},
	{"CTL_RATE_Y_WU", &yawRatePID.windup},
	{"CTL_RATE_Y_D_A", &yawRatePID.lpf.alpha},
	{"CTL_RATE_P_MAX", &maxRate.y},
	{"CTL_RATE_R_MAX", &maxRate.x},
	{"CTL_RATE_Y_MAX", &maxRate.z},
	{"CTL_ATT_R_P", &rollPID.p},
	{"CTL_ATT_P_P", &pitchPID.p},
	{"CTL_ATT_Y_P", &yawPID.p},
	{"CTL_ATT_MAX", &tiltMax},
	{"CTL_YAW_DIR", &yawDirection}, // drORT: -1 (padrao) ou 1, conforme o giro dos motores
	{"CTL_TRIM_R", &trimRoll}, // drORT: trim em graus
	{"CTL_TRIM_P", &trimPitch},
	// imu
	{"IMU_MODEL", &imuModel},
	{"IMU_PIN_SDA", &imuSdaPin},
	{"IMU_PIN_SCL", &imuSclPin},
	{"IMU_ROT_ROLL", &imuRotation.x},
	{"IMU_ROT_PITCH", &imuRotation.y},
	{"IMU_ROT_YAW", &imuRotation.z},
	{"IMU_ACC_BIAS_X", &accBias.x},
	{"IMU_ACC_BIAS_Y", &accBias.y},
	{"IMU_ACC_BIAS_Z", &accBias.z},
	{"IMU_ACC_SCALE_X", &accScale.x},
	{"IMU_ACC_SCALE_Y", &accScale.y},
	{"IMU_ACC_SCALE_Z", &accScale.z},
	{"IMU_GYRO_BIAS_A", &gyroBiasFilter.alpha},
	// estimate
	{"EST_ACC_WEIGHT", &accWeight},
	{"EST_LVL_WEIGHT", &levelWeight},
	{"EST_RATES_LPF_A", &ratesFilter.alpha},
	// motors
	{"MOT_PIN_FL", &motorPins[MOT_FL], setupMotors},
	{"MOT_PIN_FR", &motorPins[MOT_FR], setupMotors},
	{"MOT_PIN_RL", &motorPins[MOT_RL], setupMotors},
	{"MOT_PIN_RR", &motorPins[MOT_RR], setupMotors},
	{"MOT_PWM_FREQ", &pwmFrequency, setupMotors},
	{"MOT_PWM_RES", &pwmResolution, setupMotors},
	{"MOT_PWM_STOP", &pwmStop},
	{"MOT_PWM_MIN", &pwmMin},
	{"MOT_PWM_MAX", &pwmMax},
	// rc (drORT: PS4)
	{"RC_DEADZONE", &stickDeadzone},
	{"RC_THR_UP", &throttleUpRate},
	{"RC_THR_DOWN", &throttleDownRate},
	{"RC_TRIM_STEP", &trimStep},
	// safety
	{"SF_RC_LOSS_TIME", &rcLossTimeout},
	{"SF_DESCEND_TIME", &descendTime},
	{"SF_DISARM_TILT", &disarmTilt},
	// web (drORT)
	{"WEB_ENABLE", &webEnabled},
};

void setupParameters() {
	print("Setup parameters\n");
	storage.begin("drortflix"); // drORT: nao renomear, senao as calibracoes ja salvas no drone se perdem
	// Read parameters from storage
	for (auto &parameter : parameters) {
		parameter.initial = parameter.value.get();
		if (storage.isKey(parameter.name)) {
			parameter.value.set(storage.getFloat(parameter.name));
		}
		parameter.cache = parameter.value.get();
	}
}

float getParameterDefault(int index) { // drORT: para o painel web
	if (index < 0 || index >= parametersCount()) return NAN;
	return parameters[index].initial;
}

int parametersCount() {
	return ARRAY_SIZE(parameters);
}

const char *getParameterName(int index) {
	if (index < 0 || index >= parametersCount()) return "";
	return parameters[index].name;
}

float getParameter(int index) {
	if (index < 0 || index >= parametersCount()) return NAN;
	return parameters[index].value.get();
}

float getParameter(const char *name) {
	for (auto &parameter : parameters) {
		if (strcasecmp(parameter.name, name) == 0) {
			return parameter.value.get();
		}
	}
	return NAN;
}

bool setParameter(const char *name, const float value) {
	for (auto &parameter : parameters) {
		if (strcasecmp(parameter.name, name) == 0) {
			bool success = parameter.value.set(value);
			if (parameter.callback) parameter.callback();
			return success;
		}
	}
	return false;
}

void syncParameters() {
	static Rate rate(1);
	if (!rate) return; // sync once per second
	if (motorsActive()) return; // don't use flash while flying, it may cause a delay

	for (auto &parameter : parameters) {
		if (floatEquals(parameter.value.get(), parameter.cache)) continue; // no change

		storage.putFloat(parameter.name, parameter.value.get());
		parameter.cache = parameter.value.get(); // update cache
	}
}

void printParameters(const char *filter) {
	print("Name             Value          [Default]\n");
	for (auto &parameter : parameters) {
		if (strncasecmp(parameter.name, filter, strlen(filter))) continue;

		if (floatEquals(parameter.value.get(), parameter.initial)) { // parameter changed
			print("%-15s  %-13g\n", parameter.name, parameter.value.get());
		} else {
			print("%-15s  %-13g  [%g]\n", parameter.name, parameter.value.get(), parameter.initial);
		}
	}
}

void resetParameters() {
	storage.clear();
	ESP.restart();
}
