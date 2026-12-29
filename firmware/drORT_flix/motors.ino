// Copyright (c) 2023 Oleg Kalachev <okalachev@gmail.com>
// Repository: https://github.com/okalachev/flix
//
// drORT: mesmo PWM do Flix (78 kHz, 10 bits, modo ciclo de trabalho), escrito com
// a API LEDC do nucleo Arduino-ESP32 2.x (ledcSetup/ledcAttachPin), que e o
// nucleo da placa esp32-bluepad32.

// PWM control for motors

#include "util.h"

float motors[4]; // normalized motor thrusts in range [0..1]

int motorPins[4] = {-1, -1, -1, -1}; // default pin numbers
int pwmFrequency = 78000;
int pwmResolution = 10;
int pwmStop = 0;
int pwmMin = 0;
int pwmMax = -1; // -1 means duty cycle mode

const int MOT_RL = 0, MOT_RR = 1, MOT_FR = 2, MOT_FL = 3;

int attachedPins[4] = {-1, -1, -1, -1};

void setupMotors() {
	print("Setup motors\n");
	// Configure pins
	for (int i = 0; i < 4; i++) {
		if (attachedPins[i] >= 0 && attachedPins[i] != motorPins[i]) { // when reconfiguring
			ledcDetachPin(attachedPins[i]);
			pinMode(attachedPins[i], OUTPUT);
			digitalWrite(attachedPins[i], LOW);
			attachedPins[i] = -1;
		}
		if (motorPins[i] < 0) continue; // skip unassigned motors
		pinMode(motorPins[i], OUTPUT);
		digitalWrite(motorPins[i], LOW); // gate em LOW antes do PWM
		const double frequency = ledcSetup(i, pwmFrequency, pwmResolution); // canal LEDC = indice do motor
		if (frequency > 0) pwmFrequency = round(frequency);
		ledcAttachPin(motorPins[i], i);
		attachedPins[i] = motorPins[i];
	}
	sendMotors();
}

void sendMotors() {
	for (int i = 0; i < 4; i++) {
		if (motorPins[i] < 0) continue; // skip unassigned motors
		ledcWrite(i, getDutyCycle(motors[i]));
	}
}

int getDutyCycle(float value) {
	value = constrain(value, 0, 1);

	if (pwmMax >= 0) { // pwm mode
		float pwm = mapf(value, 0, 1, pwmMin, pwmMax);
		if (value == 0) pwm = pwmStop;
		float duty = mapf(pwm, 0, 1000000 / pwmFrequency, 0, (1 << pwmResolution) - 1);
		return round(duty);
	} else { // duty cycle mode
		return round(value * ((1 << pwmResolution) - 1));
	}
}

bool motorsActive() {
	return motors[0] != 0 || motors[1] != 0 || motors[2] != 0 || motors[3] != 0;
}

void testMotor(int n, float thrust) {
	if (armed) return; // drORT: teste so com o drone desarmado
	print("Testing motor %d\n", n);
	motors[n] = thrust;
	delay(50); // ESP32 may need to wait until the end of the current cycle to change duty https://github.com/espressif/arduino-esp32/issues/5306
	sendMotors();
	pause(3);
	motors[n] = 0;
	sendMotors();
	print("Done\n");
}
