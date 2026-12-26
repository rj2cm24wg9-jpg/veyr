#pragma once

#define KHRONOS_STATIC 1
#undef KHRONOS_APICALL
#define KHRONOS_APICALL
// IWYU pragma: begin_exports.
#include <thirdparty/angle/include/EGL/egl.h>
#include <thirdparty/angle/include/EGL/eglext.h>
// IWYU pragma: end_exports.
#undef KHRONOS_STATIC
