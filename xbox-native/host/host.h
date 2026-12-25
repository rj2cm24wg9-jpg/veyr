#pragma once

// The parts of Veyrmarch.exe. Everything the engine sees goes through ../shared/veyr_host.h.

#include <windows.h>
#include <unknwn.h> // before winrt: it only knows the old interfaces if they came first

#include <deque>
#include <mutex>
#include <string>
#include <vector>

#include <winrt/base.h>

#include "../shared/veyr_host.h"

namespace paths {
extern std::wstring package, local, cache, temp;
}

uint64_t now_usec();
std::wstring wide(std::string_view p_text);
std::string utf8(std::wstring_view p_text);
std::string read_text(const std::wstring &p_path); // Empty when it is not there.
bool write_text(const std::wstring &p_path, std::string_view p_text);
bool exists(const std::wstring &p_path);

// journal.cpp: the log, how far this start came, and what the last one left behind.
namespace journal {
struct LastStart {
	bool known = false;
	bool ok = true;
	std::string version, stage, why;
	std::string crash; // Text of crash.txt, when that start ended in a crash.
	std::vector<std::string> log; // Its last lines.
};
extern LastStart last;

void open(const std::string &p_version); // Reads `last`, then starts a new record.
void line(std::string_view p_text, bool p_error);
std::vector<std::string> tail(size_t p_lines);
void stage(const std::string &p_what);
void again(); // The report has been read; from here on it counts again.
void ok(); // Started, or put away by the player: nothing went wrong.
void fatal(const std::string &p_why);
std::string why(); // What fatal() was told.
void watch_crashes(); // Writes logs\crash.txt when the app dies.
void name_module(HMODULE p_module, const char *p_name);
} // namespace journal

// pads.cpp
namespace pads {
void start();
bool state(int p_slot, VeyrPad *r_pad);
void rumble(int p_slot, float p_low, float p_high, float p_left, float p_right);
uint32_t held(); // The buttons held on any pad.
} // namespace pads

// machine.cpp: what this machine is and can do.
namespace machine {
VeyrDevice device();
std::wstring device_name();
std::wstring system_version();
void memory(VeyrMemory *r_memory);
std::vector<std::string> graphics(); // A line for each thing the renderer cares about. Makes a device: slow.
std::vector<std::string> missing_imports(const std::wstring &p_dll); // Why a DLL cannot be loaded.
} // namespace machine

// report.cpp: the screen that says what is wrong, for a television and a pad.
struct Report {
	std::string title, summary;
	std::vector<std::string> details;
	bool can_start = true;
};
enum class Choice { START, CLOSE };
Choice show_report(const Report &p_report);

// app.cpp
void send(const VeyrEvent &p_event);
bool next(VeyrEvent *r_event);
void read_display(VeyrDisplay *r_display);
extern winrt::com_ptr<::IUnknown> core_window;
extern std::wstring app_version;
bool simple_graphics();
void set_simple_graphics(bool p_on);
std::string clear_shaders(); // Says what it did.
