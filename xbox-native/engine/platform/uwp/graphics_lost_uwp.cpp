#include "graphics_lost_uwp.h"

#include "os_uwp.h"

#include <windows.h>

#include "drivers/d3d12/rendering_context_driver_d3d12.h"

#include <wrl/client.h>

#include <atomic>

using Microsoft::WRL::ComPtr;

static std::atomic<bool> lost = false;

static String hex(uint64_t p_value) {
	return "0x" + String::num_uint64(p_value, 16).lpad(8, "0");
}

void graphics_watch_uwp(void *p_lib_d3d12) {
	PFN_D3D12_GET_DEBUG_INTERFACE get_interface = (PFN_D3D12_GET_DEBUG_INTERFACE)(void *)GetProcAddress((HMODULE)p_lib_d3d12, "D3D12GetDebugInterface");
	ComPtr<ID3D12DeviceRemovedExtendedDataSettings> settings;
	const HRESULT res = get_interface ? get_interface(IID_PPV_ARGS(settings.GetAddressOf())) : E_NOINTERFACE;
	if (FAILED(res)) {
		print_line("Direct3D 12: cannot remember what the graphics card was doing, " + hex((uint32_t)res) + ".");
		return;
	}
	settings->SetAutoBreadcrumbsEnablement(D3D12_DRED_ENABLEMENT_FORCED_ON);
	settings->SetPageFaultEnablement(D3D12_DRED_ENABLEMENT_FORCED_ON);
}

static void log_what_it_was_doing(ID3D12Device *p_device) {
	ComPtr<ID3D12DeviceRemovedExtendedData> data;
	if (FAILED(p_device->QueryInterface(IID_PPV_ARGS(data.GetAddressOf())))) {
		return;
	}
	D3D12_DRED_AUTO_BREADCRUMBS_OUTPUT crumbs = {};
	if (SUCCEEDED(data->GetAutoBreadcrumbsOutput(&crumbs))) {
		int shown = 0;
		for (const D3D12_AUTO_BREADCRUMB_NODE *node = crumbs.pHeadAutoBreadcrumbNode; node && shown < 4; node = node->pNext) {
			const uint32_t done = node->pLastBreadcrumbValue ? *node->pLastBreadcrumbValue : 0;
			if (done == 0 || done >= node->BreadcrumbCount || !node->pCommandHistory) {
				continue; // Not begun, or finished.
			}
			String steps;
			for (uint32_t i = done > 6 ? done - 6 : 0; i < MIN(done + 4, node->BreadcrumbCount); i++) {
				steps += (i == done ? " | " : " ") + itos(node->pCommandHistory[i]);
			}
			// The numbers are D3D12_AUTO_BREADCRUMB_OP. What is after the line was not finished.
			print_line(vformat("Graphics card: stopped after step %d of %d:%s.", done, node->BreadcrumbCount, steps));
			shown++;
		}
	}
	D3D12_DRED_PAGE_FAULT_OUTPUT fault = {};
	if (SUCCEEDED(data->GetPageFaultAllocationOutput(&fault)) && fault.PageFaultVA) {
		print_line("Graphics card: used memory that is not there, " + hex(fault.PageFaultVA) + (fault.pHeadRecentFreedAllocationNode ? ", freed a moment before." : "."));
	}
}

bool graphics_check_uwp(ID3D12Device *p_device, const char *p_where) {
	if (lost) {
		return true;
	}
	const HRESULT reason = p_device ? p_device->GetDeviceRemovedReason() : S_OK;
	if (SUCCEEDED(reason)) {
		return false;
	}
	if (lost.exchange(true)) {
		return true; // Another thread is telling it.
	}
	const String why = vformat("The system took the graphics card away while %s (reason %s).", p_where, hex((uint32_t)reason));
	ERR_PRINT(why);
	log_what_it_was_doing(p_device);
	OS_UWP::get_singleton()->get_host()->fatal(why.utf8().get_data());
	return true;
}

bool graphics_lost_uwp() {
	return lost;
}
