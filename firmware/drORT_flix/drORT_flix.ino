// Copyright (c) 2023 Oleg Kalachev <okalachev@gmail.com>
// Repository: https://github.com/okalachev/flix
//
// drORT-Flix: firmware de voo do Flix portado para o drORT.
// Mudou so o que depende do hardware: MPU em I2C (imu.ino), PWM do nucleo
// Arduino-ESP32 2.x (motors.ino), controle PS4 pelo Bluepad32 (rc.ino),
// pinos (config.h) e a retirada do Wi-Fi/MAVLink/log. O estimador, o controle
// (PID de angulo -> PID de taxa -> mixer) e os failsafes sao os do Flix.
//
// Placa na Arduino IDE: esp32-bluepad32 -> ESP32 Dev Module.

// Rede do painel web: deixe so uma das duas linhas ativa (nomes do seu WifiConfig.h).
// Sem WifiConfig.h na pasta, o drone cria a propria rede "drORT-Flix" (senha drort1234).
#define casa
//#define sitio

// Main firmware file

#include <Bluepad32.h>
#include "config.h"
#include "vector.h"
#include "quaternion.h"
#include "util.h"

extern float t, dt;
extern float controlRoll, controlPitch, controlYaw, controlThrottle, controlMode;
extern Vector gyro, acc;
extern Vector rates;
extern Quaternion attitude;
extern bool landed;
extern float motors[4];
extern bool armed;
extern float thrustTarget;

// drORT: funcao vazia de proposito. A IDE insere os prototipos antes da primeira
// funcao; com algumas versoes do ctags isso cai uma linha abaixo dela.
void sketchStart() {}

void setup() {
	setupConfig();
	setupConsole();
	print("Initializing drORT-Flix\n");
	setupParameters();
	setupPower();
	setupLED();
	setupMotors();
	setupIMU();
	setupRC();
	setupBlackbox(); // drORT
	setupWeb(); // drORT: painel web no nucleo 0
	print("Initializing complete\n");
	printHelp();
}

void loop() {
	readIMU();
	step();
	readRC();
	estimate();
	control();
	sendMotors();
	loopConsole();
	loopLED();
	loopBlackbox(); // drORT
	loopWeb(); // drORT
	syncParameters();
}
