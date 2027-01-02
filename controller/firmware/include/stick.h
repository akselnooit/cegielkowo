// What the sticks and the battery say, without anything of the board, so that it can be read and tested on its own.
#pragma once
#include <stdint.h>

// Shares of the way from the middle to the edge. A stick has to come back further than it had to be pushed,
// or a trembling hand would press a key many times.
constexpr float PRESS_AT = 0.45f;
constexpr float RELEASE_AT = 0.30f;

/** One direction of a stick: pushed or not. */
inline bool isPushed(bool was, float share) { return share > (was ? RELEASE_AT : PRESS_AT); }

/** One axis. Learns its middle when the controller wakes up and its ends while somebody plays. */
struct Axis {
  float middle = 2048;
  float low = 2048 - 1100;
  float high = 2048 + 1100;

  void rest(float raw) {
    middle = raw;
    low = raw - 1100;
    high = raw + 1100;
  }

  /** From -1 to 1. */
  float read(float raw) {
    if (raw < low) low = raw;
    if (raw > high) high = raw;
    return raw < middle ? (raw - middle) / (middle - low) : (raw - middle) / (high - middle);
  }
};

/** Percent left in a lithium battery. It stays at about 3.7 volts for most of the time, so this is no straight line. */
inline uint8_t batteryShare(uint32_t millivolts) {
  constexpr struct { uint32_t volts, share; } STEPS[] = {{3300, 0}, {3600, 10}, {3700, 30}, {3800, 55}, {3950, 75}, {4150, 100}};
  if (millivolts <= STEPS[0].volts) return 0;
  for (uint8_t i = 1; i < sizeof(STEPS) / sizeof(STEPS[0]); i++) {
    if (millivolts > STEPS[i].volts) continue;
    const auto &from = STEPS[i - 1], &to = STEPS[i];
    return from.share + (millivolts - from.volts) * (to.share - from.share) / (to.volts - from.volts);
  }
  return 100;
}
