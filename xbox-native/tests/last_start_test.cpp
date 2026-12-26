#include "../host/last_start.h"

#include <cstdio>

static int failed = 0;

static void check(const char *p_what, bool p_ok, const std::string &p_got = {}) {
	printf("%s %s%s%s\n", p_ok ? "ok  " : "FAIL", p_what, p_ok || p_got.empty() ? "" : ": ", p_ok ? "" : p_got.c_str());
	failed += !p_ok;
}

static bool has(const Report &p_report, const std::string &p_text) {
	for (const std::string &line : p_report.details) {
		if (line.find(p_text) != std::string::npos) {
			return true;
		}
	}
	return false;
}

static const std::string crash = "code=C0000005\nread from address 0000000000000010\nstage=playing\nengine+1A2B3C\n";

int main() {
	// In play it crashed. This is what 0.2.18.0 answered with "Everything is ready. The last start worked."
	LastStart last = read_record("version=0.2.41.0\nok=1\nstage=playing\nwhy=\nleft=0\n");
	last.crash = crash;
	last.log = { "    0.9  -- loading the game engine", "   20.1  Running.", "   95.0  ! ERROR: a" };
	Report report = report_of_last_start(last, "0.2.41.0");
	check("a crash in play opens the report by itself", went_wrong(last));
	check("and it says that it closed in play", report.title == "Veyrmarch closed while you played", report.title);
	check("with the crash and the errors before it", has(report, "code=C0000005") && has(report, "engine+1A2B3C") && has(report, "! ERROR: a"));
	check("and nothing of a start that worked", !has(report, "worked") && report.summary.find("ready") == std::string::npos, report.summary);
	check("and of no other version", report.summary.find("version") == std::string::npos, report.summary);

	// The same from a package that did not write down yet how it was left.
	last = read_record("version=0.2.18.0\nok=1\nstage=opening the first screen\nwhy=\n");
	last.crash = crash;
	report = report_of_last_start(last, "0.2.41.0");
	check("a crash of the package before opens it as well", went_wrong(last) && report.title == "Veyrmarch closed while you played", report.title);
	check("and it says that this is another version now", report.summary.find("That was version 0.2.18.0") == 0 && report.summary.find("start 0.2.41.0") != std::string::npos, report.summary);
	last.crash.clear();
	check("of a package before, nothing is said that it did not write", !went_wrong(last) && has(report_of_last_start(last, "0.2.41.0"), "The last start worked."));

	// The graphics card was lost in play: the app stopped and said why.
	last = read_record("version=0.2.41.0\nok=0\nstage=playing\nwhy=The system took the graphics card away while drawing\nleft=0\n");
	report = report_of_last_start(last, "0.2.41.0");
	check("a reason in play", went_wrong(last) && report.title == "Veyrmarch closed while you played" && has(report, "The system took the graphics card away"), report.title);
	check("and no word of a missing crash report", !has(report, "without a crash report"));

	// It never came to its first pictures.
	last = read_record("version=0.2.41.0\nok=0\nstage=loading the title screen\nwhy=\nleft=0\n");
	report = report_of_last_start(last, "0.2.41.0");
	check("a start that did not finish", went_wrong(last) && report.title == "The last start did not finish" && report.summary.find("while loading the title screen") != std::string::npos, report.title);
	check("and closed without a crash report", has(report, "without a crash report"));

	// Closed from outside in play. Tests and testers do that all the time, so the game starts; whoever asks is told.
	last = read_record("version=0.2.41.0\nok=1\nstage=playing\nwhy=\nleft=0\n");
	report = report_of_last_start(last, "0.2.41.0");
	check("closed from outside: the game starts", !went_wrong(last));
	check("but the report does not call it a good end", report.title == "Veyrmarch closed while you played" && has(report, "without a crash report") && !has(report, "worked"), report.title);

	// Put aside while it was loading, taken up again, and gone.
	last = read_record("version=0.2.41.0\nok=0\nstage=loading the title screen\nwhy=\nleft=0\n");
	check("gone while it was loading, after a pause", went_wrong(last) && report_of_last_start(last, "0.2.41.0").title == "The last start did not finish");
	last.crash = crash;
	check("a crash there opens it", went_wrong(last) && report_of_last_start(last, "0.2.41.0").title == "The last start did not finish");

	// A good end, and none at all.
	last = read_record("version=0.2.41.0\nok=1\nstage=playing\nwhy=\nleft=1\n");
	report = report_of_last_start(last, "0.2.42.0");
	check("put away as usual", !went_wrong(last) && report.title == "Veyrmarch 0.2.42.0" && report.details == std::vector<std::string>{ "The last start worked." }, report.title);
	last = read_record("version=0.2.41.0\nok=1\nstage=loading the title screen\nwhy=\nleft=1\n");
	report = report_of_last_start(last, "0.2.41.0");
	check("put away while it was loading: not called a start that worked", !went_wrong(last) && !has(report, "worked") && has(report, "left while loading the title screen"));
	last = read_record("version=0.2.41.0\nok=1\nstage=showing the report\nwhy=\nleft=1\n");
	report = report_of_last_start(last, "0.2.41.0");
	check("left from the report: says where the crash before it is", !went_wrong(last) && !has(report, "worked") && has(report, "crash-1.txt"));
	last = read_record("version=0.2.41.0\nok=1\nstage=opening the first screen\nwhy=\nleft=0\n");
	last.crash = crash;
	check("a crash at the first screen is not called play", report_of_last_start(last, "0.2.41.0").title == "The last start did not finish");
	last = read_record("version=0.2.18.0\nok=1\nstage=opening the first screen\nwhy=\n");
	check("in earlier packages it is", last.stage == STAGE_PLAYING);
	last = read_record("");
	report = report_of_last_start(last, "0.2.41.0");
	check("the first start of all", !went_wrong(last) && !last.known && !has(report, "worked"), report.details.empty() ? "" : report.details[0]);
	last.crash = crash;
	check("a crash whose record was lost", went_wrong(last) && has(report_of_last_start(last, "0.2.41.0"), "code=C0000005"));

	// The report itself must never stand between the player and the game.
	last = read_record("version=0.2.41.0\nok=0\nstage=showing the report\nwhy=The app failed: no screen\nleft=0\n");
	last.crash = crash;
	check("if the report itself failed, the game starts", !went_wrong(last));

	last = read_record("version=0.2.41.0\r\nok=1\r\nstage=playing\r\nwhy=a=b\r\nleft=1\r\n");
	check("other line ends, and a reason with an equals sign", last.ok && last.left && last.stage == "playing" && last.why == "a=b" && last.version == "0.2.41.0", last.why);
	return failed ? 1 : 0;
}
