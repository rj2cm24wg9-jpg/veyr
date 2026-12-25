#pragma once

struct ID3D12Device;

// When the system takes the graphics card away (DXGI_ERROR_DEVICE_REMOVED), every later call fails with the same number, and
// the first of those errors says nothing about the cause. These keep the cause, and tell the host that the game cannot go on.

// Before the device is made: asks Direct3D to remember what the graphics card was doing (DRED). Only with --trace-graphics-card:
// it costs a few percent, and on a Series X it is said to come back empty.
void graphics_watch_uwp(void *p_lib_d3d12);
// True when the card is gone. The first time it also tells the host. p_where: what the engine was doing; p_name: with which
// shader, for example. From any thread.
bool graphics_check_uwp(ID3D12Device *p_device, const char *p_where, const char *p_name = nullptr);
// True when graphics_check_uwp has seen it.
bool graphics_lost_uwp();
