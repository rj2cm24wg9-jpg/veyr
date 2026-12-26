#pragma once

#include "drivers/egl/egl_manager.h"

struct IInspectable;
struct IUnknown;

// The older way to draw: OpenGL ES 3.0 by ANGLE, on Direct3D 11 at feature level 10.1. That is all an Xbox One offers an app.
class GLManagerUWP : public EGLManager {
	bool software = false;
	IInspectable *window = nullptr;

	virtual const char *_get_platform_extension_name() const override;
	virtual EGLenum _get_platform_extension_enum() const override;
	virtual EGLenum _get_platform_api_enum() const override;
	virtual Vector<EGLAttrib> _get_platform_display_attributes() const override;
	virtual Vector<EGLint> _get_platform_context_attribs() const override;

public:
	// A picture of this size, stretched over the whole window.
	Error start(IUnknown *p_core_window, int p_width, int p_height);
	// swap_buffers(), and false when the graphics card is gone.
	bool show();

	// p_software: Windows' own renderer instead of a graphics card, for test machines that have none.
	GLManagerUWP(bool p_software) :
			software(p_software) {}
	~GLManagerUWP();
};
