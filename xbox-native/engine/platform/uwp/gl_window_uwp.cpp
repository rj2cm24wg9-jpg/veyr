#include "gl_window_uwp.h"

// Nothing of the engine here: Windows' headers have names like Error of their own.
#include <windows.foundation.collections.h>
#include <windows.foundation.h>
#include <wrl/client.h>
#include <wrl/wrappers/corewrappers.h>

using Microsoft::WRL::ComPtr;
using Microsoft::WRL::Wrappers::HStringReference;
namespace foundation = ABI::Windows::Foundation;

HRESULT gl_window_uwp(IUnknown *p_core_window, int p_width, int p_height, IInspectable **r_window) {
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
