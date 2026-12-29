// drORT: gravador de voo (caixa-preta) para o painel web.
// Grava 100 vezes por segundo enquanto armado, guardando os ultimos 15 s do voo.
// Ao armar de novo, comeca um voo novo. Baixe pelo painel: "Baixar voo (CSV)".
// Os mesmos sinais que o log do Flix registra (atitude, alvo, velocidades, motores).

#include "util.h"

struct FlightSample {
	uint32_t timeMs;
	int16_t roll, pitch, yaw;                // graus * 100
	int16_t rollTarget, pitchTarget;         // graus * 100
	int16_t rateX, rateY, rateZ;             // graus/s * 10
	int16_t rateTargetX, rateTargetY, rateTargetZ; // graus/s * 10
	int16_t torqueX, torqueY, torqueZ;       // * 1000
	int16_t motor[4];                        // * 1000, ordem RL RR FR FL (indices do Flix)
	int16_t thrust;                          // * 1000
	int16_t stickRoll, stickPitch, stickYaw; // * 1000
	uint8_t armed, mode;
};

const int BLACKBOX_RATE = 100;
FlightSample *blackbox = nullptr;
int blackboxCapacity = 0;
volatile int blackboxCount = 0; // amostras validas
volatile int blackboxHead = 0;  // proxima posicao de escrita
volatile uint32_t blackboxFlight = 0; // numero do voo
uint32_t blackboxStartMs = 0;

extern Vector ratesTarget, torqueTarget;
extern int mode;
extern Quaternion attitudeTarget;

void setupBlackbox() {
	// Deixa pelo menos 90 KB livres para o Wi-Fi e o painel, que iniciam depois
	const int freeForLog = (int)ESP.getMaxAllocHeap() - 90 * 1024;
	int seconds = constrain(freeForLog / (int)(sizeof(FlightSample) * BLACKBOX_RATE), 0, 15);
	for (; seconds >= 3 && !blackbox; seconds -= 1) {
		blackboxCapacity = seconds * BLACKBOX_RATE;
		blackbox = (FlightSample *)malloc(sizeof(FlightSample) * blackboxCapacity);
	}
	if (!blackbox) blackboxCapacity = 0;
	print("Blackbox: %d s\n", blackboxCapacity / BLACKBOX_RATE);
}

int16_t clampToInt16(float value) {
	if (!isfinite(value)) return INT16_MIN;
	return (int16_t)constrain(lroundf(value), -32767, 32767);
}

void loopBlackbox() {
	if (!blackbox) return;
	static bool wasArmed = false;
	static float disarmTime = NAN;
	if (armed && !wasArmed) { // voo novo
		blackboxCount = 0;
		blackboxHead = 0;
		blackboxStartMs = millis();
		blackboxFlight++;
	}
	if (!armed && wasArmed) disarmTime = t;
	wasArmed = armed;
	const bool recording = armed || (t - disarmTime < 1); // 1 s depois de desarmar
	if (!recording) return;

	static Rate rate(BLACKBOX_RATE);
	if (!rate) return;

	FlightSample &s = blackbox[blackboxHead];
	s.timeMs = millis() - blackboxStartMs;
	s.roll = clampToInt16(degrees(attitude.getRoll()) * 100);
	s.pitch = clampToInt16(degrees(attitude.getPitch()) * 100);
	s.yaw = clampToInt16(degrees(attitude.getYaw()) * 100);
	s.rollTarget = clampToInt16(degrees(attitudeTarget.getRoll()) * 100);
	s.pitchTarget = clampToInt16(degrees(attitudeTarget.getPitch()) * 100);
	s.rateX = clampToInt16(degrees(rates.x) * 10);
	s.rateY = clampToInt16(degrees(rates.y) * 10);
	s.rateZ = clampToInt16(degrees(rates.z) * 10);
	s.rateTargetX = clampToInt16(degrees(ratesTarget.x) * 10);
	s.rateTargetY = clampToInt16(degrees(ratesTarget.y) * 10);
	s.rateTargetZ = clampToInt16(degrees(ratesTarget.z) * 10);
	s.torqueX = clampToInt16(torqueTarget.x * 1000);
	s.torqueY = clampToInt16(torqueTarget.y * 1000);
	s.torqueZ = clampToInt16(torqueTarget.z * 1000);
	for (int i = 0; i < 4; i++) s.motor[i] = clampToInt16(motors[i] * 1000);
	s.thrust = clampToInt16(thrustTarget * 1000);
	s.stickRoll = clampToInt16(controlRoll * 1000);
	s.stickPitch = clampToInt16(controlPitch * 1000);
	s.stickYaw = clampToInt16(controlYaw * 1000);
	s.armed = armed;
	s.mode = mode;

	blackboxHead = (blackboxHead + 1) % blackboxCapacity;
	if (blackboxCount < blackboxCapacity) blackboxCount++;
}

// Posicao no buffer da amostra i do voo, da mais antiga (0) para a mais nova (blackboxCount - 1).
// (So tipos simples na assinatura: a IDE gera os prototipos antes das structs.)
int blackboxIndex(int i) {
	const int start = blackboxCount < blackboxCapacity ? 0 : blackboxHead;
	return (start + i) % blackboxCapacity;
}
