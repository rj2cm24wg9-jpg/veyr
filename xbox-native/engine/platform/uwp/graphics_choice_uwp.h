#pragma once

#include "core/string/ustring.h"

// Before the engine's setup: which renderer this machine can run.
// The shaders of Forward+ and Mobile need Direct3D 12 with shader model 6.2. An Xbox One has 5.1 and refuses them; it gets the
// Compatibility renderer. r_why: what was found, for the log.
bool needs_compatibility_uwp(String &r_why);
