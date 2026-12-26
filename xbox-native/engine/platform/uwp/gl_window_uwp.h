#pragma once

#include <windows.h>

#include <inspectable.h>

// ANGLE takes a window and the size of its picture together, in a set of properties (angle_windowsstore.h).
HRESULT gl_window_uwp(IUnknown *p_core_window, int p_width, int p_height, IInspectable **r_window);
