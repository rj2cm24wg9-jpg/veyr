#include "preflight_uwp.h"

#include "graphics_lost_uwp.h"

#include <windows.h>

#include "drivers/d3d12/rendering_context_driver_d3d12.h"
#include "servers/rendering/rendering_device.h"

#include <wrl/client.h>

static String hex(HRESULT p_result) {
	return "0x" + String::num_uint64((uint32_t)p_result, 16).lpad(8, "0");
}

bool preflight_uwp(const VeyrHost *p_host) {
	RenderingDevice *rd = RenderingDevice::get_singleton();
	if (!rd) {
		return true; // Started without pictures.
	}
	p_host->stage("checking the graphics card");

	// What decides which way the engine makes its textures. Always in the log: a console cannot be asked afterwards.
	String facts;
	ID3D12Device *device = reinterpret_cast<ID3D12Device *>(rd->get_driver_resource(RenderingDevice::DRIVER_RESOURCE_LOGICAL_DEVICE, RID(), 0));
	if (device) {
		D3D12_FEATURE_DATA_D3D12_OPTIONS12 options = {};
		const bool barriers = SUCCEEDED(device->CheckFeatureSupport(D3D12_FEATURE_D3D12_OPTIONS12, &options, sizeof(options))) && options.EnhancedBarriersSupported;
		Microsoft::WRL::ComPtr<ID3D12Device10> device_10;
		const HRESULT has_10 = device->QueryInterface(IID_PPV_ARGS(device_10.GetAddressOf()));
		facts = vformat("enhanced barriers offered %d, ID3D12Device10 %s, device state %s", (int)barriers, hex(has_10), hex(device->GetDeviceRemovedReason()));
	} else {
		facts = "no Direct3D 12 device";
	}
	VeyrMemory memory = {};
	p_host->memory(&memory);
	facts += vformat(", memory %d of %d MiB", (int64_t)(memory.used >> 20), (int64_t)(memory.limit >> 20));
	print_line("Graphics check: " + facts + ".");
	if (graphics_check_uwp(device, "showing the logo")) { // The first thing it was asked to do.
		return false;
	}

	// The same texture as the engine's placeholder for a render target (TextureStorage::texture_2d_initialize).
	RenderingDevice::TextureFormat format;
	format.format = RenderingDevice::DATA_FORMAT_R8G8B8A8_UNORM;
	format.width = 4;
	format.height = 4;
	format.usage_bits = RenderingDevice::TEXTURE_USAGE_SAMPLING_BIT | RenderingDevice::TEXTURE_USAGE_CAN_UPDATE_BIT | RenderingDevice::TEXTURE_USAGE_CAN_COPY_FROM_BIT;
	format.shareable_formats.push_back(RenderingDevice::DATA_FORMAT_R8G8B8A8_UNORM);
	format.shareable_formats.push_back(RenderingDevice::DATA_FORMAT_R8G8B8A8_SRGB);
	Vector<uint8_t> pixels;
	for (int i = 0; i < 4 * 4 * 4; i++) {
		pixels.push_back(i * 3 + 1);
	}
	Vector<Vector<uint8_t>> layers;
	layers.push_back(pixels);
	const RID texture = rd->texture_create(format, RenderingDevice::TextureView(), layers);
	if (texture.is_null()) {
		p_host->fatal(("The graphics card refused the first texture (" + facts + "). The line above it in the log has the error number.").utf8().get_data());
		return false;
	}
	// Written by the copy queue, read by the main queue and waited for: the way of every texture in the game.
	const bool same = rd->texture_get_data(texture, 0) == pixels;
	rd->free_rid(texture);
	if (graphics_check_uwp(device, "sending the first texture")) {
		return false;
	}
	if (same) {
		print_line("Graphics check: a texture went to the graphics card and came back whole.");
	} else {
		ERR_PRINT("Graphics check: a texture came back from the graphics card changed.");
	}
	return true;
}
