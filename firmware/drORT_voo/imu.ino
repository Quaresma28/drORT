// Copyright (c) 2023 Oleg Kalachev <okalachev@gmail.com>
// Repository: https://github.com/okalachev/flix
//
// drORT: o Flix le o IMU pela biblioteca FlixPeriph, que exige o nucleo
// Arduino-ESP32 3.x. Aqui o MPU6500/MPU6050 e lido direto pelo I2C, com os
// mesmos ajustes que a FlixPeriph aplica (giro 2000 graus/s, acelerometro 4 g,
// DLPF de 184 Hz e 1 kHz). Calibracao do giro e do acelerometro iguais ao Flix.

// Work with the IMU sensor

#include <Wire.h>
#include "vector.h"
#include "filter.h"
#include "util.h"

int imuModel = -1; // 1 - MPU9250/MPU6500, 3 - MPU6050 (detectado pelo WHO_AM_I)
int imuSdaPin = SDA, imuSclPin = SCL;
uint8_t imuAddress = 0;
uint8_t imuWhoAmI = 0;
int imuStatus = 0; // 0 - OK, 1 - nao encontrado, 2 - sem dados novos
uint32_t imuErrors = 0;
float imuTemp = NAN;
Vector imuRotation(0, 0, PI / 2); // imu orientation as Euler angles

Vector gyro; // gyroscope output, rad/s
Vector gyroBias;

Vector acc; // accelerometer output, m/s/s
Vector accBias;
Vector accScale(1, 1, 1);

LowPassFilter<Vector> gyroBiasFilter(0.001);
bool gyroBiasReady = false; // drORT: so arma depois que o erro do giroscopio foi medido
int gyroBiasUpdates = 0;

float accelLsbPerG = 8192; // +/-4 g
const float GYRO_LSB_PER_DPS = 16.4; // +/-2000 graus/s
const uint32_t IMU_DATA_TIMEOUT_US = 20000;

bool imuWrite(uint8_t reg, uint8_t value) {
	Wire.beginTransmission(imuAddress);
	Wire.write(reg);
	Wire.write(value);
	return Wire.endTransmission() == 0;
}

bool imuRead(uint8_t reg, uint8_t *data, uint8_t count) {
	Wire.beginTransmission(imuAddress);
	Wire.write(reg);
	if (Wire.endTransmission(false) != 0) return false;
	if (Wire.requestFrom(imuAddress, count) != count) {
		while (Wire.available()) Wire.read();
		return false;
	}
	for (uint8_t i = 0; i < count; i++) data[i] = Wire.read();
	return true;
}

void setupIMU() {
	print("Setup IMU\n");
	Wire.begin(imuSdaPin, imuSclPin);
	Wire.setClock(400000);

	imuAddress = 0;
	const uint8_t addresses[] = {0x68, 0x69};
	for (uint8_t address : addresses) {
		imuAddress = address;
		uint8_t id = 0;
		if (imuRead(0x75, &id, 1) && (id == 0x70 || id == 0x71 || id == 0x73 || id == 0x68)) {
			imuWhoAmI = id;
			break;
		}
		imuAddress = 0;
	}
	if (!imuAddress) {
		imuStatus = 1;
		print("IMU not found! Check SDA/SCL\n");
		return;
	}
	imuModel = imuWhoAmI == 0x68 ? 3 : 1;

	imuWrite(0x6B, 0x80); // reset
	delay(100);
	imuWrite(0x6B, 0x01); // clock from gyro PLL
	imuWrite(0x6C, 0x00); // all axes enabled
	delay(10);
	configureIMU();
	imuStatus = 0;
	calibrateGyroAtBoot();
}

// drORT: o Flix aprende o erro do giroscopio aos poucos, com o drone parado no chao.
// Aqui ele tambem e medido ao ligar (1 s), como no firmware antigo do drORT, para que
// o drone nao arme com o giroscopio ainda sem calibrar.
void calibrateGyroAtBoot() {
	Vector sum, minimum(INFINITY, INFINITY, INFINITY), maximum(-INFINITY, -INFINITY, -INFINITY), g, a;
	int count = 0;
	for (int i = 0; i < 1000; i++) {
		if (!waitForData(g, a)) continue;
		sum = sum + g;
		minimum = Vector(fminf(minimum.x, g.x), fminf(minimum.y, g.y), fminf(minimum.z, g.z));
		maximum = Vector(fmaxf(maximum.x, g.x), fmaxf(maximum.y, g.y), fmaxf(maximum.z, g.z));
		count++;
	}
	const Vector spread = maximum - minimum;
	const float stillLimit = radians(4); // ruido normal parado: menos de 1 grau/s
	if (count < 500 || spread.x > stillLimit || spread.y > stillLimit || spread.z > stillLimit) {
		print("Gyro boot calibration skipped: drone moving (keep it still for 3 s)\n");
		return;
	}
	gyroBias = gyroBiasFilter.update(sum / count); // inicia o filtro do Flix com a media
	gyroBiasReady = true;
	print("Gyro bias: %f %f %f\n", gyroBias.x, gyroBias.y, gyroBias.z);
}

void setAccelRange(int rangeG) {
	imuWrite(0x1C, rangeG == 2 ? 0x00 : 0x08);
	accelLsbPerG = rangeG == 2 ? 16384 : 8192;
}

void configureIMU() {
	setAccelRange(4); // IMU::ACCEL_RANGE_4G
	imuWrite(0x1B, 0x18); // IMU::GYRO_RANGE_2000DPS
	imuWrite(0x1A, 0x01); // IMU::DLPF_MAX (184 Hz)
	if (imuModel == 1) imuWrite(0x1D, 0x01); // MPU6500: acelerometro tambem em 184 Hz
	imuWrite(0x19, 0x00); // IMU::RATE_1KHZ_APPROX
	imuWrite(0x38, 0x01); // flag de dado novo (o pino INT nao e ligado na PCB)
	delay(10);
}

// Le INT_STATUS e os dados num unico acesso, como a FlixPeriph. Devolve true so com dado novo.
bool readIMUData(Vector& g, Vector& a) {
	uint8_t d[15];
	if (!imuRead(0x3A, d, sizeof(d))) {
		imuErrors++;
		return false;
	}
	if (!(d[0] & 0x01)) return false; // RAW_DATA_RDY
	const float accScaleSI = ONE_G / accelLsbPerG;
	const float gyroScaleSI = DEG_TO_RAD / GYRO_LSB_PER_DPS;
	a.x = int16_t(d[1] << 8 | d[2]) * accScaleSI;
	a.y = int16_t(d[3] << 8 | d[4]) * accScaleSI;
	a.z = int16_t(d[5] << 8 | d[6]) * accScaleSI;
	const int16_t temp = int16_t(d[7] << 8 | d[8]);
	imuTemp = imuModel == 3 ? temp / 340.0f + 36.53f : temp / 333.87f + 21.0f;
	g.x = int16_t(d[9] << 8 | d[10]) * gyroScaleSI;
	g.y = int16_t(d[11] << 8 | d[12]) * gyroScaleSI;
	g.z = int16_t(d[13] << 8 | d[14]) * gyroScaleSI;
	return true;
}

// Equivalente ao imu->waitForData() do Flix em modo polling.
// drORT: com limite de tempo, para nunca travar o loop com os motores ligados.
bool waitForData(Vector& g, Vector& a) {
	if (!imuAddress) return false;
	const uint32_t start = micros();
	while (!readIMUData(g, a)) {
		if (micros() - start > IMU_DATA_TIMEOUT_US) {
			imuStatus = 2;
			return false;
		}
	}
	imuStatus = 0;
	return true;
}

void readIMU() {
	static float lastDataTime = NAN;
	if (!waitForData(gyro, acc)) {
		// drORT: uma falha isolada do I2C mantem a ultima leitura (ja no eixo do corpo);
		// sem IMU por mais de 0,2 s desarma.
		if (!(t - lastDataTime < 0.2f)) armed = false;
		return;
	}
	lastDataTime = t;
	calibrateGyroOnce();

	// Apply scale and bias
	acc = (acc - accBias) / accScale;
	gyro = gyro - gyroBias;

	// Rotate to body frame
	Quaternion rotation = Quaternion::fromEuler(imuRotation);
	acc = Quaternion::rotateVector(acc, rotation.inversed());
	gyro = Quaternion::rotateVector(gyro, rotation.inversed());
}

void calibrateGyroOnce() {
	static Delay landedDelay(2);
	if (!landedDelay.update(landed)) return; // calibrate only if definitely stationary

	gyroBias = gyroBiasFilter.update(gyro);
	if (!gyroBiasReady && ++gyroBiasUpdates >= 1000) gyroBiasReady = true; // 1 s de aprendizado
}

Vector averageRawAccel(int samples) {
	Vector sum, g, a;
	int count = 0;
	for (int i = 0; i < samples; i++) {
		if (!waitForData(g, a)) continue;
		sum = sum + a;
		count++;
	}
	return count ? sum / count : Vector(NAN, NAN, NAN);
}

void calibrateAccel() {
	if (armed) return; // don't calibrate in flight

	print("Calibrating accelerometer\n");
	setAccelRange(2); // the most sensitive mode

	print("1/6 Place level [8 sec]\n");
	pause(8);
	calibrateAccelOnce();
	print("2/6 Place nose up [8 sec]\n");
	pause(8);
	calibrateAccelOnce();
	print("3/6 Place nose down [8 sec]\n");
	pause(8);
	calibrateAccelOnce();
	print("4/6 Place on right side [8 sec]\n");
	pause(8);
	calibrateAccelOnce();
	print("5/6 Place on left side [8 sec]\n");
	pause(8);
	calibrateAccelOnce();
	print("6/6 Place upside down [8 sec]\n");
	pause(8);
	calibrateAccelOnce();

	printIMUCalibration();
	print("✓ Calibration done!\n");
	configureIMU();
}

void calibrateAccelOnce() {
	const int samples = 1000;
	static Vector accMax(-INFINITY, -INFINITY, -INFINITY);
	static Vector accMin(INFINITY, INFINITY, INFINITY);

	// Compute the average of the accelerometer readings
	acc = averageRawAccel(samples);

	// Update the maximum and minimum values
	if (acc.x > accMax.x) accMax.x = acc.x;
	if (acc.y > accMax.y) accMax.y = acc.y;
	if (acc.z > accMax.z) accMax.z = acc.z;
	if (acc.x < accMin.x) accMin.x = acc.x;
	if (acc.y < accMin.y) accMin.y = acc.y;
	if (acc.z < accMin.z) accMin.z = acc.z;

	// Compute scale and bias
	accScale = (accMax - accMin) / 2 / ONE_G;
	accBias = (accMax + accMin) / 2;
}

// drORT: calibracao rapida de nivel pelo PS4 (L1 + triangulo), sem cabo.
// Com o drone parado no chao plano, faz o acelerometro ler exatamente (0, 0, g).
// Corrige so o offset; a escala continua a do "ca" (ou 1, se nunca calibrada).
bool calibrateLevel() {
	if (armed) return false;
	print("Calibrating level: keep the drone still on flat ground\n");
	setAccelRange(2);
	const Vector mean = averageRawAccel(1000);
	configureIMU();
	if (!mean.valid() || abs(mean.norm() - ONE_G) > ONE_G * 0.15f) {
		print("Level calibration failed: drone moving or not level\n");
		return false;
	}
	accBias.x = mean.x;
	accBias.y = mean.y;
	accBias.z = mean.z - ONE_G * accScale.z;
	attitude = Quaternion(); // o estimador volta ao nivel e converge pelo acelerometro
	printIMUCalibration();
	print("Level calibration done\n");
	return true;
}

void printIMUCalibration() {
	print("gyro bias: %f %f %f (%s)\n", gyroBias.x, gyroBias.y, gyroBias.z, gyroBiasReady ? "ready" : "learning");
	print("accel bias: %f %f %f\n", accBias.x, accBias.y, accBias.z);
	print("accel scale: %f %f %f\n", accScale.x, accScale.y, accScale.z);
}

void printIMUInfo() {
	imuStatus ? print("status: ERROR %d\n", imuStatus) : print("status: OK\n");
	print("model: %s\n", imuModel == 3 ? "MPU-6050" : imuModel == 1 ? "MPU-6500/9250" : "None");
	print("address: 0x%02X\n", imuAddress);
	print("who am I: 0x%02X\n", imuWhoAmI);
	print("rate: %.0f\n", loopRate);
	print("i2c errors: %u\n", imuErrors);
	print("temperature: %.1f °C\n", imuTemp);
	print("gyro: %f %f %f\n", gyro.x, gyro.y, gyro.z);
	print("acc: %f %f %f\n", acc.x, acc.y, acc.z);
	Vector rawGyro, rawAcc;
	waitForData(rawGyro, rawAcc);
	print("raw gyro: %f %f %f\n", rawGyro.x, rawGyro.y, rawGyro.z);
	print("raw acc: %f %f %f\n", rawAcc.x, rawAcc.y, rawAcc.z);
}
