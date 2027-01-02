// The keys of every player, as in `src/lib/controller.ts` of the game. A test of the game compares the two.
#pragma once
#include <stdint.h>

enum Control : uint8_t {
  UP, DOWN, LEFT, RIGHT,
  HAND_UP, HAND_DOWN, HAND_LEFT, HAND_RIGHT,
  GREEN, YELLOW, PAUSE,
  CONTROL_COUNT,
};

constexpr uint8_t PLAYER_COUNT = 4;

// Numbers of the HID usage table "Keyboard/Keypad" (0x07).
constexpr uint8_t PLAYER_KEYS[PLAYER_COUNT][CONTROL_COUNT] = {
    // Arrows, I K J L, space, B, P
    {0x52, 0x51, 0x50, 0x4F, 0x0C, 0x0E, 0x0D, 0x0F, 0x2C, 0x05, 0x13},
    // W S A D, T G F H, Q, Z, X
    {0x1A, 0x16, 0x04, 0x07, 0x17, 0x0A, 0x09, 0x0B, 0x14, 0x1D, 0x1B},
    // On the number pad: 8 5 4 6, 9 3 7 1, 0, comma, minus
    {0x60, 0x5D, 0x5C, 0x5E, 0x61, 0x5B, 0x5F, 0x59, 0x62, 0x63, 0x56},
    // U M N comma, O V C R, full stop, semicolon, right bracket
    {0x18, 0x10, 0x11, 0x36, 0x12, 0x19, 0x06, 0x15, 0x37, 0x33, 0x30},
};
