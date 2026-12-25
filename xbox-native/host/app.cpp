// Veyrmarch.exe: the app around the engine. See ../README.md.

#include "host.h"

#include <algorithm>
#include <atomic>
#include <cmath>

#include <winrt/Windows.ApplicationModel.Activation.h>
#include <winrt/Windows.ApplicationModel.Core.h>
#include <winrt/Windows.ApplicationModel.h>
#include <winrt/Windows.Foundation.Collections.h>
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Globalization.h>
#include <winrt/Windows.Graphics.Display.Core.h>
#include <winrt/Windows.Graphics.Display.h>
#include <winrt/Windows.Storage.h>
#include <winrt/Windows.System.Display.h>
#include <winrt/Windows.System.Threading.h>
#include <winrt/Windows.System.h>
#include <winrt/Windows.UI.Core.h>
#include <winrt/Windows.UI.Input.h>
#include <winrt/Windows.UI.ViewManagement.h>

using namespace winrt;
using namespace winrt::Windows::ApplicationModel;
using namespace winrt::Windows::ApplicationModel::Activation;
using namespace winrt::Windows::ApplicationModel::Core;
using namespace winrt::Windows::Graphics::Display;
using namespace winrt::Windows::System;
using namespace winrt::Windows::UI::Core;
using namespace winrt::Windows::UI::ViewManagement;

extern "C" IMAGE_DOS_HEADER __ImageBase;

namespace paths {
std::wstring package, local, cache, temp;
}
com_ptr<::IUnknown> core_window;
std::wstring app_version;

static std::wstring app_locale, app_system, app_device, app_arguments;

// Small helpers.

uint64_t now_usec() {
	static const uint64_t start = [] {
		LARGE_INTEGER t;
		QueryPerformanceCounter(&t);
		return uint64_t(t.QuadPart);
	}();
	static const uint64_t rate = [] {
		LARGE_INTEGER f;
		QueryPerformanceFrequency(&f);
		return uint64_t(f.QuadPart);
	}();
	LARGE_INTEGER now;
	QueryPerformanceCounter(&now);
	const uint64_t ticks = uint64_t(now.QuadPart) - start;
	return ticks / rate * 1000000 + ticks % rate * 1000000 / rate;
}

std::wstring wide(std::string_view p_text) {
	std::wstring out(MultiByteToWideChar(CP_UTF8, 0, p_text.data(), int(p_text.size()), nullptr, 0), L'\0');
	MultiByteToWideChar(CP_UTF8, 0, p_text.data(), int(p_text.size()), out.data(), int(out.size()));
	return out;
}

std::string utf8(std::wstring_view p_text) {
	std::string out(WideCharToMultiByte(CP_UTF8, 0, p_text.data(), int(p_text.size()), nullptr, 0, nullptr, nullptr), '\0');
	WideCharToMultiByte(CP_UTF8, 0, p_text.data(), int(p_text.size()), out.data(), int(out.size()), nullptr, nullptr);
	return out;
}

std::string read_text(const std::wstring &p_path) {
	const HANDLE file = CreateFile2(p_path.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE, OPEN_EXISTING, nullptr);
	if (file == INVALID_HANDLE_VALUE) {
		return {};
	}
	LARGE_INTEGER size = {};
	GetFileSizeEx(file, &size);
	std::string out(size_t(size.QuadPart), '\0');
	DWORD read = 0;
	if (!ReadFile(file, out.data(), DWORD(out.size()), &read, nullptr)) {
		read = 0;
	}
	out.resize(read);
	CloseHandle(file);
	return out;
}

bool write_text(const std::wstring &p_path, std::string_view p_text) {
	const HANDLE file = CreateFile2(p_path.c_str(), GENERIC_WRITE, FILE_SHARE_READ, CREATE_ALWAYS, nullptr);
	if (file == INVALID_HANDLE_VALUE) {
		return false;
	}
	DWORD written = 0;
	const bool ok = WriteFile(file, p_text.data(), DWORD(p_text.size()), &written, nullptr) && written == p_text.size();
	CloseHandle(file);
	return ok;
}

bool exists(const std::wstring &p_path) {
	WIN32_FILE_ATTRIBUTE_DATA data;
	return GetFileAttributesExW(p_path.c_str(), GetFileExInfoStandard, &data);
}

// The lighter renderer is the ordinary one here: the full one lost the graphics card on a console while the title loaded.
static std::wstring full_file() { return paths::local + L"\\full-graphics.txt"; }

bool simple_graphics() {
	return !exists(full_file());
}

void set_simple_graphics(bool p_on) {
	if (p_on) {
		DeleteFileW(full_file().c_str());
	} else {
		write_text(full_file(), "Delete this file for the lighter renderer.\n");
	}
}

// Events: made on the window's thread, read by whoever has the screen.

static std::mutex events_mutex;
static std::deque<VeyrEvent> events;

void send(const VeyrEvent &p_event) {
	std::lock_guard lock(events_mutex);
	// Nobody reads while the engine loads. Movement may be dropped, the rest may not.
	if (events.size() > 4096 && p_event.kind == VEYR_EVENT_POINTER_MOVE) {
		return;
	}
	events.push_back(p_event);
}

bool next(VeyrEvent *r_event) {
	std::lock_guard lock(events_mutex);
	if (events.empty()) {
		return false;
	}
	*r_event = events.front();
	events.pop_front();
	return true;
}

static void send(int p_kind, int a = 0, int b = 0, int c = 0, int d = 0, float x = 0, float y = 0) {
	send(VeyrEvent{ p_kind, a, b, c, d, x, y, now_usec() });
}

// The display is read on the window's thread and kept for the others.

static std::mutex display_mutex;
static VeyrDisplay display_now = { 1920, 1080, 1920, 1080, 60.0f };

void read_display(VeyrDisplay *r_display) {
	std::lock_guard lock(display_mutex);
	*r_display = display_now;
}

static CoreDispatcher dispatcher{ nullptr };

template <typename F>
static void on_window_thread(F &&p_do) {
	if (dispatcher) {
		dispatcher.RunAsync(CoreDispatcherPriority::Normal, [p_do] {
			try {
				p_do();
			} catch (...) {
				journal::line("A call to the system failed: " + utf8(std::wstring_view(to_message())), true);
			}
		});
	}
}

// Suspending: the window's thread asks, the engine saves, and only then may the system freeze us.

static HANDLE suspend_done = nullptr; // Automatic reset.
static HANDLE in_use = nullptr; // Manual reset; set except while suspended.
static std::atomic<bool> engine_runs = false;

// What the engine may call. No exception may pass the border.

template <typename F>
static void safely(F &&p_do) noexcept {
	try {
		p_do();
	} catch (...) {
		try {
			journal::line("A call to the system failed: " + utf8(std::wstring_view(to_message())), true);
		} catch (...) {
		}
	}
}

static int32_t host_next_event(VeyrEvent *r_event) {
	return next(r_event);
}
static void host_display(VeyrDisplay *r_display) {
	read_display(r_display);
}
static void host_memory(VeyrMemory *r_memory) {
	safely([&] { machine::memory(r_memory); });
}
static int32_t host_pad_state(int32_t p_slot, VeyrPad *r_pad) {
	int32_t there = 0;
	safely([&] { there = pads::state(p_slot, r_pad); });
	return there;
}
static void host_pad_rumble(int32_t p_slot, float p_low, float p_high, float p_left, float p_right) {
	safely([&] { pads::rumble(p_slot, p_low, p_high, p_left, p_right); });
}
static void host_keep_awake(int32_t p_on) {
	safely([&] {
		on_window_thread([p_on] {
			static Windows::System::Display::DisplayRequest request;
			static bool on = false;
			if (on != (p_on != 0)) {
				on = p_on != 0;
				on ? request.RequestActive() : request.RequestRelease();
			}
		});
	});
}
static void host_show_cursor(int32_t p_on) {
	safely([&] {
		on_window_thread([p_on] {
			CoreWindow::GetForCurrentThread().PointerCursor(p_on ? CoreCursor(CoreCursorType::Arrow, 0) : nullptr);
		});
	});
}
static void host_open_address(const wchar_t *p_uri) {
	safely([&] {
		on_window_thread([uri = hstring(p_uri)] { Launcher::LaunchUriAsync(Windows::Foundation::Uri(uri)); });
	});
}
static void host_log(const char *p_text, int32_t p_is_error) {
	safely([&] { journal::line(p_text, p_is_error != 0); });
}
static void host_stage(const char *p_what) {
	safely([&] { journal::stage(p_what); });
}
static void host_running() {
	safely([&] {
		journal::line("Running.", false);
		journal::ok();
	});
}
static void host_fatal(const char *p_why) {
	safely([&] { journal::fatal(p_why); });
}
static void host_suspend_ready() {
	SetEvent(suspend_done);
}
static void host_wait_for_resume() {
	WaitForSingleObjectEx(in_use, INFINITE, FALSE);
}

// The engine's thread.

static bool wants_report() {
	if (exists(paths::local + L"\\show-report.txt")) { // For tests, and for a phone through the Device Portal.
		DeleteFileW((paths::local + L"\\show-report.txt").c_str());
		return true;
	}
	// View and Menu held while the app opens. A pad takes a moment to be there.
	for (int i = 0; i < 25; i++) {
		VeyrPad pad;
		if (pads::state(0, &pad)) {
			Sleep(50);
			const uint32_t both = VEYR_PAD_VIEW | VEYR_PAD_MENU;
			return (pads::held() & both) == both;
		}
		Sleep(16);
	}
	return false;
}

static Report report_of_last_start() {
	Report report;
	const journal::LastStart &last = journal::last;
	if (last.known && !last.ok) {
		report.title = "The last start did not finish";
		report.summary = "It stopped while " + (last.stage.empty() ? std::string("opening the app") : last.stage) + ". Your saves are not touched. Press A to try again.";
		if (!last.why.empty()) {
			report.details.push_back(last.why);
		}
		if (!last.crash.empty()) {
			report.details.push_back("It crashed. The details are for whoever repairs it:");
			size_t from = 0;
			for (int i = 0; i < 12 && from < last.crash.size(); i++) {
				const size_t to = last.crash.find('\n', from);
				report.details.push_back(last.crash.substr(from, to - from));
				if (to == std::string::npos) {
					break;
				}
				from = to + 1;
			}
		} else if (last.why.empty()) {
			report.details.push_back("It was closed without a crash report. When the console closes an app by itself, it is often out of memory.");
		}
		report.details.push_back("A photo of this page and of the Log page (Y) is all that is needed to find the cause.");
	} else {
		report.title = "Veyrmarch " + utf8(app_version);
		report.summary = "Everything is ready.";
		report.details.push_back("The last start worked.");
	}
	return report;
}

static void add_memory_advice(Report &r_report) {
	VeyrMemory memory = {};
	machine::memory(&memory);
	if (machine::device() != VEYR_DEVICE_PC && memory.limit < 3ull << 30) {
		r_report.details.insert(r_report.details.begin(), "This app is set to the type App, which gets little memory and less than half of the graphics card. In Dev Home choose Veyrmarch, View details, App type: Game, then start it again.");
	}
}

static int run_engine() {
	journal::stage("loading the game engine");
	const HMODULE module = LoadPackagedLibrary(VEYR_ENGINE_FILE, 0);
	if (!module) {
		const DWORD error = GetLastError();
		journal::fatal("The game engine could not be loaded (error " + std::to_string(error) + ").");
		for (const std::string &line : machine::missing_imports(paths::package + L"\\" VEYR_ENGINE_FILE)) {
			journal::line(line, true);
		}
		return -1;
	}
	journal::name_module(module, "engine");
	const auto engine_main = reinterpret_cast<VeyrEngineMain>(GetProcAddress(module, VEYR_ENGINE_ENTRY));
	if (!engine_main) {
		journal::fatal("The game engine in this package is another version than the app.");
		return -1;
	}
	app_arguments = wide(read_text(paths::local + L"\\engine-arguments.txt"));
	for (wchar_t &c : app_arguments) {
		c = c == L'\r' || c == L'\n' || c == L'\t' ? L' ' : c;
	}
	app_arguments = (simple_graphics() ? L"--rendering-method mobile " : L"--rendering-method forward_plus ") + app_arguments;

	static VeyrHost host = {};
	host.version = VEYR_HOST_VERSION;
	host.size = sizeof(VeyrHost);
	host.core_window = core_window.get();
	host.device = machine::device();
	host.package_folder = paths::package.c_str();
	host.local_folder = paths::local.c_str();
	host.cache_folder = paths::cache.c_str();
	host.temp_folder = paths::temp.c_str();
	host.app_version = app_version.c_str();
	host.system_version = app_system.c_str();
	host.locale = app_locale.c_str();
	host.device_name = app_device.c_str();
	host.arguments = app_arguments.c_str();
	host.next_event = host_next_event;
	host.display = host_display;
	host.memory = host_memory;
	host.pad_state = host_pad_state;
	host.pad_rumble = host_pad_rumble;
	host.keep_awake = host_keep_awake;
	host.show_cursor = host_show_cursor;
	host.open_address = host_open_address;
	host.log = host_log;
	host.stage = host_stage;
	host.running = host_running;
	host.fatal = host_fatal;
	host.suspend_ready = host_suspend_ready;
	host.wait_for_resume = host_wait_for_resume;

	engine_runs = true;
	const int code = engine_main(&host);
	engine_runs = false;
	SetEvent(suspend_done);
	journal::line("The engine ended with " + std::to_string(code) + ".", false);
	return code;
}

static DWORD WINAPI engine_thread(void *) {
	init_apartment(apartment_type::multi_threaded);
	try {
		if (wants_report() || (journal::last.known && !journal::last.ok)) {
			journal::stage("showing the report");
			Report report = report_of_last_start();
			if (journal::last.known && !journal::last.ok) {
				// The next start must not repeat this one: no stored shaders that may be the cause, and the lighter renderer.
				report.details.push_back(clear_shaders());
				if (!simple_graphics()) {
					set_simple_graphics(true);
					report.details.push_back("Simpler graphics is on again. X turns the full renderer back on.");
				}
			}
			add_memory_advice(report);
			journal::ok(); // Leaving from this page is not another failure.
			if (show_report(report) == Choice::CLOSE) {
				CoreApplication::Exit();
				return 0;
			}
			journal::again();
		}
		const int code = run_engine();
		if (code == 0 && journal::why().empty()) {
			journal::ok();
		} else {
			if (journal::why().empty()) {
				journal::fatal("The game engine stopped with number " + std::to_string(code) + ".");
			}
			Report report;
			report.title = "Veyrmarch could not start";
			report.summary = journal::why();
			for (const std::string &line : journal::tail(400)) {
				if (line.rfind("! ", 0) == 0 && report.details.size() < 14) {
					report.details.push_back(line.substr(2));
				}
			}
			add_memory_advice(report);
			report.can_start = false; // An engine starts once in a process.
			show_report(report);
		}
	} catch (...) {
		journal::fatal("The app failed: " + utf8(std::wstring_view(to_message())));
	}
	CoreApplication::Exit();
	return 0;
}

// The window.

struct App : implements<App, IFrameworkViewSource, IFrameworkView> {
	CoreWindow window{ nullptr };
	wchar_t high_surrogate = 0;

	IFrameworkView CreateView() { return *this; }
	void Load(const hstring &) {}
	void Uninitialize() {}

	void Initialize(const CoreApplicationView &p_view) {
		p_view.Activated([](auto &&, auto &&) { CoreWindow::GetForCurrentThread().Activate(); });
		CoreApplication::Suspending([](auto &&, const SuspendingEventArgs &p_args) {
			journal::line("Put aside.", false);
			journal::ok(); // The player left while it was loading: no failure.
			const SuspendingDeferral deferral = p_args.SuspendingOperation().GetDeferral();
			ResetEvent(in_use);
			ResetEvent(suspend_done);
			send(VEYR_EVENT_SUSPEND);
			if (!engine_runs) {
				deferral.Complete();
				return;
			}
			// The system waits about five seconds. The window's thread stays free meanwhile.
			Windows::System::Threading::ThreadPool::RunAsync([deferral](auto &&) {
				if (WaitForSingleObjectEx(suspend_done, 4000, FALSE) != WAIT_OBJECT_0) {
					journal::line("The game was not ready in time to be put aside.", true);
				}
				deferral.Complete();
			});
		});
		CoreApplication::Resuming([](auto &&, auto &&) {
			journal::line("In use again.", false);
			SetEvent(in_use);
			send(VEYR_EVENT_RESUME);
		});
	}

	int modifiers() const {
		const auto down = [this](VirtualKey p_key) { return (window.GetKeyState(p_key) & CoreVirtualKeyStates::Down) == CoreVirtualKeyStates::Down; };
		return (down(VirtualKey::Shift) ? VEYR_MOD_SHIFT : 0) | (down(VirtualKey::Control) ? VEYR_MOD_CTRL : 0) | (down(VirtualKey::Menu) ? VEYR_MOD_ALT : 0) | (down(VirtualKey::LeftWindows) || down(VirtualKey::RightWindows) ? VEYR_MOD_META : 0);
	}

	static int buttons(const Windows::UI::Input::PointerPointProperties &p) {
		return (p.IsLeftButtonPressed() ? VEYR_BUTTON_LEFT : 0) | (p.IsRightButtonPressed() ? VEYR_BUTTON_RIGHT : 0) | (p.IsMiddleButtonPressed() ? VEYR_BUTTON_MIDDLE : 0) | (p.IsXButton1Pressed() ? VEYR_BUTTON_X1 : 0) | (p.IsXButton2Pressed() ? VEYR_BUTTON_X2 : 0);
	}

	int buttons_held = 0;

	void pointer(const PointerEventArgs &p_args) {
		const auto point = p_args.CurrentPoint();
		const auto bounds = window.Bounds();
		const float x = point.Position().X / (std::max)(bounds.Width, 1.0f), y = point.Position().Y / (std::max)(bounds.Height, 1.0f);
		const int now = buttons(point.Properties());
		send(VEYR_EVENT_POINTER_MOVE, now, 0, 0, 0, x, y);
		// A second button while one is held comes as a move, so the change is taken from the state.
		for (int bit = 1; bit <= VEYR_BUTTON_X2; bit <<= 1) {
			if ((now ^ buttons_held) & bit) {
				send(VEYR_EVENT_POINTER_BUTTON, bit, now & bit ? 1 : 0, now, modifiers(), x, y);
			}
		}
		buttons_held = now;
	}

	void look_at_display() {
		VeyrDisplay d = {};
		const auto bounds = window.Bounds();
		const double scale = DisplayInformation::GetForCurrentView().RawPixelsPerViewPixel();
		d.window_width = int(std::lround(bounds.Width * scale));
		d.window_height = int(std::lround(bounds.Height * scale));
		d.screen_width = d.window_width;
		d.screen_height = d.window_height;
		d.refresh = 60;
		// Nothing on a PC.
		if (const auto hdmi = Windows::Graphics::Display::Core::HdmiDisplayInformation::GetForCurrentView()) {
			if (const auto mode = hdmi.GetCurrentDisplayMode()) {
				d.screen_width = int(mode.ResolutionWidthInRawPixels());
				d.screen_height = int(mode.ResolutionHeightInRawPixels());
				d.refresh = float(mode.RefreshRate());
			}
		}
		{
			std::lock_guard lock(display_mutex);
			display_now = d;
		}
		send(VEYR_EVENT_DISPLAY);
	}

	void SetWindow(const CoreWindow &p_window) {
		window = p_window;
		dispatcher = window.Dispatcher();
		core_window = window.as<::IUnknown>();
		window.PointerCursor(nullptr);

		// The whole picture: no border for old televisions, and no doubling of every pixel.
		ApplicationView::GetForCurrentView().SetDesiredBoundsMode(ApplicationViewBoundsMode::UseCoreWindow);
		ApplicationViewScaling::TrySetDisableLayoutScaling(true);

		dispatcher.AcceleratorKeyActivated([this](auto &&, const AcceleratorKeyEventArgs &p_args) {
			const int key = int(p_args.VirtualKey());
			if (key >= 0xC3 && key <= 0xDA) { // The pads, as keys. They are read as pads.
				p_args.Handled(true);
				return;
			}
			const auto type = p_args.EventType();
			const bool down = type == CoreAcceleratorKeyEventType::KeyDown || type == CoreAcceleratorKeyEventType::SystemKeyDown;
			if (!down && type != CoreAcceleratorKeyEventType::KeyUp && type != CoreAcceleratorKeyEventType::SystemKeyUp) {
				return;
			}
			const auto status = p_args.KeyStatus();
			const int flags = (down ? VEYR_KEY_DOWN : 0) | (down && status.WasKeyDown ? VEYR_KEY_REPEAT : 0) | (status.IsExtendedKey ? VEYR_KEY_EXTENDED : 0);
			send(VEYR_EVENT_KEY, key, int(status.ScanCode), flags, modifiers());
		});
		window.CharacterReceived([this](auto &&, const CharacterReceivedEventArgs &p_args) {
			uint32_t c = p_args.KeyCode();
			if ((c & 0xFFFFFC00) == 0xD800) {
				high_surrogate = wchar_t(c);
				return;
			}
			if ((c & 0xFFFFFC00) == 0xDC00) {
				if (!high_surrogate) {
					return;
				}
				c = 0x10000 + ((uint32_t(high_surrogate) - 0xD800) << 10) + (c - 0xDC00);
			}
			high_surrogate = 0;
			send(VEYR_EVENT_CHAR, int(c));
		});
		window.PointerMoved([this](auto &&, const PointerEventArgs &p_args) { pointer(p_args); });
		window.PointerPressed([this](auto &&, const PointerEventArgs &p_args) {
			window.SetPointerCapture();
			pointer(p_args);
		});
		window.PointerReleased([this](auto &&, const PointerEventArgs &p_args) {
			pointer(p_args);
			window.ReleasePointerCapture();
		});
		window.PointerWheelChanged([this](auto &&, const PointerEventArgs &p_args) {
			const auto point = p_args.CurrentPoint();
			const auto bounds = window.Bounds();
			const int turn = point.Properties().MouseWheelDelta();
			const bool sideways = point.Properties().IsHorizontalMouseWheel();
			send(VEYR_EVENT_WHEEL, sideways ? 0 : turn, sideways ? turn : 0, 0, modifiers(), point.Position().X / (std::max)(bounds.Width, 1.0f), point.Position().Y / (std::max)(bounds.Height, 1.0f));
		});
		window.Activated([](auto &&, const WindowActivatedEventArgs &p_args) {
			send(VEYR_EVENT_FOCUS, p_args.WindowActivationState() != CoreWindowActivationState::Deactivated);
		});
		window.VisibilityChanged([](auto &&, const VisibilityChangedEventArgs &p_args) { send(VEYR_EVENT_VISIBLE, p_args.Visible()); });
		window.SizeChanged([this](auto &&, auto &&) { look_at_display(); });
		window.Closed([](auto &&, auto &&) { send(VEYR_EVENT_CLOSE); });
		DisplayInformation::GetForCurrentView().DpiChanged([this](auto &&, auto &&) { look_at_display(); });
		if (const auto hdmi = Windows::Graphics::Display::Core::HdmiDisplayInformation::GetForCurrentView()) {
			hdmi.DisplayModesChanged([this](auto &&, auto &&) { look_at_display(); });
		}
		// Without this the B button closes the app.
		SystemNavigationManager::GetForCurrentView().BackRequested([](auto &&, const BackRequestedEventArgs &p_args) {
			p_args.Handled(true);
			send(VEYR_EVENT_BACK);
		});
	}

	void Run() {
		look_at_display();
		pads::start();
		const HANDLE thread = CreateThread(nullptr, 8 << 20, engine_thread, nullptr, STACK_SIZE_PARAM_IS_A_RESERVATION, nullptr);
		if (!thread) {
			journal::fatal("The engine's thread could not be made.");
			return;
		}
		SetThreadPriority(thread, THREAD_PRIORITY_ABOVE_NORMAL);
		CloseHandle(thread);
		window.Activate();
		dispatcher.ProcessEvents(CoreProcessEventsOption::ProcessUntilQuit);
	}
};

int __stdcall wWinMain(HINSTANCE, HINSTANCE, PWSTR, int) {
	init_apartment();
	now_usec();
	const auto data = Windows::Storage::ApplicationData::Current();
	paths::package = Package::Current().InstalledLocation().Path();
	paths::local = data.LocalFolder().Path();
	paths::cache = data.LocalCacheFolder().Path();
	paths::temp = data.TemporaryFolder().Path();
	const PackageVersion v = Package::Current().Id().Version();
	app_version = std::to_wstring(v.Major) + L"." + std::to_wstring(v.Minor) + L"." + std::to_wstring(v.Build) + L"." + std::to_wstring(v.Revision);
	journal::open(utf8(app_version));
	journal::watch_crashes();
	journal::name_module(reinterpret_cast<HMODULE>(&__ImageBase), "app");
	suspend_done = CreateEventExW(nullptr, nullptr, 0, EVENT_ALL_ACCESS);
	in_use = CreateEventExW(nullptr, nullptr, CREATE_EVENT_MANUAL_RESET | CREATE_EVENT_INITIAL_SET, EVENT_ALL_ACCESS);
	app_system = machine::system_version();
	app_device = machine::device_name();
	const auto languages = Windows::Globalization::ApplicationLanguages::Languages();
	app_locale = languages.Size() ? std::wstring(languages.GetAt(0)) : L"en-GB";
	journal::line("Veyrmarch " + utf8(app_version) + " on " + utf8(app_device) + ", system " + utf8(app_system) + ", " + utf8(app_locale), false);
	CoreApplication::Run(make<App>());
	return 0;
}
