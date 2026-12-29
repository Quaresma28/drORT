// Copyright (c) 2023 Oleg Kalachev <okalachev@gmail.com>
// Repository: https://github.com/okalachev/flix
//
// drORT: o mesmo console do Flix (Serial 115200, Monitor Serial da Arduino IDE),
// sem os comandos de Wi-Fi, ESP-NOW, MAVLink, log e calibracao de radio SBUS.
// Nao e preciso para voar: o PS4 arma, desarma e calibra o nivel.

// Implementation of command line interface

#include "pid.h"
#include "vector.h"
#include "util.h"
#include "filter.h"

extern const int RAW, ACRO, STAB, AUTO;
extern float t, dt, loopRate, controlTime;
extern int mode;
extern bool armed;
extern LowPassFilter<Vector> gyroBiasFilter;
extern bool gyroBiasReady;
extern int gyroBiasUpdates;
extern float voltage;
extern ControllerPtr gamepad;

const char* help =
"drORT-Flix - firmware do Flix portado para o drORT (PS4 via Bluepad32)\n"
"Flix (C) Oleg Kalachev - https://github.com/okalachev/flix\n\n"
"Commands:\n\n"
"help - show help\n"
"p - show all parameters\n"
"p <str> - show parameters starting with str\n"
"p <name> <value> - set parameter\n"
"preset - reset parameters\n"
"time - show time info\n"
"imu - show IMU data\n"
"ca - calibrate accel (6 positions)\n"
"lvl - calibrate level (drone flat and still; same as L1+Triangle)\n"
"st - show state estimation\n"
"arm - arm the drone\n"
"disarm - disarm the drone\n"
"raw/stab/acro/auto - set mode\n"
"rc - show PS4 data\n"
"wifi - show web panel address\n"
"mot - show motor output\n"
"mfr/mfl/mrr/mrl [<thrust>] - test motor (remove props)\n"
"sys - show system info\n"
"reset - reset drone's state\n"
"reboot - reboot the drone\n";

void setupConsole() {
	Serial.begin(115200);
}

void print(const char* format, ...) {
	char buf[1500];
	va_list args;
	va_start(args, format);
	vsnprintf(buf, sizeof(buf), format, args);
	va_end(args);
	Serial.print(buf); // UART da placa: escoa sozinha mesmo sem cabo
	webConsoleAppend(buf); // drORT: aparece tambem no console do painel web
}

void pause(float duration) {
	float start = t;
	while (t - start < duration) {
		step();
		loopConsole();
		BP32.update(); // drORT: mantem o Bluetooth do PS4 atendido
		delay(50);
	}
}

void doCommand(String str, bool echo = false) {
	// parse command
	String arg[5];
	split(str, arg);
	String command = arg[0];
	if (command.isEmpty()) return;

	// echo command
	if (echo) {
		print("> %s\n", str.c_str());
	}

	command.toLowerCase();

	// execute command
	if (command == "help") {
		printHelp();
	} else if (command == "p" && arg[2] == "") {
		printParameters(arg[1].c_str());
	} else if (command == "p") {
		bool success = setParameter(arg[1].c_str(), arg[2].toFloat());
		if (success) {
			arg[1].toUpperCase();
			print("%s = %g\n", arg[1].c_str(), getParameter(arg[1].c_str()));
		} else {
			print("Cannot set parameter: %s\n", arg[1].c_str());
		}
	} else if (command == "preset") {
		resetParameters();
	} else if (command == "time") {
		print("Time: %f\n", t);
		print("Loop rate: %.0f\n", loopRate);
		print("dt: %f\n", dt);
	} else if (command == "imu") {
		printIMUInfo();
		printIMUCalibration();
		print("landed: %d\n", landed);
	} else if (command == "st") {
		print("rates: %g %g %g\n", rates.x, rates.y, rates.z);
		print("attitude: %g %g %g %g\n", attitude.w, attitude.x, attitude.y, attitude.z);
		print("roll: %g° pitch: %g° yaw: %g°\n", degrees(attitude.getRoll()), degrees(attitude.getPitch()), degrees(attitude.getYaw()));
		print("landed: %d\n", landed);
	} else if (command == "arm") {
		armed = true;
	} else if (command == "disarm") {
		armed = false;
	} else if (command == "raw") {
		mode = RAW;
	} else if (command == "stab") {
		mode = STAB;
	} else if (command == "acro") {
		mode = ACRO;
	} else if (command == "auto") {
		mode = AUTO;
	} else if (command == "rc") {
		print("PS4: %s\n", gamepad != nullptr && gamepad->isConnected() ? "connected" : "not connected");
		if (gamepad != nullptr && gamepad->isConnected()) {
			print("LX %d LY %d RX %d RY %d battery %d\n", gamepad->axisX(), gamepad->axisY(),
				gamepad->axisRX(), gamepad->axisRY(), gamepad->battery());
		}
		print("roll: %g pitch: %g yaw: %g throttle: %g mode: %g\n",
			controlRoll, controlPitch, controlYaw, controlThrottle, controlMode);
		print("time: %.1f\n", controlTime);
		print("mode: %s\n", getModeName());
		print("armed: %d\n", armed);
	} else if (command == "wifi") {
		printWebInfo();
	} else if (command == "ca") {
		calibrateAccel();
	} else if (command == "lvl") {
		calibrateLevel();
	} else if (command == "mfr") {
		testMotor(MOT_FR, arg[1].isEmpty() ? 0.2 : arg[1].toFloat());
	} else if (command == "mfl") {
		testMotor(MOT_FL, arg[1].isEmpty() ? 0.2 : arg[1].toFloat());
	} else if (command == "mrr") {
		testMotor(MOT_RR, arg[1].isEmpty() ? 0.2 : arg[1].toFloat());
	} else if (command == "mrl") {
		testMotor(MOT_RL, arg[1].isEmpty() ? 0.2 : arg[1].toFloat());
	} else if (command == "mot") {
		print("front-right %g front-left %g rear-right %g rear-left %g\n",
			motors[MOT_FR], motors[MOT_FL], motors[MOT_RR], motors[MOT_RL]);
	} else if (command == "sys") {
		print("Chip: %s\n", ESP.getChipModel());
		print("Temperature: %.1f °C\n", temperatureRead());
		print("Total RAM: %d KB\n", ESP.getHeapSize() / 1024);
		print("Free heap: %d KB\n", ESP.getFreeHeap() / 1024);
		print("Reset reason: %d\n", esp_reset_reason());
		print("Loop core: %d\n", xPortGetCoreID());
		print("Version: %s\n", VERSION);
		print("Build date: " __DATE__ " " __TIME__ "\n");
	} else if (command == "reset") {
		attitude = Quaternion();
		gyroBiasFilter.reset();
		gyroBiasReady = false; // drORT: reaprende com o drone parado
		gyroBiasUpdates = 0;
	} else if (command == "reboot") {
		ESP.restart();
	} else {
		print("Invalid command: %s\n", command.c_str());
	}
}

void loopConsole() {
	static String input;

	while (Serial.available()) {
		char c = Serial.read();
		if (c == '\n' || c == '\r') {
			doCommand(input);
			input.clear();
		} else {
			input += c;
		}
	}
}

void printHelp() {
	print("%s\n", help);
}
