#include "os_uwp.h"

#include "display_server_uwp.h"

#include "core/config/engine.h"
#include "core/config/project_settings.h"
#include "core/input/input.h"
#include "core/os/main_loop.h"
#include "core/templates/safe_refcount.h"
#include "drivers/windows/dir_access_windows.h"
#include "drivers/windows/file_access_windows.h"
#include "drivers/windows/ip_windows.h"
#include "drivers/windows/net_socket_winsock.h"
#include "drivers/windows/thread_windows.h"
#include "main/main.h"
#include "servers/audio/audio_server.h"
#include "servers/rendering/rendering_device.h"

#include <windows.h>

#include <bcrypt.h>

#ifndef CREATE_WAITABLE_TIMER_HIGH_RESOLUTION
#define CREATE_WAITABLE_TIMER_HIGH_RESOLUTION 0x00000002
#endif

static String from_wide(const wchar_t *p_text) {
	return p_text ? String::utf16((const char16_t *)p_text) : String();
}

static String from_path(const wchar_t *p_text) {
	return from_wide(p_text).replace_char('\\', '/');
}

// Sends every line to the host, which keeps the last ones for the report screen and writes start.log.
class HostLogger : public Logger {
	const VeyrHost *host = nullptr;

public:
	virtual void logv(const char *p_format, va_list p_list, bool p_err) override {
		if (!should_log(p_err)) {
			return;
		}
		char small_buffer[1024];
		va_list copy;
		va_copy(copy, p_list);
		int len = vsnprintf(small_buffer, sizeof(small_buffer), p_format, p_list);
		if (len >= 0 && len < (int)sizeof(small_buffer)) {
			host->log(small_buffer, p_err);
		} else if (len >= 0) {
			char *buffer = (char *)memalloc(len + 1);
			vsnprintf(buffer, len + 1, p_format, copy);
			host->log(buffer, p_err);
			memfree(buffer);
		}
		va_end(copy);
	}
	HostLogger(const VeyrHost *p_host) :
			host(p_host) {}
};

void OS_UWP::initialize() {
	host->stage("starting the engine");
#ifdef THREADS_ENABLED
	init_thread_win();
#endif
	FileAccess::make_default<FileAccessWindows>(FileAccess::ACCESS_RESOURCES);
	FileAccess::make_default<FileAccessWindows>(FileAccess::ACCESS_USERDATA);
	FileAccess::make_default<FileAccessWindows>(FileAccess::ACCESS_FILESYSTEM);
	DirAccess::make_default<DirAccessWindows>(DirAccess::ACCESS_RESOURCES);
	DirAccess::make_default<DirAccessWindows>(DirAccess::ACCESS_USERDATA);
	DirAccess::make_default<DirAccessWindows>(DirAccess::ACCESS_FILESYSTEM);
	NetSocketWinSock::make_default();
	IPWindows::make_default();
	FileAccessWindows::initialize();
}

void OS_UWP::initialize_joypads() {
	if (!joypad) {
		joypad = memnew(JoypadUWP(host));
	}
}

void OS_UWP::delete_main_loop() {
	if (main_loop) {
		memdelete(main_loop);
	}
	main_loop = nullptr;
}

void OS_UWP::finalize() {
	if (joypad) {
		joypad->stop_rumble();
		memdelete(joypad);
		joypad = nullptr;
	}
	delete_main_loop();
}

void OS_UWP::finalize_core() {
	FileAccessWindows::finalize();
	NetSocketWinSock::cleanup();
}

bool OS_UWP::_check_internal_feature_support(const String &p_feature) {
	return p_feature == "xbox" || p_feature == "console" || p_feature == "uwp";
}

extern SafeFlag d3d12_device_lost; // Set by our patch in drivers/d3d12.

void OS_UWP::run() {
	if (!main_loop) {
		return;
	}
	host->stage("opening the first screen");
	main_loop->initialize();
	int shown = 0;
	while (!close_wanted) {
		DisplayServer::get_singleton()->process_events();
		if (close_wanted || Main::iteration()) {
			break;
		}
		if (d3d12_device_lost.is_set()) { // Nothing can be drawn any more. Never count this as a start that worked.
			host->fatal("The graphics card stopped while the game was drawing. The log says why.");
			set_exit_code(EXIT_FAILURE);
			break;
		}
		// A few frames in, everything that can go wrong at the start has had its chance.
		if (shown < 10 && ++shown == 10) {
			host->running();
		}
	}
	if (close_wanted) {
		main_loop->notification(MainLoop::NOTIFICATION_APPLICATION_PAUSED); // Saves.
	}
	main_loop->finalize();
}

void OS_UWP::suspend(RenderingDevice *p_rendering_device) {
	if (joypad) {
		joypad->stop_rumble();
	}
	Input::get_singleton()->release_pressed_events();
	if (main_loop) {
		main_loop->notification(MainLoop::NOTIFICATION_APPLICATION_PAUSED); // The game saves here, before it returns.
	}
	if (GLOBAL_GET("rendering/rendering_device/pipeline_cache/enable")) {
		p_rendering_device->update_pipeline_cache(true); // Players put a game aside; they hardly ever close it.
	}
	host->suspend_ready();
	host->wait_for_resume();
	if (main_loop) {
		main_loop->notification(MainLoop::NOTIFICATION_APPLICATION_RESUMED);
	}
}

Error OS_UWP::get_entropy(uint8_t *r_buffer, int p_bytes) {
	NTSTATUS status = BCryptGenRandom(nullptr, r_buffer, p_bytes, BCRYPT_USE_SYSTEM_PREFERRED_RNG);
	ERR_FAIL_COND_V(status, FAILED);
	return OK;
}

void OS_UWP::alert(const String &p_alert, const String &p_title) {
	// Godot only alerts when it cannot go on; there is no message box on a console.
	host->fatal((p_title == "ALERT!" ? p_alert : p_title + ": " + p_alert).utf8().get_data());
}

int OS_UWP::get_process_id() const {
	return GetCurrentProcessId();
}

bool OS_UWP::has_environment(const String &p_var) const {
	return GetEnvironmentVariableW((LPCWSTR)p_var.utf16().get_data(), nullptr, 0) > 0;
}

String OS_UWP::get_environment(const String &p_var) const {
	const Char16String name = p_var.utf16();
	const DWORD size = GetEnvironmentVariableW((LPCWSTR)name.get_data(), nullptr, 0);
	if (size == 0) {
		return String();
	}
	Vector<char16_t> value;
	value.resize(size);
	GetEnvironmentVariableW((LPCWSTR)name.get_data(), (LPWSTR)value.ptrw(), size);
	return String::utf16(value.ptr());
}

void OS_UWP::set_environment(const String &p_var, const String &p_value) const {
	SetEnvironmentVariableW((LPCWSTR)p_var.utf16().get_data(), (LPCWSTR)p_value.utf16().get_data());
}

void OS_UWP::unset_environment(const String &p_var) const {
	SetEnvironmentVariableW((LPCWSTR)p_var.utf16().get_data(), nullptr);
}

String OS_UWP::get_version() const {
	return from_wide(host->system_version);
}

String OS_UWP::get_model_name() const {
	return from_wide(host->device_name);
}

String OS_UWP::get_locale() const {
	const String locale = from_wide(host->locale).replace_char('-', '_');
	return locale.is_empty() ? String("en") : locale;
}

Dictionary OS_UWP::get_memory_info() const {
	VeyrMemory memory = {};
	host->memory(&memory);
	Dictionary info;
	info["physical"] = (int64_t)memory.limit;
	info["free"] = (int64_t)(memory.limit - MIN(memory.used, memory.limit));
	info["available"] = info["free"];
	info["stack"] = -1;
	return info;
}

OS::DateTime OS_UWP::get_datetime(bool p_utc) const {
	SYSTEMTIME now;
	bool dst = false;
	if (p_utc) {
		GetSystemTime(&now);
	} else {
		GetLocalTime(&now);
		TIME_ZONE_INFORMATION zone;
		dst = GetTimeZoneInformation(&zone) == TIME_ZONE_ID_DAYLIGHT;
	}
	DateTime dt;
	dt.year = now.wYear;
	dt.month = Month(now.wMonth);
	dt.day = now.wDay;
	dt.weekday = Weekday(now.wDayOfWeek);
	dt.hour = now.wHour;
	dt.minute = now.wMinute;
	dt.second = now.wSecond;
	dt.dst = dst;
	return dt;
}

OS::TimeZoneInfo OS_UWP::get_time_zone_info() const {
	TIME_ZONE_INFORMATION zone;
	const bool daylight = GetTimeZoneInformation(&zone) == TIME_ZONE_ID_DAYLIGHT;
	TimeZoneInfo info;
	info.name = from_wide(daylight ? zone.DaylightName : zone.StandardName);
	info.bias = -(zone.Bias + (daylight ? zone.DaylightBias : zone.StandardBias)); // Windows counts the other way round.
	return info;
}

double OS_UWP::get_unix_time() const {
	FILETIME ft;
	GetSystemTimeAsFileTime(&ft);
	const uint64_t ticks = (uint64_t(ft.dwHighDateTime) << 32) | ft.dwLowDateTime;
	return double(ticks - 116444736000000000ULL) / 10000000.0;
}

void OS_UWP::delay_usec(uint32_t p_usec) const {
	// Sleep() is good to 15 ms at best here (no timeBeginPeriod in an app container); this timer to about half of one.
	struct Timer {
		HANDLE handle = CreateWaitableTimerExW(nullptr, nullptr, CREATE_WAITABLE_TIMER_HIGH_RESOLUTION, TIMER_ALL_ACCESS);
		~Timer() {
			if (handle) {
				CloseHandle(handle);
			}
		}
	};
	static thread_local Timer timer;
	if (timer.handle) {
		LARGE_INTEGER due;
		due.QuadPart = -int64_t(p_usec) * 10;
		if (SetWaitableTimerEx(timer.handle, &due, 0, nullptr, nullptr, nullptr, 0)) {
			WaitForSingleObjectEx(timer.handle, INFINITE, FALSE);
			return;
		}
	}
	Sleep(p_usec < 1000 ? 1 : p_usec / 1000);
}

uint64_t OS_UWP::get_ticks_usec() const {
	LARGE_INTEGER now;
	QueryPerformanceCounter(&now);
	const uint64_t ticks = now.QuadPart - ticks_start;
	const uint64_t seconds = ticks / ticks_per_second;
	return seconds * 1000000 + (ticks % ticks_per_second) * 1000000 / ticks_per_second;
}

String OS_UWP::get_executable_path() const {
	return from_path(host->package_folder) + "/Veyrmarch.exe"; // Beside it Godot finds Veyrmarch.pck.
}

String OS_UWP::get_data_path() const {
	return from_path(host->local_folder);
}

String OS_UWP::get_config_path() const {
	return from_path(host->local_folder);
}

String OS_UWP::get_cache_path() const {
	return from_path(host->cache_folder);
}

String OS_UWP::get_temp_path() const {
	return from_path(host->temp_folder);
}

String OS_UWP::get_user_data_dir(const String &p_user_dir) const {
	return from_path(host->local_folder); // The folder is this app's alone, so user:// is LocalState itself.
}

Error OS_UWP::shell_open(const String &p_uri) {
	host->open_address((const wchar_t *)p_uri.utf16().get_data());
	return OK;
}

OS_UWP::OS_UWP(const VeyrHost *p_host) :
		host(p_host) {
	LARGE_INTEGER value;
	QueryPerformanceFrequency(&value);
	ticks_per_second = value.QuadPart;
	QueryPerformanceCounter(&value);
	ticks_start = value.QuadPart;

#ifdef XAUDIO2_ENABLED
	AudioDriverManager::add_driver(&driver_xaudio2);
#endif
	DisplayServerUWP::register_uwp_driver();

	Vector<Logger *> loggers;
	loggers.push_back(memnew(HostLogger(host)));
	_set_logger(memnew(CompositeLogger(loggers)));
}

OS_UWP::~OS_UWP() {
}
