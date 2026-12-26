#include "host.h"

#include <d3d11.h>
#include <d3d12.h>
#include <dxgi1_6.h>
#include <gamingdeviceinformation.h>

#include <cstdio>

#include <winrt/Windows.System.Profile.h>
#include <winrt/Windows.System.h>

namespace machine {

VeyrDevice device() {
	GAMING_DEVICE_MODEL_INFORMATION info = {};
	if (FAILED(GetGamingDeviceModelInformation(&info)) || info.vendorId != GAMING_DEVICE_VENDOR_ID_MICROSOFT) {
		return winrt::Windows::System::Profile::AnalyticsInfo::VersionInfo().DeviceFamily() == L"Windows.Xbox" ? VEYR_DEVICE_UNKNOWN : VEYR_DEVICE_PC;
	}
	// The numbers are Microsoft's; older headers do not name them all.
	switch (uint32_t(info.deviceId)) {
		case 0x1D27FABB:
			return VEYR_DEVICE_SERIES_S;
		case 0x2F7A3DFF:
		case 0xDE8A5661: // Development kit.
			return VEYR_DEVICE_SERIES_X;
		case 0:
			return VEYR_DEVICE_UNKNOWN;
		default:
			return VEYR_DEVICE_XBOX_ONE;
	}
}

std::wstring device_name() {
	switch (device()) {
		case VEYR_DEVICE_PC:
			return L"Windows PC";
		case VEYR_DEVICE_XBOX_ONE:
			return L"Xbox One";
		case VEYR_DEVICE_SERIES_S:
			return L"Xbox Series S";
		case VEYR_DEVICE_SERIES_X:
			return L"Xbox Series X";
		default:
			return L"Xbox";
	}
}

std::wstring system_version() {
	const uint64_t v = std::stoull(std::wstring(winrt::Windows::System::Profile::AnalyticsInfo::VersionInfo().DeviceFamilyVersion()));
	wchar_t text[64];
	swprintf_s(text, L"%llu.%llu.%llu.%llu", (v >> 48) & 0xFFFF, (v >> 32) & 0xFFFF, (v >> 16) & 0xFFFF, v & 0xFFFF);
	return text;
}

void memory(VeyrMemory *r_memory) {
	r_memory->used = winrt::Windows::System::MemoryManager::AppMemoryUsage();
	r_memory->limit = winrt::Windows::System::MemoryManager::AppMemoryUsageLimit();
}

std::vector<std::string> graphics() {
	std::vector<std::string> out;
	const auto put = [&out](const char *p_format, auto... p_args) {
		char text[256];
		snprintf(text, sizeof(text), p_format, p_args...);
		out.push_back(text);
	};
	winrt::com_ptr<IDXGIFactory4> factory;
	HRESULT hr = CreateDXGIFactory2(0, IID_PPV_ARGS(factory.put()));
	if (FAILED(hr)) {
		put("DXGI: failed, error %08lX", hr);
		return out;
	}
	winrt::com_ptr<IDXGIAdapter1> adapter;
	for (UINT i = 0; factory->EnumAdapters1(i, adapter.put()) == S_OK; i++) {
		DXGI_ADAPTER_DESC1 desc = {};
		adapter->GetDesc1(&desc);
		put("Graphics card %u: %s, %llu MB of its own, %llu MB shared", i, utf8(desc.Description).c_str(), (unsigned long long)(desc.DedicatedVideoMemory >> 20), (unsigned long long)(desc.SharedSystemMemory >> 20));
		adapter = nullptr;
	}
	// What the engine draws with where Direct3D 12 has no shader model 6: it needs 10.1.
	const D3D_FEATURE_LEVEL levels_11[] = { D3D_FEATURE_LEVEL_11_1, D3D_FEATURE_LEVEL_11_0, D3D_FEATURE_LEVEL_10_1, D3D_FEATURE_LEVEL_10_0 };
	D3D_FEATURE_LEVEL level_11 = {};
	hr = D3D11CreateDevice(nullptr, D3D_DRIVER_TYPE_HARDWARE, nullptr, 0, levels_11, ARRAYSIZE(levels_11), D3D11_SDK_VERSION, nullptr, &level_11, nullptr);
	put(SUCCEEDED(hr) ? "Direct3D 11: feature level %d.%d" : "Direct3D 11: failed", level_11 >> 12, (level_11 >> 8) & 0xF);
	winrt::com_ptr<ID3D12Device> d3d;
	hr = D3D12CreateDevice(nullptr, D3D_FEATURE_LEVEL_11_0, IID_PPV_ARGS(d3d.put()));
	if (FAILED(hr)) {
		put("Direct3D 12: failed, error %08lX", hr);
		if (FAILED(factory->EnumWarpAdapter(IID_PPV_ARGS(adapter.put()))) || FAILED(hr = D3D12CreateDevice(adapter.get(), D3D_FEATURE_LEVEL_11_0, IID_PPV_ARGS(d3d.put())))) {
			return out;
		}
		put("What follows is the software renderer.");
	}
	const D3D_FEATURE_LEVEL wanted[] = { D3D_FEATURE_LEVEL_11_0, D3D_FEATURE_LEVEL_11_1, D3D_FEATURE_LEVEL_12_0, D3D_FEATURE_LEVEL_12_1, D3D_FEATURE_LEVEL_12_2 };
	D3D12_FEATURE_DATA_FEATURE_LEVELS levels = { ARRAYSIZE(wanted), wanted, D3D_FEATURE_LEVEL_11_0 };
	d3d->CheckFeatureSupport(D3D12_FEATURE_FEATURE_LEVELS, &levels, sizeof(levels));
	D3D12_FEATURE_DATA_SHADER_MODEL model = {};
	for (int m : { 0x68, 0x67, 0x66, 0x65, 0x64, 0x63, 0x62, 0x61, 0x60, 0x51 }) {
		model.HighestShaderModel = D3D_SHADER_MODEL(m);
		if (SUCCEEDED(d3d->CheckFeatureSupport(D3D12_FEATURE_SHADER_MODEL, &model, sizeof(model)))) {
			break;
		}
	}
	put("Direct3D 12: feature level %d.%d, shader model %d.%d", levels.MaxSupportedFeatureLevel >> 12, (levels.MaxSupportedFeatureLevel >> 8) & 0xF, model.HighestShaderModel >> 4, model.HighestShaderModel & 0xF);
	D3D12_FEATURE_DATA_D3D12_OPTIONS o = {};
	d3d->CheckFeatureSupport(D3D12_FEATURE_D3D12_OPTIONS, &o, sizeof(o));
	put("Typed UAV loads %d, binding tier %d, heap tier %d, 16-bit minimum precision %d", o.TypedUAVLoadAdditionalFormats, o.ResourceBindingTier, o.ResourceHeapTier, int(o.MinPrecisionSupport));
	D3D12_FEATURE_DATA_D3D12_OPTIONS1 o1 = {};
	d3d->CheckFeatureSupport(D3D12_FEATURE_D3D12_OPTIONS1, &o1, sizeof(o1));
	D3D12_FEATURE_DATA_D3D12_OPTIONS3 o3 = {};
	d3d->CheckFeatureSupport(D3D12_FEATURE_D3D12_OPTIONS3, &o3, sizeof(o3));
	D3D12_FEATURE_DATA_D3D12_OPTIONS4 o4 = {};
	d3d->CheckFeatureSupport(D3D12_FEATURE_D3D12_OPTIONS4, &o4, sizeof(o4));
	D3D12_FEATURE_DATA_D3D12_OPTIONS6 o6 = {};
	d3d->CheckFeatureSupport(D3D12_FEATURE_D3D12_OPTIONS6, &o6, sizeof(o6));
	put("Wave operations %d (%u to %u lanes), native 16-bit %d, view instancing %d, variable rate shading %d", o1.WaveOps, o1.WaveLaneCountMin, o1.WaveLaneCountMax, o4.Native16BitShaderOpsSupported, o3.ViewInstancingTier, o6.VariableShadingRateTier);
	D3D12_FEATURE_DATA_ROOT_SIGNATURE root = { D3D_ROOT_SIGNATURE_VERSION_1_1 };
	const bool root11 = SUCCEEDED(d3d->CheckFeatureSupport(D3D12_FEATURE_ROOT_SIGNATURE, &root, sizeof(root)));
	D3D12_FEATURE_DATA_D3D12_OPTIONS12 o12 = {};
	d3d->CheckFeatureSupport(D3D12_FEATURE_D3D12_OPTIONS12, &o12, sizeof(o12));
	D3D12_FEATURE_DATA_SHADER_CACHE cache = {};
	d3d->CheckFeatureSupport(D3D12_FEATURE_SHADER_CACHE, &cache, sizeof(cache));
	put("Root signature 1.%d, enhanced barriers %d, shader cache %X", root11 ? 1 : 0, o12.EnhancedBarriersSupported, cache.SupportFlags);
	std::string formats;
	const std::pair<const char *, DXGI_FORMAT> textures[] = { { "BC1", DXGI_FORMAT_BC1_UNORM }, { "BC5", DXGI_FORMAT_BC5_UNORM }, { "BC6H", DXGI_FORMAT_BC6H_UF16 }, { "BC7", DXGI_FORMAT_BC7_UNORM } };
	for (const auto &[name, format] : textures) {
		D3D12_FEATURE_DATA_FORMAT_SUPPORT f = { format };
		d3d->CheckFeatureSupport(D3D12_FEATURE_FORMAT_SUPPORT, &f, sizeof(f));
		formats += f.Support1 & D3D12_FORMAT_SUPPORT1_TEXTURE2D ? std::string(" ") + name : std::string(" no ") + name;
	}
	put("Texture formats:%s", formats.c_str());
	return out;
}

// Reads the import table from the file, because the system only says "a module could not be found".
std::vector<std::string> missing_imports(const std::wstring &p_dll) {
	std::vector<std::string> out;
	const std::string file = read_text(p_dll);
	const auto at = [&file](size_t p_offset, size_t p_size) -> const char * {
		return p_offset + p_size <= file.size() ? file.data() + p_offset : nullptr;
	};
	const auto *dos = reinterpret_cast<const IMAGE_DOS_HEADER *>(at(0, sizeof(IMAGE_DOS_HEADER)));
	const auto *nt = dos ? reinterpret_cast<const IMAGE_NT_HEADERS64 *>(at(dos->e_lfanew, sizeof(IMAGE_NT_HEADERS64))) : nullptr;
	if (!nt || nt->Signature != IMAGE_NT_SIGNATURE) {
		out.push_back(file.empty() ? "The game engine is not in this package." : "The game engine's file is damaged.");
		return out;
	}
	const size_t sections_at = dos->e_lfanew + offsetof(IMAGE_NT_HEADERS64, OptionalHeader) + nt->FileHeader.SizeOfOptionalHeader;
	const auto *sections = reinterpret_cast<const IMAGE_SECTION_HEADER *>(at(sections_at, sizeof(IMAGE_SECTION_HEADER) * nt->FileHeader.NumberOfSections));
	const auto rva = [&](uint64_t p_rva, size_t p_size) -> const char * {
		for (int i = 0; sections && i < nt->FileHeader.NumberOfSections; i++) {
			const auto &s = sections[i];
			if (p_rva >= s.VirtualAddress && p_rva < uint64_t(s.VirtualAddress) + s.SizeOfRawData) {
				return at(size_t(p_rva - s.VirtualAddress + s.PointerToRawData), p_size);
			}
		}
		return nullptr;
	};
	uint64_t entry = nt->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_IMPORT].VirtualAddress;
	for (; entry; entry += sizeof(IMAGE_IMPORT_DESCRIPTOR)) {
		const auto *import = reinterpret_cast<const IMAGE_IMPORT_DESCRIPTOR *>(rva(entry, sizeof(IMAGE_IMPORT_DESCRIPTOR)));
		if (!import || !import->Name) {
			break;
		}
		const char *name = rva(import->Name, 1);
		if (!name) {
			break;
		}
		HMODULE module = LoadLibraryExW(wide(name).c_str(), nullptr, 0);
		if (!module) {
			module = LoadPackagedLibrary(wide(name).c_str(), 0);
		}
		if (!module) {
			out.push_back(std::string("Missing: ") + name);
			continue;
		}
		for (uint64_t thunk = import->OriginalFirstThunk;; thunk += sizeof(IMAGE_THUNK_DATA64)) {
			const auto *t = reinterpret_cast<const IMAGE_THUNK_DATA64 *>(rva(thunk, sizeof(IMAGE_THUNK_DATA64)));
			if (!t || !t->u1.AddressOfData) {
				break;
			}
			if (IMAGE_SNAP_BY_ORDINAL64(t->u1.Ordinal)) {
				if (!GetProcAddress(module, MAKEINTRESOURCEA(IMAGE_ORDINAL64(t->u1.Ordinal)))) {
					out.push_back(std::string("Missing in ") + name + ": number " + std::to_string(IMAGE_ORDINAL64(t->u1.Ordinal)));
				}
				continue;
			}
			const char *function = rva(t->u1.AddressOfData + offsetof(IMAGE_IMPORT_BY_NAME, Name), 1);
			if (function && !GetProcAddress(module, function)) {
				out.push_back(std::string("Missing in ") + name + ": " + function);
			}
		}
	}
	return out;
}

} // namespace machine
