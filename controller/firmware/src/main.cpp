// A controller for small hands: two sticks, three buttons, a light and a little shaking.
//
// It is a keyboard for whatever it is connected to, by Bluetooth or by cable. Phones and computers take a
// keyboard from anybody, but a game controller only from a few makers. See ../README.md for the wiring.
//
// Hold the pause button and
//   push the left stick up, right, down or left: be player 1, 2, 3 or 4
//   hold yellow as well for three seconds: leave this device and wait for another one
//   do nothing else for three seconds: go to sleep
// Green wakes it up again.
#include <Arduino.h>
#include <NimBLEDevice.h>
#include <NimBLEHIDDevice.h>
#include <Preferences.h>
#include <USB.h>
#include <USBHIDKeyboard.h>

#include "driver/rtc_io.h"
#include "keys.h"
#include "stick.h"
#include "tusb.h"

namespace {

// Pins of the Seeed XIAO ESP32S3, by the names printed on the board.
constexpr uint8_t STICK_PINS[4] = {D0, D1, D2, D3};  // left across, left along, right across, right along
constexpr uint8_t STICK_POWER = D4;                  // the sticks use nothing while the controller sleeps
constexpr uint8_t GREEN_PIN = D5;                    // can wake the board up
constexpr uint8_t BATTERY_PIN = D8;                  // half of the voltage of the battery, from two resistors
constexpr uint8_t PAUSE_PIN = D9;
constexpr uint8_t SHAKE_PIN = D10;
constexpr uint8_t LIGHT_PIN = D6;
constexpr uint8_t YELLOW_PIN = D7;

// Turn an axis around here when a stick is soldered in the other way.
constexpr bool TURNED[4] = {false, false, false, false};

constexpr uint32_t SETTLED = 12;             // a button counts when it has been the same for so many milliseconds
constexpr uint32_t ASK = 3000;               // how long to hold something that must not happen by accident
constexpr uint32_t BORED = 10 * 60 * 1000;   // without a touch it sleeps
constexpr uint32_t LOST = 3 * 60 * 1000;     // and sooner while nobody answers
constexpr uint32_t APART = 30 * 1000;        // the device that was left may not come back at once
constexpr uint8_t GENTLE = 150;              // of 255, for a motor made for 3 volts
constexpr uint32_t WEIGH = 30 * 1000;        // how often to look at the battery
constexpr uint8_t LOW_BATTERY = 12;          // percent

const uint8_t REPORT_MAP[] = {
    0x05, 0x01, 0x09, 0x06, 0xA1, 0x01,              // a keyboard
    0x85, 0x01,                                      // report 1
    0x05, 0x07, 0x19, 0xE0, 0x29, 0xE7, 0x15, 0x00, 0x25, 0x01, 0x75, 0x01, 0x95, 0x08, 0x81, 0x02,  // modifiers
    0x75, 0x08, 0x95, 0x01, 0x81, 0x01,              // one byte nobody uses
    0x05, 0x08, 0x19, 0x01, 0x29, 0x05, 0x75, 0x01, 0x95, 0x05, 0x91, 0x02, 0x75, 0x03, 0x95, 0x01, 0x91, 0x01,  // lights
    0x05, 0x07, 0x19, 0x00, 0x2A, 0xFF, 0x00, 0x15, 0x00, 0x26, 0xFF, 0x00, 0x75, 0x08, 0x95, 0x06, 0x81, 0x00,  // six keys
    0xC0,
};

USBHIDKeyboard cable;
NimBLEServer* server = nullptr;
NimBLEHIDDevice* hid = nullptr;
NimBLECharacteristic* input = nullptr;
Preferences memory;

Axis axes[4];
bool held[CONTROL_COUNT] = {};
uint8_t player = 0;
KeyReport sent = {};
volatile bool isConnected = false;
uint16_t connection = 0;
NimBLEAddress current;
NimBLEAddress left;
uint32_t leftAt = 0;
uint32_t lastTouch = 0;
uint32_t shakeUntil = 0;
uint8_t battery = 100;

void shake(uint32_t milliseconds) {
  analogWrite(SHAKE_PIN, GENTLE);
  shakeUntil = millis() + milliseconds;
}

void light(uint8_t strength) { analogWrite(LIGHT_PIN, strength); }

/** Says with light and shaking which player this is: once for the first, four times for the fourth. */
void sayPlayer() {
  for (uint8_t i = 0; i <= player; i++) {
    light(255);
    analogWrite(SHAKE_PIN, GENTLE);
    delay(110);
    light(0);
    analogWrite(SHAKE_PIN, 0);
    delay(190);
  }
}

class Door : public NimBLEServerCallbacks {
  void onConnect(NimBLEServer* server, NimBLEConnInfo& info) override {
    connection = info.getConnHandle();
    NimBLEDevice::startSecurity(connection);
  }
  void onAuthenticationComplete(NimBLEConnInfo& info) override {
    const NimBLEAddress who = info.getIdAddress();
    const bool isLeft = leftAt != 0 && millis() - leftAt < APART && who == left;
    if (!info.isEncrypted() || isLeft) {
      server->disconnect(info.getConnHandle());
      return;
    }
    current = who;
    isConnected = true;
  }
  void onDisconnect(NimBLEServer*, NimBLEConnInfo&, int) override {
    isConnected = false;
    NimBLEDevice::startAdvertising();
  }
};

void startBluetooth() {
  NimBLEDevice::init("Cegielkowo pad");
  NimBLEDevice::setSecurityAuth(true, false, true);
  NimBLEDevice::setSecurityIOCap(BLE_HS_IO_NO_INPUT_OUTPUT);
  server = NimBLEDevice::createServer();
  server->setCallbacks(new Door());
  hid = new NimBLEHIDDevice(server);
  input = hid->getInputReport(1);
  hid->getOutputReport(1);
  hid->setManufacturer("Cegielkowo");
  hid->setPnp(0x02, 0x303A, 0x0002, 0x0100);
  hid->setHidInfo(0x00, 0x01);
  hid->setReportMap(const_cast<uint8_t*>(REPORT_MAP), sizeof(REPORT_MAP));
  hid->setBatteryLevel(battery);
  server->start();
  NimBLEAdvertising* advertising = NimBLEDevice::getAdvertising();
  advertising->setAppearance(HID_KEYBOARD);
  advertising->addServiceUUID(hid->getHidService()->getUUID());
  advertising->setName("Cegielkowo pad");
  advertising->enableScanResponse(true);
  advertising->start();
}

/** What is left in the battery. Without the two resistors there is nothing to measure, and it says it is full. */
void weighBattery() {
  const uint32_t volts = analogReadMilliVolts(BATTERY_PIN) * 2;
  if (volts < 2500) return;
  battery = batteryShare(volts);
  hid->setBatteryLevel(battery, isConnected);
}

void sleepNow() {
  light(0);
  analogWrite(SHAKE_PIN, 0);
  digitalWrite(STICK_POWER, LOW);
  // Green must be let go first, or it would wake the controller up at once.
  while (digitalRead(GREEN_PIN) == LOW) delay(10);
  const gpio_num_t green = static_cast<gpio_num_t>(digitalPinToGPIONumber(GREEN_PIN));
  rtc_gpio_pullup_en(green);
  rtc_gpio_pulldown_dis(green);
  esp_sleep_enable_ext0_wakeup(green, 0);
  esp_deep_sleep_start();
}

/** Lets go of this phone or computer, so that another one can have the controller. */
void leaveDevice() {
  left = current;
  leftAt = millis();
  if (isConnected) server->disconnect(connection);
  light(255);
  shake(400);
}

bool button(uint8_t pin, bool was) {
  static uint32_t changed[49] = {};
  const uint8_t place = digitalPinToGPIONumber(pin);
  const bool now = digitalRead(pin) == LOW;
  if (now == was) {
    changed[place] = 0;
    return was;
  }
  if (changed[place] == 0) changed[place] = millis() | 1;
  return millis() - changed[place] >= SETTLED ? now : was;
}

/** Four readings in a row, because one alone trembles. */
float readRaw(uint8_t axis) {
  uint32_t sum = 0;
  for (uint8_t i = 0; i < 4; i++) sum += analogRead(STICK_PINS[axis]);
  return sum / 4.0f;
}

void readControls() {
  float push[4];
  for (uint8_t i = 0; i < 4; i++) {
    push[i] = axes[i].read(readRaw(i));
    if (TURNED[i]) push[i] = -push[i];
  }
  const struct { Control less, more; } WAYS[4] = {{LEFT, RIGHT}, {UP, DOWN}, {HAND_LEFT, HAND_RIGHT}, {HAND_UP, HAND_DOWN}};
  for (uint8_t i = 0; i < 4; i++) {
    held[WAYS[i].less] = isPushed(held[WAYS[i].less], -push[i]);
    held[WAYS[i].more] = isPushed(held[WAYS[i].more], push[i]);
  }
  held[GREEN] = button(GREEN_PIN, held[GREEN]);
  held[YELLOW] = button(YELLOW_PIN, held[YELLOW]);
  held[PAUSE] = button(PAUSE_PIN, held[PAUSE]);
}

/** Settings are made while pause is held. True while the keys must stay quiet. */
bool change() {
  static uint32_t since = 0;
  static bool isUsed = false;
  if (!held[PAUSE]) {
    // A short press is the button itself; it goes out now that it is clear nothing else was meant.
    const bool isShort = since != 0 && !isUsed;
    since = 0;
    isUsed = false;
    if (!isShort) return false;
    held[PAUSE] = true;
    return false;
  }
  if (since == 0) since = millis() | 1;
  const Control WAYS[PLAYER_COUNT] = {UP, RIGHT, DOWN, LEFT};
  for (uint8_t i = 0; i < PLAYER_COUNT && !isUsed; i++) {
    if (!held[WAYS[i]]) continue;
    isUsed = true;
    player = i;
    memory.putUChar("player", player);
    sayPlayer();
  }
  if (!isUsed && millis() - since > ASK) {
    isUsed = true;
    if (held[YELLOW]) leaveDevice();
    else sleepNow();
  }
  return true;
}

void sendKeys(bool isQuiet) {
  KeyReport report = {};
  uint8_t count = 0;
  for (uint8_t i = 0; i < CONTROL_COUNT && !isQuiet; i++) {
    if (held[i] && count < 6) report.keys[count++] = PLAYER_KEYS[player][i];
  }
  if (memcmp(&report, &sent, sizeof(report)) == 0) return;
  // The cable wins: whoever plugs it in wants to play there.
  if (tud_mounted()) {
    cable.sendReport(&report);
  } else if (isConnected) {
    input->setValue(reinterpret_cast<uint8_t*>(&report), sizeof(report));
    input->notify();
  } else {
    return;
  }
  if (report.keys[0] != 0 && held[GREEN]) shake(35);
  sent = report;
}

/** Breathes while it looks for a device, and then glows a little. */
void glow() {
  static uint32_t last = 0;
  const uint32_t now = millis();
  if (now - last < 20) return;
  last = now;
  // Two short blinks every four seconds ask for the charger.
  const uint32_t beat = now % 4000;
  if (battery < LOW_BATTERY && !tud_mounted()) light(beat < 90 || (beat > 220 && beat < 310) ? 255 : 0);
  else if (isConnected || tud_mounted()) light(held[GREEN] || held[YELLOW] ? 200 : 25);
  else light(static_cast<uint8_t>(60 + 55 * sinf(now / 350.0f)));
}

}  // namespace

void setup() {
  pinMode(STICK_POWER, OUTPUT);
  digitalWrite(STICK_POWER, HIGH);
  rtc_gpio_deinit(static_cast<gpio_num_t>(digitalPinToGPIONumber(GREEN_PIN)));
  for (uint8_t pin : {GREEN_PIN, YELLOW_PIN, PAUSE_PIN}) pinMode(pin, INPUT_PULLUP);
  pinMode(LIGHT_PIN, OUTPUT);
  pinMode(SHAKE_PIN, OUTPUT);
  analogReadResolution(12);
  memory.begin("pad");
  player = memory.getUChar("player", 0) % PLAYER_COUNT;
  delay(60);
  for (uint8_t i = 0; i < 4; i++) axes[i].rest(readRaw(i));
  cable.begin();
  USB.productName("Cegielkowo pad");
  USB.begin();
  startBluetooth();
  weighBattery();
  sayPlayer();
  lastTouch = millis();
}

void loop() {
  readControls();
  for (bool isHeld : held) {
    if (isHeld) lastTouch = millis();
  }
  const bool isQuiet = change();
  sendKeys(isQuiet);
  // A short press of pause has just been sent; it must be seen before it is taken back.
  if (held[PAUSE] && !isQuiet) {
    delay(40);
    held[PAUSE] = false;
    sendKeys(false);
  }
  if (shakeUntil != 0 && millis() > shakeUntil) {
    analogWrite(SHAKE_PIN, 0);
    shakeUntil = 0;
  }
  static uint32_t weighed = 0;
  if (millis() - weighed > WEIGH) {
    weighed = millis();
    weighBattery();
  }
  glow();
  const bool isUsed = isConnected || tud_mounted();
  if (!tud_mounted() && millis() - lastTouch > (isUsed ? BORED : LOST)) sleepNow();
  delay(6);
}
