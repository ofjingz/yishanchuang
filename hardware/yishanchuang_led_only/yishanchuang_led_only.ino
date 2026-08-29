#include <Adafruit_NeoPixel.h>

// 一扇窗 · 现场稳定版
// 只保留 BOOT 按钮和 8 颗 WS2812B，不启动 Wi-Fi / 蓝牙。

#define LED_PIN 3
#define LED_COUNT 8
#define BUTTON_PIN 0

Adafruit_NeoPixel strip(LED_COUNT, LED_PIN, NEO_GRB + NEO_KHZ800);

bool isDay = true;
bool lastRawButtonState = HIGH;
bool stableButtonState = HIGH;
unsigned long lastButtonChangeMs = 0;
unsigned long lastLedFrameMs = 0;

const unsigned long BUTTON_DEBOUNCE_MS = 45;
const unsigned long LED_FRAME_MS = 30;

float currentR = 15;
float currentG = 60;
float currentB = 20;
float targetR = 15;
float targetG = 60;
float targetB = 20;

void updateButton() {
  bool raw = digitalRead(BUTTON_PIN);

  if (raw != lastRawButtonState) {
    lastRawButtonState = raw;
    lastButtonChangeMs = millis();
  }

  if (millis() - lastButtonChangeMs >= BUTTON_DEBOUNCE_MS && raw != stableButtonState) {
    stableButtonState = raw;
    if (stableButtonState == LOW) {
      isDay = !isDay;
      Serial.printf("World -> %s\n", isDay ? "DAY" : "NIGHT");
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

void setup() {
  Serial.begin(115200);
  pinMode(BUTTON_PIN, INPUT_PULLUP);

  strip.begin();
  strip.setBrightness(25);
  strip.clear();
  strip.show();

  Serial.println("一扇窗 · LED-only mode");
  Serial.println("Initial world: DAY");
  Serial.println("Press BOOT to toggle DAY / NIGHT");
}

void loop() {
  updateButton();
  updateLedStrip();
  delay(1);
}
