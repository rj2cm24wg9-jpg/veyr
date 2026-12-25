#pragma once

#include "veyr_host.h"

// After the engine's setup, before its first scene: can this machine still make an ordinary texture?
// Godot writes to a render target's first texture without looking whether it was made, which ends in a crash that says
// nothing. This tells the host why instead. False when the game cannot go on; the host then knows the reason.
bool preflight_uwp(const VeyrHost *p_host);
