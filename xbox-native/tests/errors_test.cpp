#include "../host/errors.h"

#include <cstdio>

static int failed = 0;

static void check(const char *p_what, const std::vector<std::string> &p_got, const std::vector<std::string> &p_want) {
	const bool ok = p_got == p_want;
	printf("%s %s\n", ok ? "ok  " : "FAIL", p_what);
	failed += !ok;
}

int main() {
	const std::vector<std::string> log = {
		"    0.904  -- loading the game engine",
		"    3.895  ! ERROR: CreateResource failed with error 0x80004002.",
		"    3.895  !    at: RenderingDeviceDriverD3D12::texture_create (rendering_device_driver_d3d12.cpp:1557)",
		"    3.896  ! WARNING: All audio drivers failed, falling back to the dummy driver.",
		"    3.897  ! ERROR: CreateResource failed with error 0x80004002.",
		"    3.898  ! ERROR: Condition \"texture.rd_texture.is_null()\" is true.",
		"    4.423  -- loading the title screen",
	};
	const std::string first = "ERROR: CreateResource failed with error 0x80004002.";
	const std::string second = "ERROR: Condition \"texture.rd_texture.is_null()\" is true.";
	check("oldest first, each once, no warnings or places", errors_in(log, 4), { first, second });
	check("not the reason, which the report shows by itself", errors_in({ "! ERROR: a", "! Cannot go on: b", "! ERROR: c" }, 4), { "ERROR: a", "ERROR: c" });
	check("no more than asked for", errors_in(log, 1), { first });
	check("lines as kept in memory", errors_in({ "! ERROR: a", "Running." }, 4), { "ERROR: a" });
	check("a good start and odd lines", errors_in({ "", "   ", "12.5", "    1.0  Hello! World", "    1.0  Window 800 x 600" }, 4), {});
	return failed ? 1 : 0;
}
