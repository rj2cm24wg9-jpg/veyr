#include "gl_manager_uwp.h"

#include <windows.h>

#include <EGL/eglext_angle.h>

#include <windows.foundation.collections.h>
#include <windows.foundation.h>
#include <wrl/client.h>
#include <wrl/wrappers/corewrappers.h>

using Microsoft::WRL::ComPtr;
using Microsoft::WRL::Wrappers::HStringReference;
namespace foundation = ABI::Windows::Foundation; // Not "using": it has an Error of its own.

const char *GLManagerUWP::_get_platform_extension_name() const {
	return "EGL_ANGLE_platform_angle";
}

EGLenum GLManagerUWP::_get_platform_extension_enum() const {
	return EGL_PLATFORM_ANGLE_ANGLE;
}

EGLenum GLManagerUWP::_get_platform_api_enum() const {
	return EGL_OPENGL_ES_API;
}

Vector<EGLAttrib> GLManagerUWP::_get_platform_display_attributes() const {
	// Never more than an Xbox One has, on any machine: so what the tests see is what the console does.
	return {
		EGL_PLATFORM_ANGLE_TYPE_ANGLE, EGL_PLATFORM_ANGLE_TYPE_D3D11_ANGLE,
		EGL_PLATFORM_ANGLE_MAX_VERSION_MAJOR_ANGLE, 10,
		EGL_PLATFORM_ANGLE_MAX_VERSION_MINOR_ANGLE, 1,
		EGL_PLATFORM_ANGLE_DEVICE_TYPE_ANGLE, software ? EGL_PLATFORM_ANGLE_DEVICE_TYPE_D3D_WARP_ANGLE : EGL_PLATFORM_ANGLE_DEVICE_TYPE_HARDWARE_ANGLE,
		EGL_NONE
	};
}

Vector<EGLint> GLManagerUWP::_get_platform_context_attribs() const {
	return { EGL_CONTEXT_CLIENT_VERSION, 3, EGL_NONE };
}

// ANGLE takes a window and the size of its picture together in one of these (angle_windowsstore.h).
static HRESULT window_with_size(IUnknown *p_core_window, int p_width, int p_height, IInspectable **r_window) {
	ComPtr<IInspectable> set, core_window, size;
	ComPtr<foundation::IPropertyValueStatics> values;
	ComPtr<foundation::Collections::IMap<HSTRING, IInspectable *>> map;
	boolean replaced;
	HRESULT res = RoActivateInstance(HStringReference(RuntimeClass_Windows_Foundation_Collections_PropertySet).Get(), &set);
	if (SUCCEEDED(res)) {
		res = RoGetActivationFactory(HStringReference(RuntimeClass_Windows_Foundation_PropertyValue).Get(), IID_PPV_ARGS(&values));
	}
	if (SUCCEEDED(res)) {
		res = values->CreateSize({ (float)p_width, (float)p_height }, &size);
	}
	if (SUCCEEDED(res)) {
		res = p_core_window->QueryInterface(IID_PPV_ARGS(&core_window));
	}
	if (SUCCEEDED(res)) {
		res = set.As(&map);
	}
	if (SUCCEEDED(res)) {
		res = map->Insert(HStringReference(L"EGLNativeWindowTypeProperty").Get(), core_window.Get(), &replaced);
	}
	if (SUCCEEDED(res)) {
		res = map->Insert(HStringReference(L"EGLRenderSurfaceSizeProperty").Get(), size.Get(), &replaced);
	}
	if (SUCCEEDED(res)) {
		*r_window = set.Detach();
	}
	return res;
}

Error GLManagerUWP::start(IUnknown *p_core_window, int p_width, int p_height) {
	Error err = initialize();
	if (err == OK) {
		err = open_display(nullptr);
	}
	if (err != OK) {
		return err;
	}
	const HRESULT res = window_with_size(p_core_window, p_width, p_height, &window);
	ERR_FAIL_COND_V_MSG(FAILED(res), ERR_CANT_CREATE, "The window could not be handed over, error 0x" + String::num_uint64((uint32_t)res, 16) + ".");
	err = window_create(DisplayServerEnums::MAIN_WINDOW_ID, nullptr, window, p_width, p_height);
	ERR_FAIL_COND_V_MSG(err != OK, err, "There is no picture in the window, error 0x" + String::num_uint64((uint32_t)eglGetError(), 16) + ".");
	return OK;
}

bool GLManagerUWP::show() {
	swap_buffers();
	return eglGetError() != EGL_CONTEXT_LOST;
}

GLManagerUWP::~GLManagerUWP() {
	release_current(); // Or the swap chain stays, and the report screen cannot have the window.
	if (window) {
		window_destroy(DisplayServerEnums::MAIN_WINDOW_ID);
		window->Release();
	}
}
