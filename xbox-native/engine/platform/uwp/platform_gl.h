#pragma once

// As on Windows. What runs is OpenGL ES 3.0, from ANGLE, which draws with Direct3D 11.
#define GL_API_ENABLED
#define GLES_API_ENABLED

#ifndef GLAD_GLES2
#define GLAD_GLES2
#endif

#include <thirdparty/glad/glad/gl.h> // IWYU pragma: export.
