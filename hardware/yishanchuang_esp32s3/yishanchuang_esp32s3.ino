#include <Adafruit_NeoPixel.h>
#include <DNSServer.h>
#include <LittleFS.h>
#include <WebServer.h>
#include <WiFi.h>
#include <esp_wifi.h>
#include <esp_private/brownout.h>

// ============================================================
// 一扇窗 · ESP32-S3 离线版
// 硬件：8 颗 WS2812B（GPIO3）+ BOOT 按钮（GPIO0）
// 功能：开发板自建 Wi-Fi，离线托管网页与声音。
// ============================================================

#define LED_PIN 3
#define LED_COUNT 8
#define BUTTON_PIN 0

// 现场手机连接这个 Wi-Fi。不设密码，减少观众操作步骤。
const char *AP_SSID = "YiShanChuang";
const char *AP_PASSWORD = "window888";
const IPAddress AP_IP(192, 168, 4, 1);
const IPAddress AP_MASK(255, 255, 255, 0);
// 兼顾现场可见距离与供电压力，低于芯片默认最大发射功率。
const wifi_power_t AP_TX_POWER = WIFI_POWER_13dBm;

Adafruit_NeoPixel strip(LED_COUNT, LED_PIN, NEO_GRB + NEO_KHZ800);
DNSServer dnsServer;
WebServer server(80);

bool isDay = true;
bool accessPointReady = false;
unsigned long lastWifiReportMs = 0;

// 按钮防抖
bool lastRawButtonState = HIGH;
bool stableButtonState = HIGH;
unsigned long lastButtonChangeMs = 0;
const unsigned long BUTTON_DEBOUNCE_MS = 45;

// 灯带平滑渐变
float currentR = 15;
float currentG = 60;
float currentB = 20;
float targetR = 15;
float targetG = 60;
float targetB = 20;
unsigned long lastLedFrameMs = 0;
const unsigned long LED_FRAME_MS = 30;

void setWorld(bool day) {
  if (isDay == day) return;
  isDay = day;
  Serial.printf("World -> %s\n", isDay ? "DAY" : "NIGHT");
}

void toggleWorld() {
  setWorld(!isDay);
}

void updateButton() {
  bool raw = digitalRead(BUTTON_PIN);

  if (raw != lastRawButtonState) {
    lastRawButtonState = raw;
    lastButtonChangeMs = millis();
  }

  if (millis() - lastButtonChangeMs >= BUTTON_DEBOUNCE_MS && raw != stableButtonState) {
    stableButtonState = raw;
    if (stableButtonState == LOW) {
      toggleWorld();
    }
  }
}

void updateLedStrip() {
  if (millis() - lastLedFrameMs < LED_FRAME_MS) return;
  lastLedFrameMs = millis();

  if (isDay) {
    targetR = 15;
    targetG = 60;
    targetB = 20;
  } else {
    targetR = 0;
    targetG = 0;
    targetB = 50;
  }

  currentR += (targetR - currentR) * 0.03f;
  currentG += (targetG - currentG) * 0.03f;
  currentB += (targetB - currentB) * 0.03f;

  for (int i = 0; i < LED_COUNT; i++) {
    strip.setPixelColor(i, strip.Color(
      (uint8_t)currentR,
      (uint8_t)currentG,
      (uint8_t)currentB
    ));
  }
  strip.show();
}

String contentTypeFor(const String &path) {
  if (path.endsWith(".html")) return "text/html; charset=utf-8";
  if (path.endsWith(".css")) return "text/css; charset=utf-8";
  if (path.endsWith(".js")) return "application/javascript; charset=utf-8";
  if (path.endsWith(".m4a")) return "audio/mp4";
  if (path.endsWith(".json")) return "application/json; charset=utf-8";
  return "application/octet-stream";
}

void sendMissingFile(const char *path) {
  String message = "LittleFS file missing: ";
  message += path;
  message += "\nPlease upload the sketch data folder.";
  server.send(500, "text/plain; charset=utf-8", message);
}

void serveRegularFile(const char *path, const char *cacheControl = "no-cache") {
  File file = LittleFS.open(path, "r");
  if (!file || file.isDirectory()) {
    sendMissingFile(path);
    return;
  }

  server.sendHeader("Cache-Control", cacheControl);
  server.sendHeader("X-Content-Type-Options", "nosniff");
  server.streamFile(file, contentTypeFor(path));
  file.close();
}

// Safari/iPhone 在播放 m4a 时通常会发送 Range 请求。
// 这里支持分段传输，避免“网页打开了但声音不播”。
void serveAudioFile(const char *path) {
  File file = LittleFS.open(path, "r");
  if (!file || file.isDirectory()) {
    sendMissingFile(path);
    return;
  }

  const size_t fileSize = file.size();
  String range = server.header("Range");

  if (!range.startsWith("bytes=")) {
    server.sendHeader("Accept-Ranges", "bytes");
    server.sendHeader("Cache-Control", "public, max-age=86400");
    server.streamFile(file, "audio/mp4");
    file.close();
    return;
  }

  range.remove(0, 6);
  int dash = range.indexOf('-');
  size_t start = 0;
  size_t end = fileSize - 1;

  if (dash >= 0) {
    String startText = range.substring(0, dash);
    String endText = range.substring(dash + 1);
    if (startText.length()) start = (size_t)strtoull(startText.c_str(), nullptr, 10);
    if (endText.length()) end = (size_t)strtoull(endText.c_str(), nullptr, 10);
  }

  if (start >= fileSize) {
    file.close();
    server.sendHeader("Content-Range", "bytes */" + String(fileSize));
    server.send(416, "text/plain", "Range Not Satisfiable");
    return;
  }

  if (end >= fileSize || end < start) end = fileSize - 1;
  size_t remaining = end - start + 1;
  file.seek(start);

  WiFiClient client = server.client();
  client.print("HTTP/1.1 206 Partial Content\r\n");
  client.print("Content-Type: audio/mp4\r\n");
  client.print("Accept-Ranges: bytes\r\n");
  client.printf("Content-Range: bytes %u-%u/%u\r\n",
                (unsigned int)start, (unsigned int)end, (unsigned int)fileSize);
  client.printf("Content-Length: %u\r\n", (unsigned int)remaining);
  client.print("Cache-Control: public, max-age=86400\r\n");
  client.print("Connection: close\r\n\r\n");

  uint8_t buffer[1460];
  while (remaining > 0 && client.connected()) {
    size_t chunk = remaining > sizeof(buffer) ? sizeof(buffer) : remaining;
    size_t bytesRead = file.read(buffer, chunk);
    if (bytesRead == 0) break;
    size_t bytesWritten = client.write(buffer, bytesRead);
    if (bytesWritten == 0) break;
    remaining -= bytesWritten;
    delay(0);
  }

  file.close();
  client.flush();
}

void handleState() {
  String json = "{\"state\":\"";
  json += isDay ? "DAY" : "NIGHT";
  json += "\",\"clients\":";
  json += WiFi.softAPgetStationNum();
  json += "}";

  server.sendHeader("Cache-Control", "no-store");
  server.send(200, "application/json; charset=utf-8", json);
}

void handleSetWorld() {
  if (!server.hasArg("mode")) {
    server.send(400, "application/json", "{\"error\":\"missing mode\"}");
    return;
  }

  String mode = server.arg("mode");
  mode.toUpperCase();
  if (mode == "DAY") {
    setWorld(true);
  } else if (mode == "NIGHT") {
    setWorld(false);
  } else {
    server.send(400, "application/json", "{\"error\":\"mode must be DAY or NIGHT\"}");
    return;
  }

  handleState();
}

void redirectToHome() {
  server.sendHeader("Location", "http://192.168.4.1/", true);
  server.send(302, "text/plain", "");
}

void setupWebServer() {
  const char *headerKeys[] = {"Range"};
  server.collectHeaders(headerKeys, 1);

  server.on("/", HTTP_GET, []() { serveRegularFile("/index.html"); });
  server.on("/index.html", HTTP_GET, []() { serveRegularFile("/index.html"); });
  server.on("/style.css", HTTP_GET, []() { serveRegularFile("/style.css", "public, max-age=3600"); });
  server.on("/script.js", HTTP_GET, []() { serveRegularFile("/script.js", "public, max-age=3600"); });
  server.on("/assets/audio/day.m4a", HTTP_GET, []() { serveAudioFile("/assets/audio/day.m4a"); });
  server.on("/assets/audio/night.m4a", HTTP_GET, []() { serveAudioFile("/assets/audio/night.m4a"); });
  server.on("/state", HTTP_GET, handleState);
  server.on("/set", HTTP_ANY, handleSetWorld);

  // 常见系统的联网检测路径：让手机更容易弹出离线网页。
  server.on("/generate_204", HTTP_ANY, redirectToHome);
  server.on("/gen_204", HTTP_ANY, redirectToHome);
  server.on("/hotspot-detect.html", HTTP_ANY, redirectToHome);
  server.on("/library/test/success.html", HTTP_ANY, redirectToHome);
  server.on("/connecttest.txt", HTTP_ANY, redirectToHome);
  server.on("/ncsi.txt", HTTP_ANY, redirectToHome);
  server.onNotFound(redirectToHome);

  server.begin();
}

void printFilesystemReport() {
  Serial.printf("LittleFS total: %u bytes\n", (unsigned int)LittleFS.totalBytes());
  Serial.printf("LittleFS used : %u bytes\n", (unsigned int)LittleFS.usedBytes());

  const char *requiredFiles[] = {
    "/index.html",
    "/style.css",
    "/script.js",
    "/assets/audio/day.m4a",
    "/assets/audio/night.m4a"
  };

  for (const char *path : requiredFiles) {
    Serial.printf("%-30s %s\n", path, LittleFS.exists(path) ? "OK" : "MISSING");
  }
}

void printWifiReport() {
  wifi_mode_t rawMode = WIFI_MODE_NULL;
  esp_err_t modeResult = esp_wifi_get_mode(&rawMode);
  Serial.printf(
    "Wi-Fi report: ready=%s mode=%d modeErr=%s ssid='%s' ip=%s clients=%u\n",
    accessPointReady ? "YES" : "NO",
    (int)rawMode,
    esp_err_to_name(modeResult),
    WiFi.softAPSSID().c_str(),
    WiFi.softAPIP().toString().c_str(),
    WiFi.softAPgetStationNum()
  );
}

void setup() {
  Serial.begin(115200);
  delay(500);

  strip.begin();
  strip.setBrightness(25);
  strip.clear();
  strip.show();
  pinMode(BUTTON_PIN, INPUT_PULLUP);

  if (!LittleFS.begin(false)) {
    Serial.println("LittleFS mount failed. Upload the data folder, then restart.");
  } else {
    printFilesystemReport();
  }

  // 现场这块板的 3.3V 电源在无线工作时低于 BOD 阈值，会持续复位。
  // 演示固件保持 BOD 关闭；正式硬件应修复供电后移除此绕过。
  esp_brownout_disable();
  WiFi.mode(WIFI_AP);
  delay(250);
  WiFi.setTxPower(AP_TX_POWER);
  accessPointReady = WiFi.softAP(AP_SSID, AP_PASSWORD, 6, 0, 4);
  bool ipConfigured = WiFi.softAPConfig(AP_IP, AP_IP, AP_MASK);
  bool txPowerConfigured = WiFi.setTxPower(AP_TX_POWER);
  delay(1500);

  Serial.printf("softAP result      : %s\n", accessPointReady ? "OK" : "FAILED");
  Serial.printf("IP config result  : %s\n", ipConfigured ? "OK" : "FAILED");
  Serial.printf("TX power result   : %s\n", txPowerConfigured ? "OK" : "FAILED");
  printWifiReport();

  if (!accessPointReady) {
    Serial.println("Failed to start Wi-Fi AP.");
  }

  dnsServer.start(53, "*", AP_IP);
  setupWebServer();

  Serial.println();
  Serial.println("========================================");
  Serial.println("一扇窗 · 离线网页已启动");
  Serial.printf("Wi-Fi : %s\n", AP_SSID);
  Serial.printf("密码   : %s\n", AP_PASSWORD);
  Serial.printf("URL   : http://%s/\n", AP_IP.toString().c_str());
  Serial.println("按 BOOT 切换 DAY / NIGHT");
  Serial.println("========================================");
}

void loop() {
  dnsServer.processNextRequest();
  server.handleClient();
  updateButton();
  updateLedStrip();

  if (millis() - lastWifiReportMs >= 3000) {
    lastWifiReportMs = millis();
    printWifiReport();
  }
  delay(1);
}
