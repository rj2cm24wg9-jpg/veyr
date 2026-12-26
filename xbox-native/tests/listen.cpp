// listen.exe <process name> <seconds to wait for it> <file>
// Attaches to the app as a debugger and keeps what it says there. Direct3D's debug layer has no other way to speak.
// cl /nologo /EHsc /std:c++17 listen.cpp advapi32.lib

#include <windows.h>

#include <tlhelp32.h>

#include <cstdio>
#include <cwchar>
#include <map>
#include <string>
#include <vector>

static DWORD find(const wchar_t *p_name) {
	const HANDLE all = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
	PROCESSENTRY32W entry = { sizeof(entry) };
	DWORD found = 0;
	for (BOOL more = Process32FirstW(all, &entry); more && !found; more = Process32NextW(all, &entry)) {
		if (_wcsicmp(entry.szExeFile, p_name) == 0) {
			found = entry.th32ProcessID;
		}
	}
	CloseHandle(all);
	return found;
}

static void allow_debugging() {
	HANDLE token = nullptr;
	if (OpenProcessToken(GetCurrentProcess(), TOKEN_ADJUST_PRIVILEGES, &token)) {
		TOKEN_PRIVILEGES want = { 1 };
		want.Privileges[0].Attributes = SE_PRIVILEGE_ENABLED;
		LookupPrivilegeValueW(nullptr, L"SeDebugPrivilege", &want.Privileges[0].Luid);
		AdjustTokenPrivileges(token, FALSE, &want, 0, nullptr, nullptr);
		CloseHandle(token);
	}
}

int wmain(int argc, wchar_t **argv) {
	if (argc < 4) {
		return 2;
	}
	allow_debugging();
	DWORD id = 0;
	const ULONGLONG until = GetTickCount64() + 1000ull * _wtoi(argv[2]);
	while (!(id = find(argv[1])) && GetTickCount64() < until) {
		Sleep(1);
	}
	if (!id || !DebugActiveProcess(id)) {
		wprintf(L"could not attach to %s (process %lu, error %lu)\n", argv[1], id, GetLastError());
		return 1;
	}
	DebugSetProcessKillOnExit(FALSE);
	wprintf(L"listening to process %lu\n", id);
	FILE *out = _wfopen(argv[3], L"wb");
	const HANDLE process = OpenProcess(PROCESS_VM_READ | PROCESS_QUERY_INFORMATION, FALSE, id);
	std::string text;
	std::map<std::string, int> kinds; // "[ CATEGORY ERROR #1: NAME ]" and how often.
	bool first_breakpoint = true;
	for (bool there = true; there;) {
		DEBUG_EVENT event = {};
		if (!WaitForDebugEvent(&event, INFINITE)) {
			break;
		}
		DWORD answer = DBG_CONTINUE;
		switch (event.dwDebugEventCode) {
			case OUTPUT_DEBUG_STRING_EVENT: {
				const OUTPUT_DEBUG_STRING_INFO &said = event.u.DebugString;
				std::vector<char> raw(size_t(said.nDebugStringLength) * (said.fUnicode ? 2 : 1) + 2);
				SIZE_T got = 0;
				ReadProcessMemory(process, said.lpDebugStringData, raw.data(), raw.size() - 2, &got);
				std::string line;
				if (said.fUnicode) {
					const wchar_t *w = reinterpret_cast<const wchar_t *>(raw.data());
					line.resize(size_t(WideCharToMultiByte(CP_UTF8, 0, w, -1, nullptr, 0, nullptr, nullptr)));
					WideCharToMultiByte(CP_UTF8, 0, w, -1, line.data(), int(line.size()), nullptr, nullptr);
					line = line.c_str();
				} else {
					line = raw.data();
				}
				if (line.find("D3D12") != std::string::npos || line.find("DXGI") != std::string::npos) {
					if (out) {
						fprintf(out, "[%lu] %s%s", event.dwThreadId, line.c_str(), !line.empty() && line.back() == '\n' ? "" : "\n");
						fflush(out);
					}
					const size_t at = line.rfind("[ ");
					kinds[at == std::string::npos ? line.substr(0, 160) : line.substr(at, 200)]++;
				}
			} break;
			case EXCEPTION_DEBUG_EVENT: {
				const DWORD code = event.u.Exception.ExceptionRecord.ExceptionCode;
				if (code == EXCEPTION_BREAKPOINT && first_breakpoint) {
					first_breakpoint = false; // The one from attaching.
				} else {
					answer = DBG_EXCEPTION_NOT_HANDLED;
					if (code != 0x406D1388 && code != 0xE06D7363 && event.u.Exception.dwFirstChance && out) { // Not thread names, not C++.
						fprintf(out, "[%lu] exception %08lX at %p\n", event.dwThreadId, code, event.u.Exception.ExceptionRecord.ExceptionAddress);
					}
				}
			} break;
			case CREATE_PROCESS_DEBUG_EVENT:
				if (event.u.CreateProcessInfo.hFile) {
					CloseHandle(event.u.CreateProcessInfo.hFile);
				}
				break;
			case LOAD_DLL_DEBUG_EVENT:
				if (event.u.LoadDll.hFile) {
					CloseHandle(event.u.LoadDll.hFile);
				}
				break;
			case EXIT_PROCESS_DEBUG_EVENT:
				there = false;
				break;
		}
		ContinueDebugEvent(event.dwProcessId, event.dwThreadId, answer);
	}
	if (out) {
		fclose(out);
	}
	puts("---- what Direct3D said, and how often");
	for (const auto &[kind, times] : kinds) {
		printf("%6d  %s\n", times, kind.c_str());
	}
	puts(kinds.empty() ? "nothing" : "---- end");
	return 0;
}
