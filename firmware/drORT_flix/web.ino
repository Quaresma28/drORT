// drORT: painel web do drORT-Flix.
// Roda numa tarefa propria no nucleo 0 (junto com o Wi-Fi e o Bluetooth), com
// prioridade baixa. O voo continua sozinho no nucleo 1. O painel nao mexe direto
// no controle: ele manda comandos do console do Flix (os mesmos do Monitor Serial),
// que o loop executa entre um ciclo e outro. So o botao DESARMAR age na hora.
//
// Rede: a do WifiConfig.h (casa ou sitio, escolha no topo do drORT_flix.ino).
// Sem WifiConfig.h, ou se a rede nao conectar em 15 s, o drone cria a propria
// rede "drORT-Flix" (senha drort1234) e o painel fica em http://192.168.4.1
// Na sua rede: http://drort.local (ou o IP que aparece no roteador).

#include <WiFi.h>
#include <WebServer.h>
#include <ESPmDNS.h>
#include "pagina.h"

#if __has_include("WifiConfig.h") && (defined(casa) || defined(sitio))
#include "WifiConfig.h"
#define DRORT_HAS_WIFI_CONFIG 1
#endif

int webEnabled = 1;
const char *WEB_AP_SSID = "drORT-Flix";
const char *WEB_AP_PASSWORD = "drort1234";
const int WEB_COMMAND_LENGTH = 96;
const int WEB_CONSOLE_SIZE = 4096;

WebServer *webServer = nullptr;
QueueHandle_t webCommands = nullptr;
SemaphoreHandle_t webConsoleMutex = nullptr;
char webConsole[WEB_CONSOLE_SIZE];
uint32_t webConsoleTotal = 0; // bytes escritos desde o boot
char webAddress[40] = "";
volatile bool webStationMode = false;

extern float t, loopRate, controlTime, thrustTarget;
extern float controlRoll, controlPitch, controlYaw, controlThrottle;
extern Vector rates, ratesTarget, gyroBias, accBias, accScale;
extern Quaternion attitude, attitudeTarget;
extern bool landed, gyroBiasReady;
extern int imuStatus, imuModel, mode;
extern ControllerPtr gamepad;
extern FlightSample *blackbox;
extern int blackboxCapacity;
extern volatile int blackboxCount;
extern volatile uint32_t blackboxFlight;

void setupWeb() {
	if (!webEnabled) return;
	webCommands = xQueueCreate(4, WEB_COMMAND_LENGTH);
	webConsoleMutex = xSemaphoreCreateMutex();
	if (!webCommands || !webConsoleMutex) return;
	xTaskCreatePinnedToCore(webTask, "drort-web", 6144, nullptr, 1, nullptr, 0);
}

// Chamado pelo print() do console: guarda a saida para o painel
void webConsoleAppend(const char *text) {
	if (!webConsoleMutex || xSemaphoreTake(webConsoleMutex, 0) != pdTRUE) return;
	for (const char *c = text; *c; c++) {
		webConsole[webConsoleTotal % WEB_CONSOLE_SIZE] = *c;
		webConsoleTotal++;
	}
	xSemaphoreGive(webConsoleMutex);
}

bool webCommandAllowedInFlight(const char *command) {
	const char *allowed[] = {"p ", "st", "imu", "rc", "mot", "time", "sys", "help", "disarm", "wifi"};
	for (const char *prefix : allowed) {
		if (strncmp(command, prefix, strlen(prefix)) == 0) return true;
	}
	return strcmp(command, "p") == 0;
}

// Chamado no loop principal: executa um comando do painel por vez
void loopWeb() {
	if (!webCommands) return;
	char command[WEB_COMMAND_LENGTH];
	if (xQueueReceive(webCommands, command, 0) != pdTRUE) return;
	if (armed && !webCommandAllowedInFlight(command)) {
		print("> %s\nBloqueado com o drone armado. Desarme primeiro.\n", command);
		return;
	}
	doCommand(String(command), true);
}

void printWebInfo() {
	if (!webEnabled) {
		print("Web panel disabled (p WEB_ENABLE 1, then reboot)\n");
		return;
	}
	print("Mode: %s\n", webStationMode ? "home network" : "own network drORT-Flix (password drort1234)");
	print("Panel: http://%s  or  http://drort.local\n", webAddress);
	if (webStationMode) print("RSSI: %d dBm\n", WiFi.RSSI());
}

void webTask(void *) {
	WiFi.persistent(false);
	bool station = false;
#ifdef DRORT_HAS_WIFI_CONFIG
	if (DRORT_WIFI_SSID[0] != '\0') {
		WiFi.mode(WIFI_STA);
		WiFi.setAutoReconnect(true);
		WiFi.begin(DRORT_WIFI_SSID, DRORT_WIFI_PASSWORD);
		const uint32_t start = millis();
		while (WiFi.status() != WL_CONNECTED && millis() - start < 15000) vTaskDelay(pdMS_TO_TICKS(100));
		station = WiFi.status() == WL_CONNECTED;
		if (!station) WiFi.disconnect(true);
	}
#endif
	if (!station) {
		WiFi.mode(WIFI_AP);
		WiFi.softAP(WEB_AP_SSID, WEB_AP_PASSWORD);
	}
	webStationMode = station;
	snprintf(webAddress, sizeof(webAddress), "%s", (station ? WiFi.localIP() : WiFi.softAPIP()).toString().c_str());
	MDNS.begin("drort");
	MDNS.addService("http", "tcp", 80);

	static WebServer server(80);
	webServer = &server;
	server.on("/", HTTP_GET, webHandlePage);
	server.on("/api/state", HTTP_GET, webHandleState);
	server.on("/api/params", HTTP_GET, webHandleParams);
	server.on("/api/cmd", HTTP_POST, webHandleCommand);
	server.on("/api/disarm", HTTP_POST, webHandleDisarm);
	server.on("/api/console", HTTP_GET, webHandleConsole);
	server.on("/voo.csv", HTTP_GET, webHandleFlight);
	server.onNotFound(webHandleNotFound);
	server.begin();

	for (;;) {
		server.handleClient();
		vTaskDelay(pdMS_TO_TICKS(2));
	}
}

void webHandlePage() {
	webServer->sendHeader("Content-Encoding", "gzip");
	webServer->sendHeader("Cache-Control", "no-store");
	webServer->send_P(200, "text/html", (const char *)PAGINA_GZ, PAGINA_GZ_LEN);
}

void webHandleNotFound() {
	webServer->send(404, "text/plain", "Pagina nao encontrada");
}

// Numero para JSON: NaN e infinito viram null
void jsonNumber(String &out, float value, int decimals) {
	if (!isfinite(value)) {
		out += "null";
		return;
	}
	char buf[24];
	snprintf(buf, sizeof(buf), "%.*f", decimals, value);
	out += buf;
}

void jsonVector(String &out, const Vector &v, float scale, int decimals) {
	out += '[';
	jsonNumber(out, v.x * scale, decimals);
	out += ',';
	jsonNumber(out, v.y * scale, decimals);
	out += ',';
	jsonNumber(out, v.z * scale, decimals);
	out += ']';
}

void jsonField(String &out, const char *name, float value, int decimals) {
	out += '"';
	out += name;
	out += "\":";
	jsonNumber(out, value, decimals);
	out += ',';
}

void webHandleState() {
	String out;
	out.reserve(900);
	out += '{';
	jsonField(out, "t", t, 2);
	jsonField(out, "arm", armed, 0);
	out += "\"mode\":\"";
	out += getModeName();
	out += "\",";
	jsonField(out, "r", degrees(attitude.getRoll()), 2);
	jsonField(out, "p", degrees(attitude.getPitch()), 2);
	jsonField(out, "y", degrees(attitude.getYaw()), 1);
	jsonField(out, "rt", attitudeTarget.valid() ? degrees(attitudeTarget.getRoll()) : NAN, 2);
	jsonField(out, "pt", attitudeTarget.valid() ? degrees(attitudeTarget.getPitch()) : NAN, 2);
	out += "\"rate\":";
	jsonVector(out, rates, RAD_TO_DEG, 1);
	out += ",\"m\":[";
	for (int i = 0; i < 4; i++) {
		if (i) out += ',';
		jsonNumber(out, motors[i], 3);
	}
	out += "],";
	jsonField(out, "thr", thrustTarget, 3);
	jsonField(out, "cr", controlRoll, 2);
	jsonField(out, "cp", controlPitch, 2);
	jsonField(out, "cy", controlYaw, 2);
	jsonField(out, "ct", controlThrottle, 3);
	const bool padConnected = gamepad != nullptr && gamepad->isConnected();
	jsonField(out, "ps4", padConnected, 0);
	jsonField(out, "bat", padConnected ? gamepad->battery() : 0, 0);
	jsonField(out, "imu", imuStatus, 0);
	out += "\"model\":\"";
	out += imuModel == 3 ? "MPU-6050" : imuModel == 1 ? "MPU-6500" : "nenhum";
	out += "\",";
	jsonField(out, "hz", loopRate, 0);
	jsonField(out, "gyro", gyroBiasReady, 0);
	jsonField(out, "land", landed, 0);
	jsonField(out, "tr", trimRoll, 1);
	jsonField(out, "tp", trimPitch, 1);
	jsonField(out, "yd", yawDirection, 0);
	out += "\"ab\":";
	jsonVector(out, accBias, 1, 3);
	out += ",\"as\":";
	jsonVector(out, accScale, 1, 4);
	out += ",\"gb\":";
	jsonVector(out, gyroBias, RAD_TO_DEG, 2);
	out += ',';
	jsonField(out, "rssi", webStationMode ? WiFi.RSSI() : 0, 0);
	jsonField(out, "heap", ESP.getFreeHeap() / 1024, 0);
	jsonField(out, "log", blackboxCount, 0);
	jsonField(out, "logcap", blackboxCapacity, 0);
	jsonField(out, "flight", blackboxFlight, 0);
	out += "\"ip\":\"";
	out += webAddress;
	out += "\"}";
	webServer->sendHeader("Cache-Control", "no-store");
	webServer->send(200, "application/json", out);
}

void webHandleParams() {
	String out;
	out.reserve(2800);
	out += '[';
	for (int i = 0; i < parametersCount(); i++) {
		if (i) out += ',';
		out += "[\"";
		out += getParameterName(i);
		out += "\",";
		jsonNumber(out, getParameter(i), 6);
		out += ',';
		jsonNumber(out, getParameterDefault(i), 6);
		out += ']';
	}
	out += ']';
	webServer->sendHeader("Cache-Control", "no-store");
	webServer->send(200, "application/json", out);
}

void webHandleCommand() {
	String command = webServer->arg("c");
	command.trim();
	if (command.isEmpty() || command.length() >= WEB_COMMAND_LENGTH) {
		webServer->send(400, "text/plain", "Comando invalido");
		return;
	}
	if (armed && !webCommandAllowedInFlight(command.c_str())) {
		webServer->send(409, "text/plain", "Desarme o drone primeiro");
		return;
	}
	char buf[WEB_COMMAND_LENGTH];
	snprintf(buf, sizeof(buf), "%s", command.c_str());
	if (xQueueSend(webCommands, buf, 0) != pdTRUE) {
		webServer->send(503, "text/plain", "Aguarde o comando anterior terminar");
		return;
	}
	webServer->send(200, "text/plain", "ok");
}

void webHandleDisarm() {
	armed = false; // age na hora, sem esperar a fila
	webServer->send(200, "text/plain", "ok");
}

void webHandleConsole() {
	uint32_t from = strtoul(webServer->arg("from").c_str(), nullptr, 10);
	String text;
	uint32_t total = 0;
	if (xSemaphoreTake(webConsoleMutex, pdMS_TO_TICKS(20)) == pdTRUE) {
		total = webConsoleTotal;
		if (from > total) from = 0; // o drone reiniciou
		if (total - from > WEB_CONSOLE_SIZE - 1) from = total - (WEB_CONSOLE_SIZE - 1);
		text.reserve(total - from);
		for (uint32_t i = from; i < total; i++) text += webConsole[i % WEB_CONSOLE_SIZE];
		xSemaphoreGive(webConsoleMutex);
	} else {
		total = from;
	}
	webServer->sendHeader("X-Next", String(total));
	webServer->sendHeader("Cache-Control", "no-store");
	webServer->send(200, "text/plain; charset=utf-8", text);
}

void webHandleFlight() {
	webServer->sendHeader("Content-Disposition", "attachment; filename=\"drort_voo.csv\"");
	webServer->setContentLength(CONTENT_LENGTH_UNKNOWN);
	webServer->send(200, "text/csv", "");
	webServer->sendContent("t_s,roll,pitch,yaw,roll_alvo,pitch_alvo,vel_roll,vel_pitch,vel_yaw,"
		"vel_roll_alvo,vel_pitch_alvo,vel_yaw_alvo,torque_roll,torque_pitch,torque_yaw,"
		"Q2_tras_esq,Q1_tras_dir,Q4_frente_dir,Q3_frente_esq,acelerador,stick_roll,stick_pitch,stick_yaw,armado,modo\n");
	const int count = blackboxCount;
	String chunk;
	chunk.reserve(2200);
	for (int i = 0; i < count; i++) {
		const FlightSample &s = blackbox[blackboxIndex(i)];
		char line[220];
		snprintf(line, sizeof(line),
			"%.2f,%.2f,%.2f,%.2f,%.2f,%.2f,%.1f,%.1f,%.1f,%.1f,%.1f,%.1f,%.3f,%.3f,%.3f,%.3f,%.3f,%.3f,%.3f,%.3f,%.3f,%.3f,%.3f,%d,%d\n",
			s.timeMs / 1000.0f, s.roll / 100.0f, s.pitch / 100.0f, s.yaw / 100.0f, s.rollTarget / 100.0f, s.pitchTarget / 100.0f,
			s.rateX / 10.0f, s.rateY / 10.0f, s.rateZ / 10.0f, s.rateTargetX / 10.0f, s.rateTargetY / 10.0f, s.rateTargetZ / 10.0f,
			s.torqueX / 1000.0f, s.torqueY / 1000.0f, s.torqueZ / 1000.0f,
			s.motor[0] / 1000.0f, s.motor[1] / 1000.0f, s.motor[2] / 1000.0f, s.motor[3] / 1000.0f,
			s.thrust / 1000.0f, s.stickRoll / 1000.0f, s.stickPitch / 1000.0f, s.stickYaw / 1000.0f, s.armed, s.mode);
		chunk += line;
		if (chunk.length() > 2000) {
			webServer->sendContent(chunk);
			chunk = "";
		}
	}
	if (chunk.length()) webServer->sendContent(chunk);
	webServer->sendContent("");
}
