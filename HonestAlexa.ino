#include <WiFiNINA.h>
#include <WiFiUdp.h>
#include <I2S.h>

const char* WIFI_SSID = "ENTER_YOUR_WIFI_NAME_HERE";
const char* WIFI_PASS = "ENTER_YOU_WIFI_PASS_HERE";
IPAddress serverIP(ENTER_YOUR_IP_HERE);
const int AUDIO_PORT  = 5002;
const int SENSOR_PORT = 5004;
#define LDR_PIN A1
const unsigned long SENSOR_INTERVAL = 1000;   // ms between light readings

WiFiUDP udp;
int16_t buf[512];
int n = 0;
unsigned long lastSensor = 0;
unsigned long lastAudio = 0;

void startI2S() {
  I2S.setBufferSize(4096);
  if (!I2S.begin(I2S_PHILIPS_MODE, 16000, 32)) {
    Serial.println("I2S failed");
    while (1);
  }
  lastAudio = millis();
}

void sendSensors() {
  String body = "{\"light\":" + String(1023 - analogRead(LDR_PIN)) + "}";
  udp.beginPacket(serverIP, SENSOR_PORT);
  udp.print(body);
  udp.endPacket();
  Serial.println(body);
}

void setup() {
  Serial.begin(115200);
  while (WiFi.begin(WIFI_SSID, WIFI_PASS) != WL_CONNECTED) delay(2000);
  udp.begin(5003);
  startI2S();
  Serial.println("Ready");
}

void loop() {
  int s = I2S.read();
  if (s) {
    lastAudio = millis();
    int32_t v = s >> 14;
    if (v > 32767) v = 32767;
    if (v < -32768) v = -32768;
    buf[n++] = (int16_t)v;

    if (n == 512) {
      udp.beginPacket(serverIP, AUDIO_PORT);
      udp.write((uint8_t*)buf, sizeof(buf));
      udp.endPacket();
      n = 0;
    }
  }

  if (millis() - lastAudio > 2000) {
    Serial.println("I2S stalled, restarting");
    I2S.end();
    n = 0;
    startI2S();
  }

  if (millis() - lastSensor >= SENSOR_INTERVAL) {
    sendSensors();
    lastSensor = millis();
  }
}