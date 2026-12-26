#include "os_uwp.h"

#include "graphics_choice_uwp.h"
#include "preflight_uwp.h"

#include "main/main.h"

#include <windows.h>

#include <clocale>

static bool fits(const VeyrHost *p_host) {
	return p_host && p_host->version >= VEYR_HOST_VERSION && p_host->size >= sizeof(VeyrHost);
}

extern "C" __declspec(dllexport) int32_t veyr_engine_main(const VeyrHost *p_host) {
	if (!fits(p_host)) {
		return -1;
	}
	setlocale(LC_CTYPE, "");
	OS_UWP os(p_host);

	// The host's own arguments, for a start with simpler graphics.
	Vector<CharString> words;
	words.push_back(os.get_executable_path().utf8());
	Vector<String> asked = String::utf16((const char16_t *)p_host->arguments).split(" ", false);
	p_host->stage("choosing the renderer");
	String why = "asked for";
	const bool compatibility = asked.has("gl_compatibility") || needs_compatibility_uwp(why);
	// Straight to the host: the engine's own log does not write yet.
	p_host->log(vformat("Renderer: %s, %s.", compatibility ? "Compatibility" : "the full one or Mobile", why).utf8().get_data(), 0);
	if (compatibility) {
		// "Simpler graphics" asks for Mobile. This is simpler still, and the two do not go together.
		const int method = asked.find("--rendering-method");
		if (method >= 0) {
			asked.remove_at(method);
			if (method < asked.size()) {
				asked.remove_at(method);
			}
		}
		words.push_back("--rendering-method");
		words.push_back("gl_compatibility");
	}
	words.push_back("--rendering-driver");
	words.push_back(compatibility ? "opengl3_angle" : "d3d12");
	for (const String &word : asked) {
		words.push_back(word.utf8());
	}
	Vector<char *> argv;
	for (CharString &word : words) {
		argv.push_back(word.ptrw());
	}

	p_host->stage("reading the game's files");
	Error err = Main::setup(argv[0], argv.size() - 1, argv.ptrw() + 1);
	if (err != OK) {
		return err == ERR_HELP ? 0 : 2;
	}
	if (!preflight_uwp(p_host)) {
		Main::cleanup(true); // Lets go of the swap chain, so that the host can show why.
		return 2;
	}
	p_host->stage("loading the title screen");
	if (Main::start() == EXIT_SUCCESS) {
		os.run();
	} else {
		os.set_exit_code(EXIT_FAILURE);
	}
	Main::cleanup();
	return os.get_exit_code();
}
