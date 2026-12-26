#pragma once

#include <cstdint>

struct ID3D12Device;
struct ID3D12Fence;

// When the system takes the graphics card away (DXGI_ERROR_DEVICE_REMOVED), every later call fails with the same number, and
// the first of those errors says nothing about the cause. These keep the cause, and tell the host that the game cannot go on.

// Before the device is made: asks Direct3D to remember what the graphics card was doing (DRED). Only with --trace-graphics-card:
// it costs a few percent, and on a Series X it is said to come back empty.
void graphics_watch_uwp(void *p_lib_d3d12);
// True when the card is gone. The first time it also tells the host. p_where: what the engine was doing; p_name: with which
// shader, for example. From any thread.
bool graphics_check_uwp(ID3D12Device *p_device, const char *p_where, const char *p_name = nullptr);
// The same for the Compatibility renderer, which only hears that it is gone.
void graphics_gone_uwp();
// True when one of these has seen it.
bool graphics_lost_uwp();
// Waits until the card has come as far as p_value, however long it takes; p_event is told of it. A card that never gets there shows nothing but a
// picture that stands still, so the log has a line when it takes long. False when it cannot wait.
bool graphics_wait_uwp(ID3D12Device *p_device, ID3D12Fence *p_fence, uint64_t p_value, void *p_event);
