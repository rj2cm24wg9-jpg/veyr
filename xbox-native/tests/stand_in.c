// Windows' own Direct3D 12 with the manners of the Xbox's, as far as they are known (README.md, "What a console's driver does not forgive").
// Built as d3d12.dll and put in the package, it is found before the system's.
//   - It hands out a pipeline library when asked, and then the graphics card is gone.
//   - It offers no more than a Series S offers an app.
//   - LocalState\stand-in.txt: "stage loading the title screen" takes the card away at the first thing that is made in its memory while the
//     app does that, "second 20" twenty seconds after the first pipeline, and with "shader 10" its compiler crashes on every tenth shader,
//     with "compute" on every one that is for computing and not for drawing: such a one is what a console's has crashed on.
//     With "memory 64" the card stays, but for one second there is no memory for uploads of 64 KB or more. "crash playing" is a crash in the
//     driver itself, with the work for the next picture, while the app does that. "model 5.1" is an Xbox One: it knows no newer shaders.
// What it did is in LocalState\logs\stand-in.log.
#define CINTERFACE
#define COBJMACROS
#include <windows.h>

#include <initguid.h>

#include <d3d12.h>
#include <d3d12sdklayers.h>

#include <stdarg.h>
#include <stddef.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define ERROR_UNSUPPORTED ((HRESULT)0x887A0004L) // DXGI_ERROR_UNSUPPORTED

static void in_state(const char *p_name, char *r_path, size_t p_size) {
	char local[MAX_PATH] = "";
	GetEnvironmentVariableA("LOCALAPPDATA", local, sizeof(local)); // For an app that is its own folder, AC, next to LocalState.
	snprintf(r_path, p_size, "%s\\..\\LocalState\\%s", local, p_name);
}

static void say(const char *p_format, ...) {
	char text[400], path[2 * MAX_PATH];
	va_list args;
	va_start(args, p_format);
	const int length = vsnprintf(text, sizeof(text) - 2, p_format, args);
	va_end(args);
	strcat(text, "\n");
	OutputDebugStringA(text);
	in_state("logs\\stand-in.log", path, sizeof(path));
	const HANDLE file = CreateFileA(path, FILE_APPEND_DATA, FILE_SHARE_READ | FILE_SHARE_WRITE, NULL, OPEN_ALWAYS, 0, NULL);
	if (length > 0 && file != INVALID_HANDLE_VALUE) {
		DWORD written;
		WriteFile(file, text, (DWORD)strlen(text), &written, NULL);
		CloseHandle(file);
	}
}

static FARPROC real(const char *p_name) {
	static HMODULE library;
	if (!library) {
		char path[MAX_PATH + 16];
		GetSystemDirectoryA(path, MAX_PATH);
		strcat(path, "\\d3d12.dll");
		library = LoadLibraryExA(path, NULL, LOAD_WITH_ALTERED_SEARCH_PATH);
	}
	const FARPROC found = library ? GetProcAddress(library, p_name) : NULL;
	if (!found) {
		say("Windows' own Direct3D 12 has no %s, error %lu.", p_name, GetLastError());
	}
	return found;
}

// ---- the calls of a device or a queue are looked up in a table, and ours is a copy of that table with a few of our own in it

typedef ID3D12Device5Vtbl Calls; // The later interfaces only add to the end.
enum { COPIED = 128 };
struct Table {
	const void *theirs;
	void *mine[1 + COPIED]; // The first is what C++ keeps in front of such a table.
};
static struct Table *tables[8]; // The debug layer has its own.
static SRWLOCK tables_lock = SRWLOCK_INIT;

static LONG pipelines, lose_after_seconds, crash_each, refuse_from_kb;
static BOOL crash_on_compute;
static BOOL old_shaders;
static char lose_in_stage[64], crash_in_stage[64];

static ID3D12CommandQueue *queue; // The last one made.
static SRWLOCK handing_over = SRWLOCK_INIT; // Work to the queue.
static BOOL gone; // The graphics card.

static const void *table_of(void *p_object) {
	const char *mine = *(const char **)p_object;
	return ((const struct Table *)(mine - sizeof(void *) - offsetof(struct Table, mine)))->theirs;
}

static const Calls *theirs(void *p_device) {
	return table_of(p_device);
}

static BOOL is_device(REFIID p_id) {
	const IID *devices[] = { &IID_ID3D12Device, &IID_ID3D12Device1, &IID_ID3D12Device2, &IID_ID3D12Device3, &IID_ID3D12Device4, &IID_ID3D12Device5,
		&IID_ID3D12Device6, &IID_ID3D12Device7, &IID_ID3D12Device8, &IID_ID3D12Device9, &IID_ID3D12Device10 };
	for (size_t i = 0; i < sizeof(devices) / sizeof(devices[0]); i++) {
		if (IsEqualIID(p_id, devices[i])) {
			return TRUE;
		}
	}
	return FALSE;
}

static void take_away(ID3D12Device5 *p_device, const char *p_why) {
	ID3D12Device5 *device = NULL;
	if (FAILED(theirs(p_device)->QueryInterface(p_device, &IID_ID3D12Device5, (void **)&device))) {
		say("%s, but this Windows cannot take the graphics card away.", p_why);
		return;
	}
	// A real card stops there and then. This one is a program: what it had begun would go on, with memory that is given back meanwhile.
	AcquireSRWLockExclusive(&handing_over);
	ID3D12Fence *done = NULL;
	if (queue && SUCCEEDED(ID3D12Device5_CreateFence(device, 0, D3D12_FENCE_FLAG_NONE, &IID_ID3D12Fence, (void **)&done))) {
		ID3D12CommandQueue_Signal(queue, done, 1);
		ID3D12Fence_SetEventOnCompletion(done, 1, NULL);
		ID3D12Fence_Release(done);
	}
	ID3D12Device5_RemoveDevice(device);
	gone = TRUE;
	ReleaseSRWLockExclusive(&handing_over);
	say("%s: the graphics card is taken away, reason 0x%08lX.", p_why, (unsigned long)ID3D12Device5_GetDeviceRemovedReason(device));
	ID3D12Device5_Release(device);
}

static DWORD WINAPI lose_later(void *p_device) {
	Sleep(1000 * lose_after_seconds);
	take_away(p_device, "As ordered, after some seconds");
	ID3D12Device5_Release((ID3D12Device5 *)p_device);
	return 0;
}

static void count_pipeline(ID3D12Device5 *p_device, BOOL p_is_compute) {
	const LONG number = InterlockedIncrement(&pipelines);
	if ((crash_each && number % crash_each == 0) || (crash_on_compute && p_is_compute)) {
		*(volatile int *)NULL = 0;
	}
	if (number == 1 && lose_after_seconds > 0) {
		ID3D12Device5_AddRef(p_device);
		CloseHandle(CreateThread(NULL, 0, lose_later, p_device, 0, NULL));
	}
}

// The app writes down what it is doing (host/journal.cpp).
static BOOL app_is(const char *p_stage) {
	char path[2 * MAX_PATH], text[2000] = "";
	in_state("last-start.txt", path, sizeof(path));
	FILE *file = fopen(path, "r");
	if (file) {
		text[fread(text, 1, sizeof(text) - 1, file)] = 0;
		fclose(file);
	}
	const char *stage = strstr(text, "\nstage=");
	return stage && !strncmp(stage + 7, p_stage, strlen(p_stage));
}

static void look_at_stage(ID3D12Device5 *p_device) {
	if (!gone && *lose_in_stage && app_is(lose_in_stage)) {
		take_away(p_device, "As ordered, in this stage");
	}
}

// Only once the app draws: without its first buffers it could not even start.
static BOOL no_memory_for(const D3D12_RESOURCE_DESC *p_desc, D3D12_RESOURCE_STATES p_state) {
	static ULONGLONG since;
	const BOOL is_upload = p_state == D3D12_RESOURCE_STATE_GENERIC_READ; // Nothing else starts in this state.
	if (!refuse_from_kb || !pipelines || !is_upload || p_desc->Width < 1024ull * refuse_from_kb) {
		return FALSE;
	}
	if (!since) {
		since = GetTickCount64();
		say("As ordered, no memory for an upload of %llu bytes.", (unsigned long long)p_desc->Width);
	}
	return GetTickCount64() - since < 1000;
}

static void take_over(void *p_object, void (*p_change)(void *r_calls));
static void change_device(void *r_calls);
static void change_queue(void *r_calls);

static HRESULT STDMETHODCALLTYPE query_interface(ID3D12Device5 *p_this, REFIID p_id, void **r_object) {
	const HRESULT result = theirs(p_this)->QueryInterface(p_this, p_id, r_object);
	if (SUCCEEDED(result) && r_object && *r_object && is_device(p_id)) {
		take_over(*r_object, change_device);
	}
	return result;
}

static HRESULT STDMETHODCALLTYPE create_pipeline_library(ID3D12Device5 *p_this, const void *p_blob, SIZE_T p_size, REFIID p_id, void **r_library) {
	const HRESULT result = theirs(p_this)->CreatePipelineLibrary(p_this, p_blob, p_size, p_id, r_library);
	say("CreatePipelineLibrary answers 0x%08lX.", (unsigned long)result);
	take_away(p_this, "Somebody asked for a pipeline library");
	return result;
}

// A description of this kind is a row of parts, each with its type in front. Those that can stand before the shader for computing:
static BOOL is_compute(const D3D12_PIPELINE_STATE_STREAM_DESC *p_desc) {
	static const BYTE sizes[] = {
		[D3D12_PIPELINE_STATE_SUBOBJECT_TYPE_ROOT_SIGNATURE] = 16,
		[D3D12_PIPELINE_STATE_SUBOBJECT_TYPE_VS] = 24,
		[D3D12_PIPELINE_STATE_SUBOBJECT_TYPE_PS] = 24,
		[D3D12_PIPELINE_STATE_SUBOBJECT_TYPE_DS] = 24,
		[D3D12_PIPELINE_STATE_SUBOBJECT_TYPE_HS] = 24,
		[D3D12_PIPELINE_STATE_SUBOBJECT_TYPE_GS] = 24,
		[D3D12_PIPELINE_STATE_SUBOBJECT_TYPE_STREAM_OUTPUT] = 40,
		[D3D12_PIPELINE_STATE_SUBOBJECT_TYPE_INPUT_LAYOUT] = 24,
		[D3D12_PIPELINE_STATE_SUBOBJECT_TYPE_IB_STRIP_CUT_VALUE] = 8,
		[D3D12_PIPELINE_STATE_SUBOBJECT_TYPE_PRIMITIVE_TOPOLOGY] = 8,
		[D3D12_PIPELINE_STATE_SUBOBJECT_TYPE_NODE_MASK] = 8,
		[D3D12_PIPELINE_STATE_SUBOBJECT_TYPE_FLAGS] = 8,
	};
	const char *part = p_desc->pPipelineStateSubobjectStream, *end = part + p_desc->SizeInBytes;
	while (part < end) {
		const UINT type = *(const UINT *)part;
		if (type == D3D12_PIPELINE_STATE_SUBOBJECT_TYPE_CS) {
			return ((const D3D12_SHADER_BYTECODE *)(part + 8))->pShaderBytecode != NULL;
		}
		if (type >= sizeof(sizes) || !sizes[type]) {
			break;
		}
		part += sizes[type];
	}
	return FALSE;
}

static HRESULT STDMETHODCALLTYPE create_graphics(ID3D12Device5 *p_this, const D3D12_GRAPHICS_PIPELINE_STATE_DESC *p_desc, REFIID p_id, void **r_pipeline) {
	count_pipeline(p_this, FALSE);
	return theirs(p_this)->CreateGraphicsPipelineState(p_this, p_desc, p_id, r_pipeline);
}

static HRESULT STDMETHODCALLTYPE create_compute(ID3D12Device5 *p_this, const D3D12_COMPUTE_PIPELINE_STATE_DESC *p_desc, REFIID p_id, void **r_pipeline) {
	count_pipeline(p_this, TRUE);
	return theirs(p_this)->CreateComputePipelineState(p_this, p_desc, p_id, r_pipeline);
}

static HRESULT STDMETHODCALLTYPE create_state(ID3D12Device5 *p_this, const D3D12_PIPELINE_STATE_STREAM_DESC *p_desc, REFIID p_id, void **r_pipeline) {
	count_pipeline(p_this, is_compute(p_desc));
	return theirs(p_this)->CreatePipelineState(p_this, p_desc, p_id, r_pipeline);
}

static HRESULT STDMETHODCALLTYPE create_committed(ID3D12Device5 *p_this, const D3D12_HEAP_PROPERTIES *p_heap, D3D12_HEAP_FLAGS p_flags,
		const D3D12_RESOURCE_DESC *p_desc, D3D12_RESOURCE_STATES p_state, const D3D12_CLEAR_VALUE *p_clear, ID3D12ProtectedResourceSession *p_session,
		REFIID p_id, void **r_resource) {
	look_at_stage(p_this);
	if (no_memory_for(p_desc, p_state)) {
		return E_OUTOFMEMORY;
	}
	return theirs(p_this)->CreateCommittedResource1(p_this, p_heap, p_flags, p_desc, p_state, p_clear, p_session, p_id, r_resource);
}

static HRESULT STDMETHODCALLTYPE create_placed(ID3D12Device5 *p_this, ID3D12Heap *p_heap, UINT64 p_offset, const D3D12_RESOURCE_DESC *p_desc,
		D3D12_RESOURCE_STATES p_state, const D3D12_CLEAR_VALUE *p_clear, REFIID p_id, void **r_resource) {
	look_at_stage(p_this);
	if (no_memory_for(p_desc, p_state)) {
		return E_OUTOFMEMORY;
	}
	return theirs(p_this)->CreatePlacedResource(p_this, p_heap, p_offset, p_desc, p_state, p_clear, p_id, r_resource);
}

static HRESULT STDMETHODCALLTYPE create_queue(ID3D12Device5 *p_this, const D3D12_COMMAND_QUEUE_DESC *p_desc, REFIID p_id, void **r_queue) {
	static const char *types[] = { "drawing", "bundle", "compute", "copy" };
	const HRESULT result = theirs(p_this)->CreateCommandQueue(p_this, p_desc, p_id, r_queue);
	say("A %s queue is made, 0x%08lX.", p_desc && (unsigned)p_desc->Type < 4 ? types[p_desc->Type] : "?", (unsigned long)result);
	if (SUCCEEDED(result) && r_queue && *r_queue && IsEqualIID(p_id, &IID_ID3D12CommandQueue)) {
		take_over(*r_queue, change_queue);
		queue = *r_queue;
	}
	return result;
}

static void STDMETHODCALLTYPE execute(ID3D12CommandQueue *p_this, UINT p_count, ID3D12CommandList *const *p_lists) {
	static ULONGLONG looked;
	if (*crash_in_stage && GetTickCount64() - looked > 500) {
		looked = GetTickCount64();
		if (app_is(crash_in_stage)) {
			say("As ordered, a crash in this stage.");
			*(volatile int *)NULL = 0;
		}
	}
	AcquireSRWLockShared(&handing_over);
	// A card that is gone does nothing more. The software renderer would, with memory that the app gives back once it knows of the loss.
	if (!gone) {
		((const ID3D12CommandQueueVtbl *)table_of(p_this))->ExecuteCommandLists(p_this, p_count, p_lists);
	}
	ReleaseSRWLockShared(&handing_over);
}

// What a Series S answered in Developer Mode, app type Game. Only ever less than Windows offers.
static HRESULT STDMETHODCALLTYPE check_feature(ID3D12Device5 *p_this, D3D12_FEATURE p_feature, void *r_data, UINT p_size) {
	const HRESULT result = theirs(p_this)->CheckFeatureSupport(p_this, p_feature, r_data, p_size);
	if (FAILED(result)) {
		return result;
	}
	switch ((int)p_feature) {
		case D3D12_FEATURE_D3D12_OPTIONS: {
			D3D12_FEATURE_DATA_D3D12_OPTIONS *o = r_data;
			o->OutputMergerLogicOp = FALSE;
			if (o->TiledResourcesTier > D3D12_TILED_RESOURCES_TIER_1) {
				o->TiledResourcesTier = D3D12_TILED_RESOURCES_TIER_1;
			}
		} break;
		case D3D12_FEATURE_FEATURE_LEVELS: {
			D3D12_FEATURE_DATA_FEATURE_LEVELS *o = r_data;
			if (o->MaxSupportedFeatureLevel > D3D_FEATURE_LEVEL_11_0) {
				o->MaxSupportedFeatureLevel = D3D_FEATURE_LEVEL_11_0;
			}
		} break;
		case D3D12_FEATURE_SHADER_MODEL: {
			D3D12_FEATURE_DATA_SHADER_MODEL *o = r_data;
			if (old_shaders) {
				o->HighestShaderModel = D3D_SHADER_MODEL_5_1;
			} else if (o->HighestShaderModel > D3D_SHADER_MODEL_6_4) {
				o->HighestShaderModel = D3D_SHADER_MODEL_6_4;
			}
		} break;
		case D3D12_FEATURE_D3D12_OPTIONS3: {
			D3D12_FEATURE_DATA_D3D12_OPTIONS3 *o = r_data;
			o->CopyQueueTimestampQueriesSupported = FALSE;
			o->BarycentricsSupported = FALSE;
		} break;
		case D3D12_FEATURE_D3D12_OPTIONS4: {
			D3D12_FEATURE_DATA_D3D12_OPTIONS4 *o = r_data;
			o->Native16BitShaderOpsSupported = FALSE;
		} break;
		case D3D12_FEATURE_D3D12_OPTIONS5: // Render passes, ray tracing.
		case D3D12_FEATURE_D3D12_OPTIONS6: // Variable shading rates.
		case D3D12_FEATURE_D3D12_OPTIONS7: // Mesh shaders, sampler feedback.
			memset(r_data, 0, p_size);
			break;
		default:
			if ((int)p_feature >= 41) { // D3D12_OPTIONS12, with the enhanced barriers, and all that came later.
				memset(r_data, 0, p_size);
			}
			break;
	}
	return result;
}

static void change_device(void *r_calls) {
	Calls *mine = r_calls;
	mine->QueryInterface = query_interface;
	mine->CheckFeatureSupport = check_feature;
	mine->CreateCommandQueue = create_queue;
	mine->CreateGraphicsPipelineState = create_graphics;
	mine->CreateComputePipelineState = create_compute;
	mine->CreatePipelineState = create_state;
	mine->CreatePipelineLibrary = create_pipeline_library;
	mine->CreateCommittedResource1 = create_committed;
	mine->CreatePlacedResource = create_placed;
}

static void change_queue(void *r_calls) {
	((ID3D12CommandQueueVtbl *)r_calls)->ExecuteCommandLists = execute;
}

static void take_over(void *p_object, void (*p_change)(void *r_calls)) {
	const void **calls = p_object;
	AcquireSRWLockExclusive(&tables_lock);
	int i = 0;
	while (i < 8 && tables[i] && *calls != tables[i]->theirs && (void *)*calls != tables[i]->mine + 1) {
		i++;
	}
	if (i < 8 && !tables[i]) {
		struct Table *table = calloc(1, sizeof(struct Table));
		MEMORY_BASIC_INFORMATION there;
		VirtualQuery(*calls, &there, sizeof(there));
		size_t count = ((char *)there.BaseAddress + there.RegionSize - (char *)*calls) / sizeof(void *);
		count = count < COPIED ? count : COPIED;
		memcpy(table->mine, (void **)*calls - 1, (1 + count) * sizeof(void *));
		table->theirs = *calls;
		p_change(table->mine + 1);
		tables[i] = table;
	}
	if (i < 8 && *calls == tables[i]->theirs) {
		*calls = tables[i]->mine + 1;
	}
	ReleaseSRWLockExclusive(&tables_lock);
}

HRESULT WINAPI D3D12CreateDevice(IUnknown *p_adapter, D3D_FEATURE_LEVEL p_level, REFIID p_id, void **r_device) {
	if (p_level > D3D_FEATURE_LEVEL_11_0) {
		return ERROR_UNSUPPORTED;
	}
	const HRESULT result = ((PFN_D3D12_CREATE_DEVICE)real("D3D12CreateDevice"))(p_adapter, p_level, p_id, r_device);
	if (SUCCEEDED(result) && r_device && *r_device && is_device(p_id)) {
		char path[2 * MAX_PATH], order[64] = "";
		in_state("stand-in.txt", path, sizeof(path));
		FILE *file = fopen(path, "r");
		if (file) {
			(void)fgets(order, sizeof(order), file);
			fclose(file);
		}
		order[strcspn(order, "\r\n")] = 0;
		strcpy(lose_in_stage, strncmp(order, "stage ", 6) ? "" : order + 6);
		strcpy(crash_in_stage, strncmp(order, "crash ", 6) ? "" : order + 6);
		lose_after_seconds = strncmp(order, "second ", 7) ? 0 : atoi(order + 7);
		crash_each = strncmp(order, "shader ", 7) ? 0 : atoi(order + 7);
		refuse_from_kb = strncmp(order, "memory ", 7) ? 0 : atoi(order + 7);
		crash_on_compute = !strcmp(order, "compute");
		old_shaders = !strcmp(order, "model 5.1");
		take_over(*r_device, change_device);
		say("A device is made. Order: %s", *order ? order : "none");
		ID3D12InfoQueue *layer = NULL;
		if (SUCCEEDED(IUnknown_QueryInterface((IUnknown *)*r_device, &IID_ID3D12InfoQueue, (void **)&layer))) {
			// Through the layer itself, for the one who listens to it to know that he hears it.
			ID3D12InfoQueue_AddApplicationMessage(layer, D3D12_MESSAGE_SEVERITY_MESSAGE, "The stand-in tries whether the debug layer is heard.");
			ID3D12InfoQueue_Release(layer);
		}
	}
	return result;
}

// ---- the rest goes through as it is; none has more than eight arguments, and all of them fit a register

typedef HRESULT(WINAPI *Any)(void *, void *, void *, void *, void *, void *, void *, void *);
#define PASS_ON(m_name) \
	HRESULT WINAPI pass_##m_name(void *a, void *b, void *c, void *d, void *e, void *f, void *g, void *h) { \
		const Any call = (Any)real(#m_name); \
		return call ? call(a, b, c, d, e, f, g, h) : E_NOTIMPL; \
	}
PASS_ON(D3D12GetDebugInterface)
PASS_ON(D3D12CreateRootSignatureDeserializer)
PASS_ON(D3D12CreateVersionedRootSignatureDeserializer)
PASS_ON(D3D12EnableExperimentalFeatures)
PASS_ON(D3D12GetInterface)
PASS_ON(D3D12SerializeRootSignature)
PASS_ON(D3D12SerializeVersionedRootSignature)
// For the debug layer.
PASS_ON(D3D12CoreCreateLayeredDevice)
PASS_ON(D3D12CoreGetLayeredDeviceSize)
PASS_ON(D3D12CoreRegisterLayers)
