// Copyright (c) 2026 Oleg Kalachev <okalachev@gmail.com>
// Repository: https://github.com/okalachev/flix
//
// drORT: configuracao da placa drORT (ESP32 Wemos D1 mini + MPU6500/MPU6050 em I2C
// + MOSFETs TO-252 + controle PS4 pelo Bluepad32). O resto do firmware e o Flix.

// Board config and parameter defaults

#pragma once

#ifndef VERSION
#define VERSION "drORT-flix"
#endif

#ifndef LED_BUILTIN
#define LED_BUILTIN 2 // LED da Wemos D1 mini ESP32 (GPIO2, livre na PCB do drORT)
#endif

#if ESP_ARDUINO_VERSION_MAJOR >= 3
#error "Este port e para a placa esp32-bluepad32 (nucleo Arduino-ESP32 2.x). Selecione Tools -> Board -> esp32-bluepad32 -> ESP32 Dev Module."
#endif

#include "filter.h"
#include "vector.h"

// Declare configuration variables
extern int imuSdaPin, imuSclPin;
extern Vector imuRotation;
extern int motorPins[4];
extern int pwmFrequency, pwmResolution, pwmStop, pwmMin, pwmMax;
extern int ledPin;
extern int stickDeadzone;
extern float throttleUpRate, throttleDownRate, trimStep;
extern float trimRoll, trimPitch;
extern int yawDirection;
extern int webEnabled;
extern float rcLossTimeout, descendTime, disarmTilt;
extern const int MOT_RL, MOT_RR, MOT_FR, MOT_FL;

void setupConfig() {
	// I2C do MPU na PCB do drORT
	imuSdaPin = 21;
	imuSclPin = 22;

	// Eixos do MPU no drORT, conferidos com o seu codigo anterior:
	// X do sensor aponta para a esquerda e Y para tras. E a mesma rotacao padrao do Flix.
	imuRotation = Vector(0, 0, PI / 2);

	// Motores conforme a PCB (o motor Mn e acionado pelo MOSFET Qn).
	// Vista de cima, frente = lado do Q3/Q4:
	//   Q3 (GPIO16) frente esq.   Q4 (GPIO13) frente dir.
	//   Q2 (GPIO17) tras esq.     Q1 (GPIO26) tras dir.
	motorPins[MOT_RL] = 17; // Q2
	motorPins[MOT_RR] = 26; // Q1
	motorPins[MOT_FR] = 13; // Q4
	motorPins[MOT_FL] = 16; // Q3

	ledPin = LED_BUILTIN;
}
