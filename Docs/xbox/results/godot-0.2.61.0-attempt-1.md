# Veyrmarch Godot 0.2.61.0 on a real console, attempt 1: does not start

Godot, Xbox first. From Charlie's photos of 26 December 2026, 15:34, as they were passed on in the chat. The photos themselves were not seen here, and no
`start.log` was fetched.

> Xbox One system 10.0.26100.9691, Veyrmarch 0.2.61.0. D3D12 could not start: No support suitable shader models 6.0-6.6, ERR_CANT_CREATE, Failed
> initialize driver, device could not be made. Console page: Memory 5GB may used 0.03 is, 1920x1080 59.94, GPU0 SraKmd 256MB own 4096 shared, GPU1
> Microsoft Basic Render, D3D12 feature 12.0 shader model 5.1, Typed UAV1 binding3 heap2 16bit min0, Wave1 64-64 native16 0 view inst0 VRS0, root
> sig1.1 enhanced barriers0 shader cache63, BC1 BC5 BC6H BC7. Log DisplayServerUWP platform/uwp/display_server_uwp.cpp:416, Main::setup2
> main/main.cpp:3444, engine ended2. Simpler graphics on shown.

The model of the console is not known from this: "Xbox One system" may be only the name of the system.

What it means for the packages, read from the source:

- Nothing in `xbox-native/` differs between 0.2.61.0 (`6a901f0ed`) and package 3 (`a4cf6a5cd`, 0.2.84.0). Package 3 is expected to stop at the same place.
- The "like a console" jobs could not see it: `xbox-native/tests/stand_in.c:310` lets the stand-in driver claim shader model 6.4, and
  `xbox-native/tests/stand_in_check.cpp:32` expects 6.4. A driver with this console's own answers (5.1, wave 64, no 16 bit, no VRS, no enhanced barriers) has to
  fail with 0.2.61.0 first and pass with the cure.
- The way back holds the older game with the same engine. It does not help here.
