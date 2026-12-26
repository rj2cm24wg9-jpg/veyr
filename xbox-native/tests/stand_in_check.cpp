// The stand-in for the console's driver does what it is there for: cl stand_in_check.cpp d3d12.lib dxgi.lib, with its d3d12.dll next to the program.
#include <windows.h>

#include <d3d12.h>
#include <dxgi1_6.h>

#include <cstdio>
#include <initializer_list>

static int wrong = 0;

static void expect(const char *p_what, unsigned long p_is, unsigned long p_should) {
	printf("%s  %s: %lX\n", p_is == p_should ? "ok   " : "WRONG", p_what, p_is);
	wrong += p_is != p_should;
}

int main() {
	IDXGIFactory4 *factory = nullptr;
	IDXGIAdapter *warp = nullptr;
	ID3D12Device *device = nullptr;
	if (FAILED(CreateDXGIFactory2(0, IID_PPV_ARGS(&factory))) || FAILED(factory->EnumWarpAdapter(IID_PPV_ARGS(&warp)))) {
		puts("no software renderer");
		return 2;
	}
	expect("feature level 12.0", D3D12CreateDevice(warp, D3D_FEATURE_LEVEL_12_0, IID_PPV_ARGS(&device)), (unsigned long)DXGI_ERROR_UNSUPPORTED);
	expect("feature level 11.0", D3D12CreateDevice(warp, D3D_FEATURE_LEVEL_11_0, IID_PPV_ARGS(&device)), S_OK);
	if (!device) {
		return 2;
	}
	D3D12_FEATURE_DATA_SHADER_MODEL model = { D3D_SHADER_MODEL_6_6 };
	device->CheckFeatureSupport(D3D12_FEATURE_SHADER_MODEL, &model, sizeof(model));
	expect("shader model", model.HighestShaderModel, D3D_SHADER_MODEL_6_4);
	D3D12_FEATURE_DATA_D3D12_OPTIONS4 options4 = {};
	device->CheckFeatureSupport(D3D12_FEATURE_D3D12_OPTIONS4, &options4, sizeof(options4));
	expect("16-bit shaders", options4.Native16BitShaderOpsSupported, FALSE);
	D3D12_FEATURE_DATA_D3D12_OPTIONS12 options12 = {};
	device->CheckFeatureSupport(D3D12_FEATURE_D3D12_OPTIONS12, &options12, sizeof(options12));
	expect("enhanced barriers", options12.EnhancedBarriersSupported, FALSE);

	// Two different ones: for one that is there already, Direct3D does not ask the driver again.
	ID3DBlob *blobs[2] = {};
	for (int i = 0; i < 2; i++) {
		const D3D12_ROOT_SIGNATURE_DESC desc = { 0, nullptr, 0, nullptr, i ? D3D12_ROOT_SIGNATURE_FLAG_ALLOW_INPUT_ASSEMBLER_INPUT_LAYOUT : D3D12_ROOT_SIGNATURE_FLAG_NONE };
		if (FAILED(D3D12SerializeRootSignature(&desc, D3D_ROOT_SIGNATURE_VERSION_1, &blobs[i], nullptr))) {
			puts("no root signature could be written");
			return 2;
		}
	}
	ID3D12RootSignature *signature = nullptr;
	expect("CreateRootSignature", device->CreateRootSignature(0, blobs[0]->GetBufferPointer(), blobs[0]->GetBufferSize(), IID_PPV_ARGS(&signature)), S_OK);

	// What the console's driver does: the call seems to work, and what fails is the next one.
	ID3D12Device1 *device_1 = nullptr;
	ID3D12PipelineLibrary *library = nullptr;
	expect("ID3D12Device1", device->QueryInterface(IID_PPV_ARGS(&device_1)), S_OK);
	expect("CreatePipelineLibrary", device_1->CreatePipelineLibrary(nullptr, 0, IID_PPV_ARGS(&library)), S_OK);
	expect("GetDeviceRemovedReason", device->GetDeviceRemovedReason(), (unsigned long)DXGI_ERROR_DEVICE_REMOVED);
	expect("CreateRootSignature after it", device->CreateRootSignature(0, blobs[1]->GetBufferPointer(), blobs[1]->GetBufferSize(), IID_PPV_ARGS(&signature)), (unsigned long)DXGI_ERROR_DEVICE_REMOVED);
	return wrong ? 1 : 0;
}
