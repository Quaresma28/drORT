// Copyright (c) 2023 Oleg Kalachev <okalachev@gmail.com>
// Repository: https://github.com/okalachev/flix
//
// drORT: o drORT nao tem fita WS2812. O LED da placa segue o Flix (aceso/piscando)
// e a cor do modo, que o Flix mostra na fita, vai para a barra de luz do PS4:
//   azul       desarmado, pronto
//   verde      armado em STAB (mesma cor do Flix)
//   roxo       AUTO = failsafe descendo (mesma cor do Flix)
//   vermelho   piscando: IMU com erro

// LED control

#include "util.h"

int ledPin = LED_BUILTIN;

extern ControllerPtr gamepad;
extern int imuStatus;
extern bool gyroBiasReady;

struct Color { uint8_t r, g, b; };
Color lightbarSent = {1, 1, 1};

void setupLED() {
	if (ledPin < 0) return;
	pinMode(ledPin, OUTPUT);
	digitalWrite(ledPin, LOW);
}

void setLightbar(uint8_t r, uint8_t g, uint8_t b) {
	if (gamepad == nullptr || !gamepad->isConnected()) return;
	if (lightbarSent.r == r && lightbarSent.g == g && lightbarSent.b == b) return;
	gamepad->setColorLED(r, g, b);
	lightbarSent = {r, g, b};
}

void forceLightbarUpdate() {
	lightbarSent = {1, 1, 1}; // cor impossivel: a proxima chamada envia de novo
}

void loopLED() {
	static Rate rate(10);
	if (!rate) return;

	const bool blink = fmod(t, 1.0f) < 0.5f;
	const bool imuError = imuStatus != 0;

	if (ledPin >= 0) {
		const bool on = imuError ? blink : (armed || (gamepad != nullptr && gamepad->isConnected()) || blink);
		digitalWrite(ledPin, on ? HIGH : LOW);
	}

	if (imuError) setLightbar(blink ? 255 : 0, 0, 0);
	else if (!armed && !gyroBiasReady) setLightbar(200, 140, 0); // amarelo: parado, calibrando o giroscopio
	else if (!armed) setLightbar(0, 0, 60);
	else if (mode == AUTO) setLightbar(220, 20, 250);
	else setLightbar(30, 180, 50);
}
