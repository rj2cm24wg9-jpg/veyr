#include "host.h"

#include <atomic>
#include <cstdio>

namespace journal {

LastStart last;

static std::mutex mutex;
static std::deque<std::string> lines;
static HANDLE log_file = INVALID_HANDLE_VALUE;
static std::string version, current_stage = "opening the app", fatal_why;
static bool is_ok = false, is_left = false; // As in LastStart.
static std::atomic_flag crashed = ATOMIC_FLAG_INIT;
static const size_t KEPT = 400;

static std::wstring logs() { return paths::local + L"\\logs"; }

static void save() { // Mutex held.
	write_text(paths::local + L"\\last-start.txt", "version=" + version + "\nok=" + (is_ok ? "1" : "0") + "\nstage=" + current_stage + "\nwhy=" + fatal_why + "\nleft=" + (is_left ? "1" : "0") + "\n");
}

static std::vector<std::string> split(const std::string &p_text) {
	std::vector<std::string> out;
	size_t from = 0;
	while (from < p_text.size()) {
		size_t to = p_text.find('\n', from);
		if (to == std::string::npos) {
			to = p_text.size();
		}
		std::string part = p_text.substr(from, to - from);
		if (!part.empty() && part.back() == '\r') {
			part.pop_back();
		}
		if (!part.empty()) {
			out.push_back(part);
		}
		from = to + 1;
	}
	return out;
}

void open(const std::string &p_version) {
	std::lock_guard lock(mutex);
	version = p_version;
	CreateDirectoryW(logs().c_str(), nullptr);
	last = read_record(read_text(paths::local + L"\\last-start.txt"));
	last.crash = read_text(logs() + L"\\crash.txt");
	last.log = split(read_text(logs() + L"\\start.log"));
	MoveFileExW((logs() + L"\\crash.txt").c_str(), (logs() + L"\\crash-1.txt").c_str(), MOVEFILE_REPLACE_EXISTING);
	MoveFileExW((logs() + L"\\start.log").c_str(), (logs() + L"\\start-1.log").c_str(), MOVEFILE_REPLACE_EXISTING);
	log_file = CreateFile2((logs() + L"\\start.log").c_str(), GENERIC_WRITE, FILE_SHARE_READ, CREATE_ALWAYS, nullptr);
	save();
}

void line(std::string_view p_text, bool p_error) {
	std::string text = p_error ? "! " : "";
	text += p_text;
	while (!text.empty() && (text.back() == '\n' || text.back() == '\r')) {
		text.pop_back();
	}
	if (text.empty()) {
		return;
	}
	char time[32];
	snprintf(time, sizeof(time), "%9.3f  ", now_usec() / 1000000.0);
	std::lock_guard lock(mutex);
	lines.push_back(text);
	if (lines.size() > KEPT) {
		lines.pop_front();
	}
	if (log_file != INVALID_HANDLE_VALUE) {
		const std::string full = time + text + "\r\n";
		DWORD written = 0;
		WriteFile(log_file, full.data(), DWORD(full.size()), &written, nullptr);
	}
}

std::vector<std::string> tail(size_t p_lines) {
	std::lock_guard lock(mutex);
	const size_t from = lines.size() > p_lines ? lines.size() - p_lines : 0;
	return { lines.begin() + from, lines.end() };
}

void stage(const std::string &p_what) {
	line("-- " + p_what, false);
	std::lock_guard lock(mutex);
	current_stage = p_what;
	save();
}

void playing() {
	line("Running.", false);
	std::lock_guard lock(mutex);
	current_stage = STAGE_PLAYING;
	is_ok = fatal_why.empty() && !crashed.test();
	save();
}

void ok() {
	std::lock_guard lock(mutex);
	if (fatal_why.empty() && !crashed.test()) { // An app that has crashed is still told that it is put aside.
		is_ok = is_left = true;
		save();
	}
}

void back() {
	std::lock_guard lock(mutex);
	if (current_stage == STAGE_REPORT) {
		return; // Leaving from that page is no failure, also after a pause.
	}
	is_left = false;
	if (current_stage != STAGE_PLAYING) {
		is_ok = false; // It still has to come to its first pictures.
	}
	save();
}

void again() {
	std::lock_guard lock(mutex);
	is_ok = is_left = false;
	save();
}

void fatal(const std::string &p_why) {
	line("Cannot go on: " + p_why, true);
	std::lock_guard lock(mutex);
	if (!fatal_why.empty()) {
		return; // The first reason is the real one.
	}
	fatal_why = p_why;
	for (char &c : fatal_why) {
		if (c == '\n' || c == '\r') {
			c = ' ';
		}
	}
	is_ok = false;
	save();
}

std::string why() {
	std::lock_guard lock(mutex);
	return fatal_why;
}

// Crashes. Written with plain calls and memory set aside: the app is already broken here.

static struct {
	HMODULE module;
	const char *name;
} modules[8];
static std::atomic<int> module_count = 0;
static wchar_t crash_path[1024];
static char crash_text[16384];

void name_module(HMODULE p_module, const char *p_name) {
	const int i = module_count++;
	if (i < 8) {
		modules[i] = { p_module, p_name };
	}
}

// What a library of the system or of the graphics card calls itself. Read from its memory: whoever could be asked may be locked in a crash.
static const char *own_name(DWORD64 p_base) {
	__try {
		const auto *dos = reinterpret_cast<const IMAGE_DOS_HEADER *>(p_base);
		if (!p_base || dos->e_magic != IMAGE_DOS_SIGNATURE) {
			return "?";
		}
		const auto *headers = reinterpret_cast<const IMAGE_NT_HEADERS64 *>(p_base + dos->e_lfanew);
		const DWORD exports = headers->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_EXPORT].VirtualAddress;
		const char *name = exports ? reinterpret_cast<const char *>(p_base + reinterpret_cast<const IMAGE_EXPORT_DIRECTORY *>(p_base + exports)->Name) : "?";
		return *name ? name : "?";
	} __except (EXCEPTION_EXECUTE_HANDLER) {
		return "?";
	}
}

static LONG WINAPI on_crash(EXCEPTION_POINTERS *p_info) {
	if (crashed.test_and_set()) {
		return EXCEPTION_CONTINUE_SEARCH;
	}
	int at = 0;
	const auto put = [&at](const char *p_format, auto... p_args) {
		if (at < int(sizeof(crash_text)) - 200) {
			at += snprintf(crash_text + at, 200, p_format, p_args...);
		}
	};
	const EXCEPTION_RECORD *record = p_info->ExceptionRecord;
	put("code=%08lX\n", record->ExceptionCode);
	if (record->ExceptionCode == EXCEPTION_ACCESS_VIOLATION && record->NumberParameters >= 2) {
		put("%s address %016llX\n", record->ExceptionInformation[0] ? "wrote to" : "read from", (unsigned long long)record->ExceptionInformation[1]);
	}
	put("stage=%s\n", current_stage.c_str());
	CONTEXT context = *p_info->ContextRecord;
	for (int i = 0; i < 48 && context.Rip; i++) {
		DWORD64 base = 0;
		RUNTIME_FUNCTION *function = RtlLookupFunctionEntry(context.Rip, &base, nullptr);
		const char *name = own_name(base);
		for (int m = 0; m < module_count && m < 8; m++) {
			if (DWORD64(modules[m].module) == base) {
				name = modules[m].name;
			}
		}
		put("%.60s+%llX\n", name, (unsigned long long)(context.Rip - base));
		if (function) {
			void *data = nullptr;
			DWORD64 frame = 0;
			RtlVirtualUnwind(UNW_FLAG_NHANDLER, base, context.Rip, function, &context, &data, &frame, nullptr);
		} else {
			context.Rip = *reinterpret_cast<DWORD64 *>(context.Rsp);
			context.Rsp += 8;
			if (base == 0 && i > 0) {
				break;
			}
		}
	}
	HANDLE file = CreateFile2(crash_path, GENERIC_WRITE, 0, CREATE_ALWAYS, nullptr);
	if (file != INVALID_HANDLE_VALUE) {
		DWORD written = 0;
		WriteFile(file, crash_text, at, &written, nullptr);
		CloseHandle(file);
	}
	return EXCEPTION_CONTINUE_SEARCH;
}

void watch_crashes() {
	wcsncpy_s(crash_path, (logs() + L"\\crash.txt").c_str(), _TRUNCATE);
	SetUnhandledExceptionFilter(on_crash);
}

} // namespace journal
