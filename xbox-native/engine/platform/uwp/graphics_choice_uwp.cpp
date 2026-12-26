#include "graphics_choice_uwp.h"

#include <windows.h>

#include "drivers/d3d12/rendering_context_driver_d3d12.h"
#include "drivers/d3d12/rendering_shader_container_d3d12.h"

#include <wrl/client.h>

bool needs_compatibility_uwp(String &r_why) {
	Microsoft::WRL::ComPtr<ID3D12Device> device;
	const HRESULT res = D3D12CreateDevice(nullptr, D3D_FEATURE_LEVEL_11_0, IID_PPV_ARGS(device.GetAddressOf()));
	if (FAILED(res)) {
		r_why = "Direct3D 12 does not start, error 0x" + String::num_uint64((uint32_t)res, 16);
		return true;
	}
	// A system refuses to be asked for a model it does not know, so from the newest down.
	D3D12_FEATURE_DATA_SHADER_MODEL model = {};
	for (int asked : { 0x66, 0x65, 0x64, 0x63, 0x62, 0x61, 0x60, 0x51 }) {
		model.HighestShaderModel = D3D_SHADER_MODEL(asked);
		if (SUCCEEDED(device->CheckFeatureSupport(D3D12_FEATURE_SHADER_MODEL, &model, sizeof(model)))) {
			break;
		}
		model.HighestShaderModel = D3D_SHADER_MODEL_5_1;
	}
	r_why = vformat("Direct3D 12 has shader model %d.%d", model.HighestShaderModel >> 4, model.HighestShaderModel & 0xF);
	return (uint32_t)model.HighestShaderModel < RenderingShaderContainerD3D12::REQUIRED_SHADER_MODEL;
}
