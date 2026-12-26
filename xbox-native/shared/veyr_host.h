// The one border between the Xbox app and the game engine.
//
//   host/    Veyrmarch.exe: C++/WinRT, exceptions on. Owns the window, the system's events, the pads and the report screen.
//   engine/  veyrmarch_engine.dll: Godot with our platform layer, exceptions off. Owns the renderer, the sound and the game.
//
// Plain C types only: no WinRT and no Godot in this file. Text is zero ended; wchar_t is UTF-16, char is UTF-8.
//
// Threads
//   The window thread (host) handles the system's events the whole time and never waits for the engine, except inside
//   a suspend, for a few seconds at most. The engine runs on one thread of its own, made by the host with an 8 MB stack
//   and COM multithreaded. Functions marked [any] may be called from any thread, the others from the engine's thread only.
//   No function throws, and none may be called after veyr_engine_main has returned.
//
// Growing it
//   Only add at the end of a struct or an enum, raise VEYR_HOST_VERSION, and let the reader check `size`.

#pragma once

#include <stddef.h>
#include <stdint.h>

#define VEYR_HOST_VERSION 1u
#define VEYR_PADS 8
#define VEYR_ENGINE_FILE L"veyrmarch_engine.dll"
#define VEYR_ENGINE_ENTRY "veyr_engine_main"

#ifdef __cplusplus
extern "C" {
#endif

// What the machine is. Taken from GetGamingDeviceModelInformation; a PC is only for our own tests.
typedef enum VeyrDevice {
	VEYR_DEVICE_UNKNOWN = 0,
	VEYR_DEVICE_PC = 1,
	VEYR_DEVICE_XBOX_ONE = 2, // any of that family: not supported, the host says so
	VEYR_DEVICE_SERIES_S = 3,
	VEYR_DEVICE_SERIES_X = 4,
} VeyrDevice;

typedef enum VeyrEventKind {
	VEYR_EVENT_NONE = 0,
	VEYR_EVENT_KEY = 1, // a: Windows virtual key; b: scan code; c: VeyrKeyFlags; d: VeyrModifiers. Never a gamepad key.
	VEYR_EVENT_CHAR = 2, // a: one Unicode code point (surrogate pairs are already joined)
	VEYR_EVENT_POINTER_MOVE = 3, // x, y; a: VeyrButtons held
	VEYR_EVENT_POINTER_BUTTON = 4, // x, y; a: the one VeyrButtons bit that changed; b: 1 down, 0 up; c: buttons held now; d: VeyrModifiers
	VEYR_EVENT_WHEEL = 5, // x, y; a: up and down, 120 a notch, up is positive; b: sideways, right is positive; d: VeyrModifiers
	VEYR_EVENT_FOCUS = 6, // a: 1 the window has the input, 0 it lost it (the Xbox guide is open, for example)
	VEYR_EVENT_VISIBLE = 7, // a: 1 seen, 0 not
	VEYR_EVENT_DISPLAY = 8, // the window's size, the screen's mode or its rate changed: call display()
	VEYR_EVENT_BACK = 9, // the system's "back". The host has already marked it handled, so the app stays open.
	VEYR_EVENT_SUSPEND = 10, // save now, stop drawing, then call suspend_ready() and wait_for_resume()
	VEYR_EVENT_RESUME = 11, // after wait_for_resume() has returned
	VEYR_EVENT_PAD = 12, // a: slot 0..VEYR_PADS-1; b: 1 connected, 0 gone
	VEYR_EVENT_CLOSE = 13, // the system wants the app closed: save and return from veyr_engine_main
} VeyrEventKind;

typedef enum VeyrKeyFlags {
	VEYR_KEY_DOWN = 1,
	VEYR_KEY_REPEAT = 2,
	VEYR_KEY_EXTENDED = 4,
} VeyrKeyFlags;

typedef enum VeyrModifiers {
	VEYR_MOD_SHIFT = 1,
	VEYR_MOD_CTRL = 2,
	VEYR_MOD_ALT = 4,
	VEYR_MOD_META = 8,
} VeyrModifiers;

typedef enum VeyrButtons {
	VEYR_BUTTON_LEFT = 1,
	VEYR_BUTTON_RIGHT = 2,
	VEYR_BUTTON_MIDDLE = 4,
	VEYR_BUTTON_X1 = 8,
	VEYR_BUTTON_X2 = 16,
} VeyrButtons;

typedef struct VeyrEvent {
	int32_t kind; // VeyrEventKind
	int32_t a, b, c, d;
	float x, y; // a place in the window, 0..1 from its top left corner, whatever size the engine draws at
	uint64_t usec; // when it happened: the performance counter in microseconds
} VeyrEvent;

// The same bits as Windows.Gaming.Input.GamepadButtons.
typedef enum VeyrPadButtons {
	VEYR_PAD_MENU = 0x1,
	VEYR_PAD_VIEW = 0x2,
	VEYR_PAD_A = 0x4,
	VEYR_PAD_B = 0x8,
	VEYR_PAD_X = 0x10,
	VEYR_PAD_Y = 0x20,
	VEYR_PAD_UP = 0x40,
	VEYR_PAD_DOWN = 0x80,
	VEYR_PAD_LEFT = 0x100,
	VEYR_PAD_RIGHT = 0x200,
	VEYR_PAD_LB = 0x400,
	VEYR_PAD_RB = 0x800,
	VEYR_PAD_LS = 0x1000,
	VEYR_PAD_RS = 0x2000,
	VEYR_PAD_PADDLE1 = 0x4000,
	VEYR_PAD_PADDLE2 = 0x8000,
	VEYR_PAD_PADDLE3 = 0x10000,
	VEYR_PAD_PADDLE4 = 0x20000,
} VeyrPadButtons;

typedef struct VeyrPad {
	uint32_t buttons; // VeyrPadButtons
	float left_trigger, right_trigger; // 0..1
	float left_x, left_y, right_x, right_y; // -1..1, up and right are positive, no dead zone taken off
	uint64_t usec; // when the pad last changed
} VeyrPad;

typedef struct VeyrDisplay {
	int32_t window_width, window_height; // the window in real pixels (1920 x 1080 on a console whatever the television is)
	int32_t screen_width, screen_height; // the television's current mode; the window's size when it is not known
	float refresh; // in hertz; 60 when it is not known
} VeyrDisplay;

typedef struct VeyrMemory {
	uint64_t used; // what the system counts for this app, in bytes
	uint64_t limit; // where the system closes the app. About 5 GB as a Game, 1 GB as an App.
} VeyrMemory;

typedef struct VeyrHost {
	uint32_t version; // VEYR_HOST_VERSION of the host
	uint32_t size; // sizeof(VeyrHost) of the host

	void *core_window; // IUnknown* of the CoreWindow, for IDXGIFactory2::CreateSwapChainForCoreWindow. Alive to the end.
	int32_t device; // VeyrDevice

	// Alive to the end. Folders have no closing slash.
	const wchar_t *package_folder; // Veyrmarch.exe, Veyrmarch.pck: read only
	const wchar_t *local_folder; // LocalState: saves, settings and logs. Kept by updates, seen in the Device Portal's file explorer.
	const wchar_t *cache_folder; // LocalCache: what can be made again, such as compiled shaders
	const wchar_t *temp_folder;
	const wchar_t *app_version; // "0.2.0.14"
	const wchar_t *system_version; // "10.0.26100.1234"
	const wchar_t *locale; // "en-GB"
	const wchar_t *device_name; // "Xbox Series X"
	const wchar_t *arguments; // more engine arguments separated by spaces, from the report screen; empty as a rule

	// 1 and an event, or 0 when there are no more. Never waits.
	int32_t (*next_event)(VeyrEvent *r_event);
	void (*display)(VeyrDisplay *r_display); // [any]
	void (*memory)(VeyrMemory *r_memory); // [any]

	// 1 and the state, or 0 when nothing is connected in that slot. A pad keeps its slot until it is gone.
	int32_t (*pad_state)(int32_t p_slot, VeyrPad *r_pad); // [any]
	// Four motors, 0..1: heavy left, light right, and the two triggers. Stays until it is set again.
	void (*pad_rumble)(int32_t p_slot, float p_low, float p_high, float p_left_trigger, float p_right_trigger); // [any]

	void (*keep_awake)(int32_t p_on); // [any] no screen saver and no dimming while it is on
	void (*show_cursor)(int32_t p_on); // [any] the mouse pointer; hidden at the start
	void (*open_address)(const wchar_t *p_uri); // [any]

	// One line of the engine's log. The host keeps the last ones for the report screen and writes LocalState\logs\start.log.
	void (*log)(const char *p_text, int32_t p_is_error); // [any]
	// The next step of the start, in a few plain words ("making the renderer"). If the app dies here, the next start says so.
	void (*stage)(const char *p_what);
	// The first pictures have been shown: this start worked.
	void (*running)(void);
	// The game cannot go on, and why, in words for the player. Call it, let go of the swap chain, and return from
	// veyr_engine_main: the host then shows the report screen.
	void (*fatal)(const char *p_why); // [any]

	void (*suspend_ready)(void); // the save is on disk and the graphics card has nothing left to do
	void (*wait_for_resume)(void); // returns when the app is in use again
} VeyrHost;

// Exported by veyrmarch_engine.dll. Runs the whole game; returns 0 after an ordinary end.
typedef int32_t (*VeyrEngineMain)(const VeyrHost *p_host);

#ifdef __cplusplus
}
#endif
