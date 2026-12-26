// System calls that a library we link asks for and an app container does not have. Each says "no" the way the real one does.
// Kept to what the linker names: see the "link" step of .github/workflows/xbox-native.yml.

#include <windows.h>

#include <winsock2.h>

#include <ws2tcpip.h>

// The "any address" of IPv6 is data inside ws2_32.lib; WindowsApp.lib has the socket calls but not this.
extern const IN6_ADDR in6addr_any = IN6ADDR_ANY_INIT;
