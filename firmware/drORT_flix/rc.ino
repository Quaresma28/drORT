// Copyright (c) 2023 Oleg Kalachev <okalachev@gmail.com>
// Repository: https://github.com/okalachev/flix
//
// drORT: o Flix le um receptor SBUS aqui. No drORT o "radio" e o controle PS4
// pelo Bluepad32. Este arquivo so preenche as mesmas variaveis que o Flix usa
// (controlRoll, controlPitch, controlYaw, controlThrottle, controlTime);
// o resto do firmware nao sabe de onde vieram.
//
// Mapeamento (modo 2), com as convencoes do Flix:
//   analogico direito X  -> controlRoll   (direita = +, rola para a direita)
//   analogico direito Y  -> controlPitch  (frente = +, nariz para baixo)
//   analogico esquerdo X -> controlYaw    (direita = +, gira para a direita)
//   analogico esquerdo Y -> controlThrottle incremental: o analogico do PS4 volta
//                           ao centro, entao empurrar sobe, puxar desce e soltar segura.
// Botoes:
//   X (cruz)          arma (throttle precisa estar em zero)
//   Circulo ou R2     desarma na hora
//   L1 + Triangulo    calibra o nivel (drone desarmado, parado no chao plano)
//   D-pad             trim de 0,5 grau: direita/esquerda = roll, cima/baixo = pitch
// O gesto do Flix tambem vale: throttle zero + analogico esquerdo todo para a
// direita arma; todo para a esquerda desarma.

// Work with the RC receiver

#include <Bluepad32.h>
#include "util.h"

float controlRoll, controlPitch, controlYaw, controlThrottle; // pilot's inputs, range [-1, 1]
float controlMode = NAN;
float controlTime = NAN; // time of the last controls update

ControllerPtr gamepad = nullptr;
int stickDeadzone = 25; // de 512, igual ao seu firmware anterior
float throttleUpRate = 0.6; // por segundo com o analogico todo para cima
float throttleDownRate = 0.7; // por segundo com o analogico todo para baixo
float trimStep = 0.5; // graus por toque no D-pad

struct Buttons { bool arm, disarm, level; };
Buttons previousButtons{};

void onConnectedController(ControllerPtr ctl) {
	if (gamepad == nullptr && ctl->isGamepad()) {
		gamepad = ctl;
		print("PS4 connected\n");
		forceLightbarUpdate();
	} else {
		ctl->disconnect(); // so um controle
	}
}

void onDisconnectedController(ControllerPtr ctl) {
	if (gamepad != ctl) return;
	gamepad = nullptr;
	// Mantem o throttle: com o controle perdido, o failsafe do Flix (safety.ino)
	// desce devagar depois de rcLossTimeout. Zera so os comandos de atitude.
	controlRoll = controlPitch = controlYaw = 0;
	print("PS4 disconnected\n");
}

void setupRC() {
	print("Setup RC (PS4 via Bluepad32)\n");
	BP32.setup(&onConnectedController, &onDisconnectedController);
	BP32.enableVirtualDevice(false);
}

float normalizeStick(int32_t value) {
	const int magnitude = abs((int)value);
	if (magnitude <= stickDeadzone) return 0;
	const float adjusted = float(magnitude - stickDeadzone) / (512 - stickDeadzone);
	return value < 0 ? -fminf(adjusted, 1) : fminf(adjusted, 1);
}

bool readRC() {
	const bool updated = BP32.update();
	if (gamepad == nullptr || !gamepad->isConnected()) return false;
	if (!updated || !gamepad->hasData()) return false;

	const float rcDt = valid(controlTime) ? constrain(t - controlTime, 0, 0.05) : 0;

	controlRoll = normalizeStick(gamepad->axisRX());
	controlPitch = -normalizeStick(gamepad->axisRY()); // Bluepad32: Y negativo = para cima/frente
	controlYaw = normalizeStick(gamepad->axisX());

	// Throttle incremental no analogico esquerdo
	const float throttleStick = -normalizeStick(gamepad->axisY());
	if (armed && mode == AUTO) controlThrottle = thrustTarget; // failsafe descendo: retoma de onde parou
	controlThrottle += throttleStick * (throttleStick > 0 ? throttleUpRate : throttleDownRate) * rcDt;
	if (!armed) controlThrottle = 0; // so acumula com o drone armado
	controlThrottle = constrain(controlThrottle, 0, 1);

	// Botoes (borda de subida)
	const Buttons buttons = {gamepad->a(), gamepad->b() || gamepad->r2(), gamepad->l1() && gamepad->y()};
	const bool armPressed = buttons.arm && !previousButtons.arm;
	const bool levelPressed = buttons.level && !previousButtons.level;
	previousButtons = buttons;
	if (buttons.disarm) {
		armed = false;
	} else if (armPressed && controlThrottle < 0.05 && imuStatus == 0) {
		armed = true;
	}
	// drORT: trim no D-pad, como no firmware antigo. Cada toque = 0,5 grau.
	// Se o drone escorrega para a direita, toque para a esquerda (e vice-versa).
	static uint8_t previousDpad = 0;
	const uint8_t dpad = gamepad->dpad();
	const uint8_t dpadPressed = dpad & ~previousDpad;
	previousDpad = dpad;
	if (dpadPressed) {
		if (dpadPressed & DPAD_RIGHT) trimRoll += trimStep;
		if (dpadPressed & DPAD_LEFT) trimRoll -= trimStep;
		if (dpadPressed & DPAD_UP) trimPitch += trimStep;
		if (dpadPressed & DPAD_DOWN) trimPitch -= trimStep;
		trimRoll = constrain(trimRoll, -10, 10);
		trimPitch = constrain(trimPitch, -10, 10);
		gamepad->playDualRumble(0, 60, 0x40, 0x40); // vibra curto: trim aplicado
		print("Trim roll %.1f pitch %.1f\n", trimRoll, trimPitch);
	}

	if (levelPressed && !armed) {
		setLightbar(150, 0, 190); // roxo: calibrando
		const bool ok = calibrateLevel(); // os offsets vao para a flash pelo syncParameters()
		setLightbar(ok ? 0 : 220, ok ? 60 : 0, ok ? 220 : 0); // azul = ok, vermelho = falhou
		delay(700);
		forceLightbarUpdate();
	}

	controlTime = t;
	return true;
}
