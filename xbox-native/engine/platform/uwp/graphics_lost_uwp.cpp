#include "graphics_lost_uwp.h"

#include "os_uwp.h"

#include <windows.h>

#include "drivers/d3d12/rendering_context_driver_d3d12.h"

#include <wrl/client.h>

#include <atomic>
#include <iterator>

using Microsoft::WRL::ComPtr;

static std::atomic<bool> lost = false;
static bool watched = false;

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
	watched = true;
	print_line("Direct3D 12: remembering what the graphics card was doing.");
}

// D3D12_AUTO_BREADCRUMB_OP, as far as the engine uses it.
static String step_name(D3D12_AUTO_BREADCRUMB_OP p_op) {
	static const char *names[] = { "marker", "event", "event end", "draw", "draw indexed", "draw indirect", "dispatch", "copy buffer", "copy texture", "copy resource",
		"copy tiles", "resolve", "clear colour", "clear storage", "clear depth", "barrier", "bundle", "present", "resolve query", "begin", "end" };
	return (uint32_t)p_op < std::size(names) ? String(names[p_op]) : itos(p_op);
}

// Said as errors, so that the report shows them on its first page: a photo of it may be all there is.
static void say_what_it_was_doing(ID3D12Device *p_device) {
	ComPtr<ID3D12DeviceRemovedExtendedData> data;
	D3D12_DRED_AUTO_BREADCRUMBS_OUTPUT crumbs = {};
	HRESULT res = p_device->QueryInterface(IID_PPV_ARGS(data.GetAddressOf()));
	if (SUCCEEDED(res)) {
		res = data->GetAutoBreadcrumbsOutput(&crumbs);
	}
	int under_way = 0;
	int at_start = 0; // Waiting for their turn, or stopped in their first step: Direct3D does not tell which.
	for (const D3D12_AUTO_BREADCRUMB_NODE *node = crumbs.pHeadAutoBreadcrumbNode; node; node = node->pNext) {
		const uint32_t done = node->pLastBreadcrumbValue ? *node->pLastBreadcrumbValue : 0;
		if (done >= node->BreadcrumbCount || !node->pCommandHistory) {
			continue; // Finished.
		}
		if (++(done ? under_way : at_start) > 2) {
			continue; // Enough of these; they are still counted.
		}
		String steps;
		for (uint32_t i = done > 3 ? done - 3 : 0; i < MIN(done + 3, node->BreadcrumbCount); i++) {
			steps += (i == done ? " >> " : ", ") + step_name(node->pCommandHistory[i]);
		}
		// What is after >> was not finished.
		ERR_PRINT(vformat("Graphics card: %d of %d steps done: %s", done, node->BreadcrumbCount, steps.trim_prefix(", ")));
	}
	ERR_PRINT(vformat("Graphics card: %d lists under way, %d without a finished step (%s).", under_way, at_start, hex((uint32_t)res)));
	D3D12_DRED_PAGE_FAULT_OUTPUT fault = {};
	if (data && SUCCEEDED(data->GetPageFaultAllocationOutput(&fault)) && fault.PageFaultVA) {
		const D3D12_DRED_ALLOCATION_NODE *freed = fault.pHeadRecentFreedAllocationNode;
		const D3D12_DRED_ALLOCATION_NODE *there = fault.pHeadExistingAllocationNode;
		ERR_PRINT(vformat("Graphics card: used memory that is not there, %s (freed before: type %d, there now: type %d).", hex(fault.PageFaultVA), freed ? (int)freed->AllocationType : -1, there ? (int)there->AllocationType : -1));
	}
}

bool graphics_check_uwp(ID3D12Device *p_device, const char *p_where, const char *p_name) {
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
	const VeyrHost *host = OS_UWP::get_singleton()->get_host();
	VeyrMemory memory = {};
	host->memory(&memory);
	const String with = p_name && *p_name ? String(" (") + p_name + ")" : String();
	// First, so that it is kept whatever happens next.
	host->fatal(vformat("The system took the graphics card away while %s%s: reason %s, memory %d of %d MiB.", p_where, with, hex((uint32_t)reason), (int64_t)(memory.used >> 20), (int64_t)(memory.limit >> 20)).utf8().get_data());
	if (watched) {
		say_what_it_was_doing(p_device);
	}
	return true;
}

void graphics_gone_uwp() {
	if (!lost.exchange(true)) {
		OS_UWP::get_singleton()->get_host()->fatal("The system took the graphics card away while showing a picture (Compatibility renderer).");
	}
}

bool graphics_lost_uwp() {
	return lost;
}

bool graphics_wait_uwp(ID3D12Device *p_device, ID3D12Fence *p_fence, uint64_t p_value, void *p_event) {
	DWORD res = WaitForSingleObjectEx(p_event, 5000, FALSE);
	if (res == WAIT_TIMEOUT) {
		ERR_PRINT(vformat("The graphics card has not answered for 5 seconds: it is at %d of %d, state %s.", p_fence->GetCompletedValue(), p_value, hex((uint32_t)p_device->GetDeviceRemovedReason())));
		res = WaitForSingleObjectEx(p_event, INFINITE, FALSE);
		print_line("The graphics card has answered.");
	}
	return res == WAIT_OBJECT_0;
}
