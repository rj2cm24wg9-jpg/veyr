// What this Windows' Direct3D 12 offers on its software card, which is what the automatic run draws with.
//   cl /EHsc /std:c++17 barriers_probe.cpp d3d12.lib dxgi.lib
#include <windows.h>

#include <d3d12.h>
#include <dxgi1_6.h>
#include <wrl/client.h>

#include <cstdio>

using Microsoft::WRL::ComPtr;

int main() {
	ComPtr<IDXGIFactory4> factory;
	ComPtr<IDXGIAdapter> warp;
	ComPtr<ID3D12Device> device;
	if (FAILED(CreateDXGIFactory2(0, IID_PPV_ARGS(&factory))) || FAILED(factory->EnumWarpAdapter(IID_PPV_ARGS(&warp))) || FAILED(D3D12CreateDevice(warp.Get(), D3D_FEATURE_LEVEL_11_0, IID_PPV_ARGS(&device)))) {
		std::puts("probe: no Direct3D 12 device");
		return 1;
	}
	D3D12_FEATURE_DATA_D3D12_OPTIONS12 options = {};
	const HRESULT asked = device->CheckFeatureSupport(D3D12_FEATURE_D3D12_OPTIONS12, &options, sizeof(options));
	ComPtr<ID3D12Device10> device_10;
	const HRESULT has_10 = device.As(&device_10);
	std::printf("probe: OPTIONS12 0x%08lx, enhanced barriers offered %d, ID3D12Device10 0x%08lx\n", (unsigned long)asked, (int)options.EnhancedBarriersSupported, (unsigned long)has_10);
	return 0;
}
