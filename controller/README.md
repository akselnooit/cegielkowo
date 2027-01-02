# The controller

A controller for small hands that can be built at home: two sticks, a big green button, a smaller yellow one, and a
pause button that is set into the case. It is 120 mm wide, where a usual one has about 150.

**State:** the game understands it, and its program builds. Nobody has built one yet, so the wiring and the program
still have to be tried on a desk before a case is printed.

## How it talks to the game

It is a keyboard, by Bluetooth or by USB cable. Phones and computers take a keyboard from anybody, but a game
controller only from a few makers. Two things follow from that:

- **Several players on one screen** are possible. All keyboards arrive in one stream without a name, so each of the
  four players has keys of their own (`src/lib/controller.ts` in the game, `firmware/include/keys.h` here). So far
  every game has one player, and all controllers steer that one.
- **The game cannot make it shake.** A web page has no way to talk to a keyboard. It shakes by itself when green is
  pressed.

| | In a game | In a menu, on a map |
| :--- | :--- | :--- |
| Left stick | drive, turn, walk | choose a button, move the map |
| Right stick | moves the hand on the screen; at the edge of the cave it looks around | the same |
| Green | sling, power, jump, sword | press |
| Yellow | dig and build where the hand is, greet, the mightiest attack | back |
| Pause | pause, or back up | |

While pause is held: left stick up, right, down or left makes it player 1, 2, 3 or 4 (it blinks and shakes as many
times). Yellow for three seconds lets go of this phone, so that another one can connect. Three seconds of nothing else
turn it off. Green turns it on, and after ten minutes without a touch it turns itself off.

## Parts

| Part | Notes |
| :--- | :--- |
| Seeed Studio XIAO ESP32S3 (without "Sense") | charges the battery through its USB-C socket; the antenna is in the box and has to be plugged in |
| 2 stick modules for a PS4 controller, magnetic ("Hall") | magnetic ones do not wear out |
| Lithium battery 3.7 V, about 1000 mAh, **with protection (PCM)**, at most 8 mm thick | 40 x 30 x 8 mm fits |
| 3 soft push buttons, 12 x 12 mm | |
| Flat vibration motor, 10 mm, 3 V | with a BC337 transistor, a 1N4148 diode and a resistor of 1 kΩ |
| 2 LEDs with resistors of 330 Ω | |
| 2 resistors of 220 kΩ and a capacitor of 100 nF | they measure the battery |

## Wiring

| Pin | Goes to |
| :--- | :--- |
| `D0`, `D1` | left stick: across, along |
| `D2`, `D3` | right stick: across, along |
| `D4` | plus of both sticks, so that they use nothing during sleep |
| `D5`, `D7`, `D9` | green, yellow, pause; the other leg of every button to `GND` |
| `D6` | both LEDs, each through its own 330 Ω, to `GND` |
| `D8` | the middle between the two 220 kΩ from battery plus to `GND`, the capacitor beside the lower one |
| `D10` | 1 kΩ, then the base of the transistor; its emitter to `GND`, its collector to the motor |
| `3V3` | the other wire of the motor; the diode lies across the motor with its stripe at `3V3` |
| `BAT+`, `BAT-` | the battery, on the back of the board |

**The battery.** Measure which wire is plus before soldering; the colours are not always right, and the wrong way round
destroys the board. Solder it last, one wire at a time. Never use one that is bent, pierced or swollen. The case is
closed with screws, and a grown-up charges it.

## Trying it out

1. Print the size model first (`model/size-model.py` makes the files) and give it to the children.
2. Put the board, one stick and the buttons on a breadboard. No battery yet, the cable is enough.
3. `cd firmware`, then `pio run -t upload` ([PlatformIO](https://platformio.org)).
4. With the cable in a computer, open the game and steer. Then take a charger instead of the computer, and look for
   "Cegielkowo pad" in the Bluetooth settings of the phone.
5. A stick that goes the wrong way is turned around in `TURNED` in `firmware/src/main.cpp`.
