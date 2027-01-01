import http.server, json, math, time, sys
HTML = open(sys.argv[1], 'rb').read()
t0 = time.time()
csv = ["t_s,roll,pitch,yaw,roll_alvo,pitch_alvo,vel_roll,vel_pitch,vel_yaw,vel_roll_alvo,vel_pitch_alvo,vel_yaw_alvo,torque_roll,torque_pitch,torque_yaw,Q2_tras_esq,Q1_tras_dir,Q4_frente_dir,Q3_frente_esq,acelerador,stick_roll,stick_pitch,stick_yaw,armado,modo"]
for i in range(600):
    t = i / 100; thr = min(0.55, t * 0.3)
    roll = 6 * (1 - math.exp(-t)) + math.sin(t * 9) * 1.5; pitch = math.sin(t * 3) * 2
    csv.append(",".join(str(round(v, 3)) for v in [t, roll, pitch, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, thr + 0.04, thr - 0.05, thr - 0.04, thr + 0.05, thr, 0, 0, 0, 1, 2]))
CSV = "\n".join(csv) + "\n"
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, body, ctype, extra=None):
        self.send_response(200); self.send_header("Content-Type", ctype)
        for k, v in (extra or {}).items(): self.send_header(k, v)
        self.end_headers(); self.wfile.write(body.encode() if isinstance(body, str) else body)
    def do_GET(self):
        t = time.time() - t0
        if self.path == "/": return self.send(HTML, "text/html")
        if self.path.startswith("/api/state"):
            return self.send(json.dumps({"t": t, "arm": 1, "mode": "STAB", "r": 8 * math.sin(t), "p": 4 * math.cos(t), "y": 12, "rt": 0, "pt": 0, "rate": [3, -2, 1], "m": [0.52, 0.41, 0.44, 0.55], "thr": 0.48, "cr": 0, "cp": 0, "cy": 0, "ct": 0.48, "ps4": 1, "bat": 200, "imu": 0, "model": "MPU-6500", "hz": 998, "gyro": 1, "land": 0, "tr": -1.5, "tp": 0.5, "yd": -1, "ab": [0.12, -0.3, 0.05], "as": [1, 1, 1], "gb": [0.8, -1.2, 0.3], "rssi": -58, "heap": 61, "log": 600, "logcap": 1000, "flight": 3, "ip": "192.168.0.50"}), "application/json")
        if self.path.startswith("/api/params"):
            return self.send(json.dumps([["CTL_RATE_R_P", 0.05, 0.05], ["CTL_RATE_R_I", 0.2, 0.2], ["CTL_RATE_R_D", 0.001, 0.001], ["CTL_TRIM_R", -1.5, 0], ["CTL_YAW_DIR", -1, -1], ["MOT_PWM_FREQ", 78000, 78000]]), "application/json")
        if self.path.startswith("/api/console"):
            return self.send("> lvl\nCalibrating level\nLevel calibration done\n" if "from=0" in self.path else "", "text/plain", {"X-Next": "60"})
        if self.path.startswith("/voo.csv"): return self.send(CSV, "text/csv")
        self.send_response(404); self.end_headers()
    def do_POST(self):
        self.send(b"ok", "text/plain")
http.server.ThreadingHTTPServer(("127.0.0.1", 8765), H).serve_forever()
