// System calls that a library we link asks for and an app container does not have. Each says "no" the way the real one does.
// Kept to what the linker names: see the "link" step of .github/workflows/xbox-native.yml.

#include <windows.h>
