#pragma once

// What a start leaves behind for the next one, and what the report screen says of it. Plain C++, so that tests/run.sh can try it anywhere.

#include "errors.h"

// The report screen: report.cpp.
struct Report {
	std::string title, summary;
	std::vector<std::string> details;
	bool can_start = true;
};

inline const char *const STAGE_PLAYING = "playing"; // From the first pictures on.
inline const char *const STAGE_REPORT = "showing the report";

struct LastStart {
	bool known = false;
	bool ok = true; // It showed its first pictures, or was put away before that.
	bool left = true; // It was put away or came to its end: nobody closed it from outside.
	std::string version, stage, why;
	std::string crash; // Text of crash.txt, when that start ended in a crash.
	std::vector<std::string> log; // Its last lines.
};

// The line "name=value" of last-start.txt; `p_missing` when there is none: earlier packages wrote fewer.
inline std::string record_value(const std::string &p_text, const std::string &p_name, const std::string &p_missing = {}) {
	size_t from = p_text.rfind(p_name + "=", 0) == 0 ? 0 : p_text.find("\n" + p_name + "=");
	if (from == std::string::npos) {
		return p_missing;
	}
	from = p_text.find('=', from) + 1;
	return p_text.substr(from, p_text.find_first_of("\r\n", from) - from);
}

inline LastStart read_record(const std::string &p_text) {
	LastStart last;
	if (p_text.empty()) {
		return last;
	}
	last.known = true;
	last.ok = record_value(p_text, "ok") == "1";
	last.left = record_value(p_text, "left", "1") == "1";
	last.version = record_value(p_text, "version");
	last.stage = record_value(p_text, "stage");
	last.why = record_value(p_text, "why");
	if (last.ok && last.stage == "opening the first screen" && record_value(p_text, "left", "-") == "-") {
		last.stage = STAGE_PLAYING; // Earlier packages had no stage for play.
	}
	return last;
}

// Whether the report comes up by itself. Never because of the report: whoever cannot see it must still get into the game.
inline bool went_wrong(const LastStart &p_last) {
	return p_last.stage != STAGE_REPORT && (!p_last.crash.empty() || (p_last.known && !p_last.ok));
}

inline Report report_of_last_start(const LastStart &p_last, const std::string &p_version) {
	Report report;
	if (p_last.crash.empty() && p_last.ok && p_last.left) {
		report.title = "Veyrmarch " + p_version;
		report.summary = "Everything is ready.";
		if (!p_last.known) {
			report.details.push_back("There is no record of an earlier start.");
		} else if (p_last.stage == STAGE_PLAYING) {
			report.details.push_back("The last start worked.");
		} else {
			report.details.push_back("The last start was left while " + p_last.stage + ".");
			if (p_last.stage == STAGE_REPORT) {
				report.details.push_back("If there was a crash before it, it is kept in logs\\crash-1.txt.");
			}
		}
		return report;
	}
	if (p_last.stage == STAGE_PLAYING) {
		report.title = "Veyrmarch closed while you played";
		report.summary = "What was saved last is still there. Press A to start the game; if it closes again, turn on simpler graphics with X.";
	} else {
		report.title = "The last start did not finish";
		report.summary = "It stopped while " + (p_last.stage.empty() ? std::string("opening the app") : p_last.stage) + ". Your saves are not touched. Press A to try again; if it stops at the same place, turn on simpler graphics with X.";
	}
	if (!p_last.version.empty() && p_last.version != p_version) { // What helped against it there need not here.
		report.summary = "That was version " + p_last.version + ", before this one was installed. What was saved last is still there. Press A to start " + p_version + ".";
	}
	if (!p_last.why.empty()) {
		report.details.push_back(p_last.why);
	}
	for (const std::string &error : errors_in(p_last.log, 4)) { // Before the crash: the crash is often only what they led to.
		report.details.push_back("! " + error);
	}
	if (!p_last.crash.empty()) {
		report.details.push_back("It crashed. The details are for whoever repairs it:");
		size_t from = 0;
		for (int i = 0; i < 12 && from < p_last.crash.size(); i++) {
			const size_t to = p_last.crash.find('\n', from);
			report.details.push_back(p_last.crash.substr(from, to - from));
			if (to == std::string::npos) {
				break;
			}
			from = to + 1;
		}
	} else if (p_last.why.empty()) {
		report.details.push_back("It was closed without a crash report. The console does that when memory runs out; ending it in Dev Home or cutting the power looks the same.");
	}
	report.details.push_back("A photo of this page and of the Log page (Y) is all that is needed to find the cause.");
	return report;
}
