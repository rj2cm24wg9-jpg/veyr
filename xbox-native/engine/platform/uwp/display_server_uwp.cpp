#include "display_server_uwp.h"

#include "gl_manager_uwp.h"
#include "os_uwp.h"
#include "picture_uwp.h"

#include <windows.h>

#include <dxgi1_6.h>

#include "core/config/project_settings.h"
#include "core/input/input.h"
#include "core/input/input_event.h"
#include "core/os/main_loop.h"
#include "drivers/d3d12/rendering_context_driver_d3d12.h"
#include "drivers/gles3/rasterizer_gles3.h"
#include "platform/windows/key_mapping_windows.h"
#include "servers/display/native_menu.h"
#include "servers/rendering/renderer_rd/renderer_compositor_rd.h"
#include "servers/rendering/rendering_device.h"
#include "servers/rendering/rendering_server.h"

static const uint64_t DOUBLE_CLICK_USEC = 500000;

static void set_modifiers(const Ref<InputEventWithModifiers> &p_event, int p_mods) {
	p_event->set_shift_pressed(p_mods & VEYR_MOD_SHIFT);
	p_event->set_ctrl_pressed(p_mods & VEYR_MOD_CTRL);
	p_event->set_alt_pressed(p_mods & VEYR_MOD_ALT);
	p_event->set_meta_pressed(p_mods & VEYR_MOD_META);
}

static BitField<MouseButtonMask> button_mask(int p_buttons) {
	BitField<MouseButtonMask> mask = MouseButtonMask::NONE;
	if (p_buttons & VEYR_BUTTON_LEFT) {
		mask.set_flag(MouseButtonMask::LEFT);
	}
	if (p_buttons & VEYR_BUTTON_RIGHT) {
		mask.set_flag(MouseButtonMask::RIGHT);
	}
	if (p_buttons & VEYR_BUTTON_MIDDLE) {
		mask.set_flag(MouseButtonMask::MIDDLE);
	}
	if (p_buttons & VEYR_BUTTON_X1) {
		mask.set_flag(MouseButtonMask::MB_XBUTTON1);
	}
	if (p_buttons & VEYR_BUTTON_X2) {
		mask.set_flag(MouseButtonMask::MB_XBUTTON2);
	}
	return mask;
}

// Input.

void DisplayServerUWP::_dispatch_input_events(const Ref<InputEvent> &p_event) {
	static_cast<DisplayServerUWP *>(DisplayServer::get_singleton())->_dispatch_input_event(p_event);
}

void DisplayServerUWP::_dispatch_input_event(const Ref<InputEvent> &p_event) {
	if (in_dispatch) {
		return;
	}
	in_dispatch = true;
	if (input_event_callback.is_valid()) {
		input_event_callback.call(p_event);
	}
	in_dispatch = false;
}

void DisplayServerUWP::_key(const VeyrEvent &p_event, char32_t p_unicode) {
	const bool extended = p_event.c & VEYR_KEY_EXTENDED;
	Key keycode = KeyMappingWindows::get_keysym(p_event.a);
	if (extended && p_event.a == VK_RETURN) {
		keycode = Key::KP_ENTER;
	}
	int mods = p_event.d;
	// A modifier is not its own modifier.
	mods &= keycode == Key::SHIFT ? ~VEYR_MOD_SHIFT : ~0;
	mods &= keycode == Key::CTRL ? ~VEYR_MOD_CTRL : ~0;
	mods &= keycode == Key::ALT ? ~VEYR_MOD_ALT : ~0;
	mods &= keycode == Key::META ? ~VEYR_MOD_META : ~0;

	Ref<InputEventKey> k;
	k.instantiate();
	k->set_window_id(DisplayServerEnums::MAIN_WINDOW_ID);
	k->set_pressed(p_event.c & VEYR_KEY_DOWN);
	k->set_echo(p_event.c & VEYR_KEY_REPEAT);
	k->set_keycode(keycode);
	k->set_key_label(keycode);
	k->set_physical_keycode(KeyMappingWindows::get_scansym(p_event.b, extended));
	k->set_location(KeyMappingWindows::get_location(p_event.b, extended));
	k->set_unicode(p_unicode);
	set_modifiers(k, mods);
	Input::get_singleton()->parse_input_event(k);
}

void DisplayServerUWP::_text(char32_t p_unicode) {
	// Text without a key, as an on-screen keyboard sends it.
	for (int i = 0; i < 2; i++) {
		Ref<InputEventKey> k;
		k.instantiate();
		k->set_window_id(DisplayServerEnums::MAIN_WINDOW_ID);
		k->set_pressed(i == 0);
		k->set_unicode(p_unicode);
		Input::get_singleton()->parse_input_event(k);
	}
}

Point2i DisplayServerUWP::_place(const VeyrEvent &p_event) const {
	return Point2i(Math::round(p_event.x * size.x), Math::round(p_event.y * size.y));
}

void DisplayServerUWP::_pointer_move(const VeyrEvent &p_event) {
	const Point2i place = _place(p_event);
	const Point2i relative = place - mouse_position;
	mouse_position = place;
	mouse_buttons = button_mask(p_event.a);
	if (relative == Point2i()) {
		return;
	}
	Ref<InputEventMouseMotion> m;
	m.instantiate();
	m->set_window_id(DisplayServerEnums::MAIN_WINDOW_ID);
	m->set_position(place);
	m->set_global_position(place);
	m->set_relative(relative);
	m->set_relative_screen_position(relative);
	Input::get_singleton()->set_mouse_position(place);
	m->set_velocity(Input::get_singleton()->get_last_mouse_velocity());
	m->set_screen_velocity(m->get_velocity());
	m->set_button_mask(mouse_buttons);
	Input::get_singleton()->parse_input_event(m);
}

void DisplayServerUWP::_pointer_button(const VeyrEvent &p_event) {
	MouseButton button = MouseButton::NONE;
	switch (p_event.a) {
		case VEYR_BUTTON_LEFT:
			button = MouseButton::LEFT;
			break;
		case VEYR_BUTTON_RIGHT:
			button = MouseButton::RIGHT;
			break;
		case VEYR_BUTTON_MIDDLE:
			button = MouseButton::MIDDLE;
			break;
		case VEYR_BUTTON_X1:
			button = MouseButton::MB_XBUTTON1;
			break;
		case VEYR_BUTTON_X2:
			button = MouseButton::MB_XBUTTON2;
			break;
		default:
			return;
	}
	mouse_position = _place(p_event);
	mouse_buttons = button_mask(p_event.c);
	Ref<InputEventMouseButton> b;
	b.instantiate();
	b->set_window_id(DisplayServerEnums::MAIN_WINDOW_ID);
	b->set_button_index(button);
	b->set_pressed(p_event.b != 0);
	b->set_position(mouse_position);
	b->set_global_position(mouse_position);
	b->set_button_mask(mouse_buttons);
	set_modifiers(b, p_event.d);
	if (p_event.b) {
		const bool twice = button == last_click && p_event.usec - last_click_usec < DOUBLE_CLICK_USEC;
		b->set_double_click(twice);
		last_click = twice ? MouseButton::NONE : button;
		last_click_usec = p_event.usec;
	}
	Input::get_singleton()->parse_input_event(b);
}

void DisplayServerUWP::_wheel(const VeyrEvent &p_event) {
	const int turn = p_event.a != 0 ? p_event.a : p_event.b;
	const MouseButton button = p_event.a != 0
			? (turn > 0 ? MouseButton::WHEEL_UP : MouseButton::WHEEL_DOWN)
			: (turn > 0 ? MouseButton::WHEEL_RIGHT : MouseButton::WHEEL_LEFT);
	for (int i = 0; i < 2; i++) {
		Ref<InputEventMouseButton> b;
		b.instantiate();
		b->set_window_id(DisplayServerEnums::MAIN_WINDOW_ID);
		b->set_button_index(button);
		b->set_pressed(i == 0);
		b->set_factor(Math::abs(turn) / 120.0f);
		b->set_position(_place(p_event));
		b->set_global_position(b->get_position());
		b->set_button_mask(mouse_buttons);
		set_modifiers(b, p_event.d);
		Input::get_singleton()->parse_input_event(b);
	}
}

void DisplayServerUWP::_send_window_event(DisplayServerEnums::WindowEvent p_event) {
	if (window_event_callback.is_valid()) {
		window_event_callback.call(int(p_event));
	}
}

void DisplayServerUWP::process_events() {
	OS_UWP *os = OS_UWP::get_singleton();
	VeyrEvent event = {};
	VeyrEvent key = {}; // Waits for its character, which follows it.
	while (host->next_event(&event)) {
		if (key.kind == VEYR_EVENT_KEY) {
			const bool same = event.kind == VEYR_EVENT_CHAR;
			_key(key, same && event.a >= 32 && event.a != 127 ? char32_t(event.a) : 0);
			key.kind = VEYR_EVENT_NONE;
			if (same) {
				continue;
			}
		}
		switch (event.kind) {
			case VEYR_EVENT_KEY: {
				if (event.c & VEYR_KEY_DOWN) {
					key = event;
				} else {
					_key(event, 0);
				}
			} break;
			case VEYR_EVENT_CHAR: {
				if (event.a >= 32 && event.a != 127) {
					_text(event.a);
				}
			} break;
			case VEYR_EVENT_POINTER_MOVE: {
				_pointer_move(event);
			} break;
			case VEYR_EVENT_POINTER_BUTTON: {
				_pointer_button(event);
			} break;
			case VEYR_EVENT_WHEEL: {
				_wheel(event);
			} break;
			case VEYR_EVENT_FOCUS: {
				if (focused == (event.a != 0)) {
					break;
				}
				focused = event.a != 0;
				if (!focused) {
					Input::get_singleton()->release_pressed_events();
				}
				_send_window_event(focused ? DisplayServerEnums::WINDOW_EVENT_FOCUS_IN : DisplayServerEnums::WINDOW_EVENT_FOCUS_OUT);
				if (os->get_main_loop()) {
					os->get_main_loop()->notification(focused ? MainLoop::NOTIFICATION_APPLICATION_FOCUS_IN : MainLoop::NOTIFICATION_APPLICATION_FOCUS_OUT);
				}
			} break;
			case VEYR_EVENT_VISIBLE: {
				visible = event.a != 0;
			} break;
			case VEYR_EVENT_DISPLAY: {
				_read_display(true);
			} break;
			case VEYR_EVENT_SUSPEND: {
				RenderingServer::get_singleton()->sync(); // Nothing of ours is on its way to the graphics card any more.
				os->suspend();
			} break;
			case VEYR_EVENT_CLOSE: {
				os->want_close();
			} break;
			default:
				break; // BACK: the B button already came as a button. PAD: the pads are read below.
		}
	}
	if (key.kind == VEYR_EVENT_KEY) {
		_key(key, 0);
	}

	if (os->get_joypad()) {
		os->get_joypad()->process();
	}
	Input::get_singleton()->flush_buffered_events();
}

// Mouse.

void DisplayServerUWP::_update_mouse_mode() {
	const DisplayServerEnums::MouseMode wanted = mouse_mode_override_enabled ? mouse_mode_override : mouse_mode_base;
	if (wanted == mouse_mode) {
		return;
	}
	mouse_mode = wanted;
	host->show_cursor(mouse_mode == DisplayServerEnums::MOUSE_MODE_VISIBLE || mouse_mode == DisplayServerEnums::MOUSE_MODE_CONFINED);
}

void DisplayServerUWP::mouse_set_mode(DisplayServerEnums::MouseMode p_mode) {
	mouse_mode_base = p_mode;
	_update_mouse_mode();
}

void DisplayServerUWP::mouse_set_mode_override(DisplayServerEnums::MouseMode p_mode) {
	mouse_mode_override = p_mode;
	_update_mouse_mode();
}

void DisplayServerUWP::mouse_set_mode_override_enabled(bool p_enabled) {
	mouse_mode_override_enabled = p_enabled;
	_update_mouse_mode();
}

// Screen and window.

bool DisplayServerUWP::has_feature(DisplayServerEnums::Feature p_feature) const {
	switch (p_feature) {
		case DisplayServerEnums::FEATURE_MOUSE:
		case DisplayServerEnums::FEATURE_KEEP_SCREEN_ON:
		case DisplayServerEnums::FEATURE_SWAP_BUFFERS:
			return true;
		default:
			return false;
	}
}

static Size2i asked_picture() { // --picture=1920x1080
	for (const String &word : OS::get_singleton()->get_cmdline_args()) {
		if (word.begins_with("--picture=")) {
			const String wanted = word.trim_prefix("--picture=");
			// A larger one takes the graphics card away on a console.
			return Size2i(wanted.get_slicec('x', 0).to_int(), wanted.get_slicec('x', 1).to_int()).min(Size2i(3840, 2160));
		}
	}
	return Size2i();
}

void DisplayServerUWP::_read_display(bool p_tell) {
	host->display(&display);
	if (gl_manager) {
		return; // Its picture keeps the size it was made with; the system stretches it.
	}
	const Picture picture = picture_for(VeyrDevice(host->device), { display.window_width, display.window_height }, { display.screen_width, display.screen_height });
	const Size2i asked = asked_picture();
	const Size2i now = asked.x > 0 && asked.y > 0 ? asked : Size2i(picture.width, picture.height);
	if (now == size) {
		return;
	}
	size = now;
	if (rendering_context) {
		rendering_context->window_set_size(DisplayServerEnums::MAIN_WINDOW_ID, size.x, size.y);
	}
	if (p_tell && rect_changed_callback.is_valid()) {
		rect_changed_callback.call(Rect2i(Point2i(), size));
	}
}

void DisplayServerUWP::screen_set_keep_on(bool p_enable) {
	keep_on = p_enable;
	host->keep_awake(p_enable);
}

Vector<DisplayServerEnums::WindowID> DisplayServerUWP::get_window_list() const {
	Vector<DisplayServerEnums::WindowID> list;
	list.push_back(DisplayServerEnums::MAIN_WINDOW_ID);
	return list;
}

void DisplayServerUWP::window_set_vsync_mode(DisplayServerEnums::VSyncMode p_vsync_mode, DisplayServerEnums::WindowID p_window) {
	if (rendering_context) {
		rendering_context->window_set_vsync_mode(p_window, p_vsync_mode);
	} else if (gl_manager) {
		gl_manager->set_use_vsync(p_vsync_mode != DisplayServerEnums::VSYNC_DISABLED);
	}
}

DisplayServerEnums::VSyncMode DisplayServerUWP::window_get_vsync_mode(DisplayServerEnums::WindowID p_window) const {
	if (gl_manager) {
		return gl_manager->is_using_vsync() ? DisplayServerEnums::VSYNC_ENABLED : DisplayServerEnums::VSYNC_DISABLED;
	}
	return rendering_context ? rendering_context->window_get_vsync_mode(p_window) : DisplayServerEnums::VSYNC_ENABLED;
}

// Start and end.

Vector<String> DisplayServerUWP::get_rendering_drivers_func() {
	Vector<String> drivers;
	drivers.push_back("d3d12");
	drivers.push_back("opengl3_angle");
	return drivers;
}

DisplayServer *DisplayServerUWP::create_func(const String &p_rendering_driver, DisplayServerEnums::WindowMode p_mode, DisplayServerEnums::VSyncMode p_vsync_mode, uint32_t p_flags, const Vector2i *p_position, const Vector2i &p_resolution, int p_screen, DisplayServerEnums::Context p_context, int64_t p_parent_window, Error &r_error) {
	DisplayServer *server = memnew(DisplayServerUWP(p_rendering_driver, p_vsync_mode, r_error));
	if (r_error != OK) {
		OS::get_singleton()->alert((p_rendering_driver == "d3d12" ? String("Direct3D 12") : String("Direct3D 11")) + " could not be started. The log says why.");
	}
	return server;
}

void DisplayServerUWP::register_uwp_driver() {
	register_create_function("uwp", create_func, get_rendering_drivers_func);
}

Error DisplayServerUWP::_start_d3d12(DisplayServerEnums::VSyncMode p_vsync_mode) {
	host->stage("starting Direct3D 12");
	rendering_context = memnew(RenderingContextDriverD3D12);
	Error err = rendering_context->initialize();
	if (err == OK) {
		RenderingContextDriverD3D12::WindowPlatformData wpd;
		wpd.window = static_cast<IUnknown *>(host->core_window);
		err = rendering_context->window_create(DisplayServerEnums::MAIN_WINDOW_ID, &wpd);
	}
	if (err != OK) {
		memdelete(rendering_context);
		rendering_context = nullptr;
		ERR_FAIL_V_MSG(err, "The Direct3D 12 context could not be made.");
	}
	rendering_context->window_set_size(DisplayServerEnums::MAIN_WINDOW_ID, size.x, size.y);
	rendering_context->window_set_vsync_mode(DisplayServerEnums::MAIN_WINDOW_ID, p_vsync_mode);

	host->stage("starting the graphics card");
	rendering_device = memnew(RenderingDevice);
	err = rendering_device->initialize(rendering_context, DisplayServerEnums::MAIN_WINDOW_ID);
	if (err != OK) {
		memdelete(rendering_device);
		rendering_device = nullptr;
		memdelete(rendering_context);
		rendering_context = nullptr;
		ERR_FAIL_V_MSG(err, "The Direct3D 12 device could not be made.");
	}
	host->stage("making the first picture");
	rendering_device->screen_create(DisplayServerEnums::MAIN_WINDOW_ID);
	RendererCompositorRD::make_current();
	return OK;
}

Error DisplayServerUWP::_start_compatibility(DisplayServerEnums::VSyncMode p_vsync_mode) {
	host->stage("starting Direct3D 11");
	Error err = ERR_CANT_CREATE;
	// Only a test machine may do without a graphics card: on a console the software renderer would be no game.
	for (int software = 0; err != OK && software <= (host->device == VEYR_DEVICE_PC ? 1 : 0); software++) {
		gl_manager = memnew(GLManagerUWP(software));
		err = gl_manager->start(static_cast<IUnknown *>(host->core_window), size.x, size.y);
		if (err != OK) {
			memdelete(gl_manager);
			gl_manager = nullptr;
		}
	}
	ERR_FAIL_COND_V_MSG(err != OK, err, "The Direct3D 11 device or its picture could not be made.");
	window_set_vsync_mode(p_vsync_mode);
	RasterizerGLES3::make_current(false);
	return OK;
}

void DisplayServerUWP::gl_window_make_current(DisplayServerEnums::WindowID p_window) {
	if (gl_manager) {
		gl_manager->window_make_current(p_window);
	}
}

void DisplayServerUWP::release_rendering_thread() {
	if (gl_manager) {
		gl_manager->release_current();
	}
}

void DisplayServerUWP::swap_buffers() {
	if (gl_manager && !gl_manager->show()) {
		graphics_gone_uwp();
	}
}

DisplayServerUWP::DisplayServerUWP(const String &p_rendering_driver, DisplayServerEnums::VSyncMode p_vsync_mode, Error &r_error) {
	host = OS_UWP::get_singleton()->get_host();
	r_error = ERR_UNAVAILABLE;

	KeyMappingWindows::initialize();
	native_menu = memnew(NativeMenu);
	_read_display(false);
	print_line(vformat("Window %d x %d, picture %d x %d, screen %d x %d at %f Hz.", display.window_width, display.window_height, size.x, size.y, display.screen_width, display.screen_height, display.refresh));

	const bool compatibility = p_rendering_driver == "opengl3_angle";
	ERR_FAIL_COND_MSG(!compatibility && p_rendering_driver != "d3d12", "There is no rendering driver " + p_rendering_driver + " here.");
	const Error err = compatibility ? _start_compatibility(p_vsync_mode) : _start_d3d12(p_vsync_mode);
	if (err != OK) {
		return;
	}

	screen_set_keep_on(GLOBAL_GET("display/window/energy_saving/keep_screen_on"));
	Input::get_singleton()->set_event_dispatch_function(_dispatch_input_events);
	host->stage("starting the renderer");
	r_error = OK;
}

DisplayServerUWP::~DisplayServerUWP() {
	host->keep_awake(0);
	if (rendering_device) {
		rendering_device->screen_free(DisplayServerEnums::MAIN_WINDOW_ID);
	}
	if (rendering_context) {
		rendering_context->window_destroy(DisplayServerEnums::MAIN_WINDOW_ID);
	}
	if (rendering_device) {
		memdelete(rendering_device);
	}
	if (rendering_context) {
		memdelete(rendering_context);
	}
	if (gl_manager) {
		memdelete(gl_manager);
	}
	if (native_menu) {
		memdelete(native_menu);
	}
}
