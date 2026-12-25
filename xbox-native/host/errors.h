#pragma once

// Plain C++, so that tests/run.sh can try it anywhere.

#include <string>
#include <vector>

// The engine's errors in a log, oldest first: the first one is usually the cause and the rest its consequences.
// Lines are "! ERROR: ..." as kept in memory, or "    4.423  ! ERROR: ..." as read back from start.log.
inline std::vector<std::string> errors_in(const std::vector<std::string> &p_log, size_t p_most) {
	std::vector<std::string> out;
	for (const std::string &line : p_log) {
		size_t at = line.find_first_not_of(" 0123456789.");
		if (at == std::string::npos || line.compare(at, 2, "! ") != 0) {
			continue;
		}
		const std::string text = line.substr(at + 2);
		// Not where in the source it was, and not the reason in the end, which has a place of its own in the report.
		if (text.rfind("WARNING:", 0) == 0 || text.rfind(" ", 0) == 0 || text.rfind("Cannot go on:", 0) == 0) {
			continue;
		}
		bool known = false;
		for (const std::string &other : out) {
			known = known || other == text;
		}
		if (!known) {
			out.push_back(text);
		}
		if (out.size() >= p_most) {
			break;
		}
	}
	return out;
}
