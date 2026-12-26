#include "host.h"

#include <d2d1_1.h>
#include <d3d11.h>
#include <dwrite.h>
#include <dxgi1_2.h>

#include <cstdio>
#include <filesystem>

using winrt::check_hresult;
using winrt::com_ptr;

// Painted Dusk: warm ink on a violet night.
static const D2D1_COLOR_F NIGHT = { 0.071f, 0.059f, 0.098f, 1 };
static const D2D1_COLOR_F PANEL = { 0.114f, 0.094f, 0.145f, 1 };
static const D2D1_COLOR_F BONE = { 0.92f, 0.88f, 0.79f, 1 };
static const D2D1_COLOR_F ASH = { 0.68f, 0.64f, 0.66f, 1 };
static const D2D1_COLOR_F GOLD = { 0.87f, 0.68f, 0.36f, 1 };

class Screen {
	com_ptr<IDXGISwapChain1> chain;
	com_ptr<ID2D1DeviceContext> context;
	com_ptr<IDWriteFactory> write;
	com_ptr<ID2D1SolidColorBrush> brush;

public:
	Screen() {
		com_ptr<ID3D11Device> device;
		HRESULT hr = E_FAIL;
		for (D3D_DRIVER_TYPE type : { D3D_DRIVER_TYPE_HARDWARE, D3D_DRIVER_TYPE_WARP }) {
			hr = D3D11CreateDevice(nullptr, type, nullptr, D3D11_CREATE_DEVICE_BGRA_SUPPORT, nullptr, 0, D3D11_SDK_VERSION, device.put(), nullptr, nullptr);
			if (SUCCEEDED(hr)) {
				break;
			}
		}
		check_hresult(hr);
		const auto dxgi = device.as<IDXGIDevice>();
		com_ptr<IDXGIAdapter> adapter;
		check_hresult(dxgi->GetAdapter(adapter.put()));
		com_ptr<IDXGIFactory2> factory;
		check_hresult(adapter->GetParent(IID_PPV_ARGS(factory.put())));
		DXGI_SWAP_CHAIN_DESC1 desc = {};
		desc.Width = 1920;
		desc.Height = 1080;
		desc.Format = DXGI_FORMAT_B8G8R8A8_UNORM;
		desc.SampleDesc.Count = 1;
		desc.BufferUsage = DXGI_USAGE_RENDER_TARGET_OUTPUT;
		desc.BufferCount = 2;
		desc.SwapEffect = DXGI_SWAP_EFFECT_FLIP_SEQUENTIAL;
		desc.Scaling = DXGI_SCALING_STRETCH;
		check_hresult(factory->CreateSwapChainForCoreWindow(device.get(), core_window.get(), &desc, nullptr, chain.put()));
		com_ptr<ID2D1Factory1> d2d;
		check_hresult(D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, __uuidof(ID2D1Factory1), nullptr, d2d.put_void()));
		com_ptr<ID2D1Device> d2d_device;
		check_hresult(d2d->CreateDevice(dxgi.get(), d2d_device.put()));
		check_hresult(d2d_device->CreateDeviceContext(D2D1_DEVICE_CONTEXT_OPTIONS_NONE, context.put()));
		check_hresult(context->CreateSolidColorBrush(BONE, brush.put()));
		check_hresult(DWriteCreateFactory(DWRITE_FACTORY_TYPE_SHARED, __uuidof(IDWriteFactory), reinterpret_cast<::IUnknown **>(write.put())));
	}

	void begin() {
		com_ptr<IDXGISurface> surface;
		check_hresult(chain->GetBuffer(0, IID_PPV_ARGS(surface.put())));
		D2D1_BITMAP_PROPERTIES1 properties = {};
		properties.pixelFormat = { DXGI_FORMAT_B8G8R8A8_UNORM, D2D1_ALPHA_MODE_IGNORE };
		properties.dpiX = properties.dpiY = 96;
		properties.bitmapOptions = D2D1_BITMAP_OPTIONS_TARGET | D2D1_BITMAP_OPTIONS_CANNOT_DRAW;
		com_ptr<ID2D1Bitmap1> target;
		check_hresult(context->CreateBitmapFromDxgiSurface(surface.get(), &properties, target.put()));
		context->SetTarget(target.get());
		context->BeginDraw();
		context->Clear(NIGHT);
	}

	void box(float x, float y, float w, float h, const D2D1_COLOR_F &p_color) {
		brush->SetColor(p_color);
		context->FillRectangle({ x, y, x + w, y + h }, brush.get());
	}

	float text(float x, float y, float w, float h, float p_size, const D2D1_COLOR_F &p_color, const std::string &p_text, bool p_strong = false) {
		com_ptr<IDWriteTextFormat> format;
		check_hresult(write->CreateTextFormat(L"Segoe UI", nullptr, p_strong ? DWRITE_FONT_WEIGHT_SEMI_BOLD : DWRITE_FONT_WEIGHT_NORMAL, DWRITE_FONT_STYLE_NORMAL, DWRITE_FONT_STRETCH_NORMAL, p_size, L"en-GB", format.put()));
		const std::wstring words = wide(p_text);
		com_ptr<IDWriteTextLayout> layout;
		check_hresult(write->CreateTextLayout(words.c_str(), UINT32(words.size()), format.get(), w, h, layout.put()));
		brush->SetColor(p_color);
		context->DrawTextLayout({ x, y }, layout.get(), brush.get(), D2D1_DRAW_TEXT_OPTIONS_CLIP);
		DWRITE_TEXT_METRICS metrics = {};
		layout->GetMetrics(&metrics);
		return metrics.height;
	}

	void end() {
		check_hresult(context->EndDraw());
		context->SetTarget(nullptr);
		check_hresult(chain->Present(1, 0));
	}
};

static std::string clear_shaders() {
	std::error_code error;
	uintmax_t count = 0;
	for (const std::wstring &folder : { paths::local + L"\\shader_cache", paths::cache + L"\\shader_cache", paths::local + L"\\vulkan" }) {
		const uintmax_t n = std::filesystem::remove_all(folder, error);
		count += error ? 0 : n;
	}
	return "Cleared " + std::to_string(count) + " stored shader files. The next start takes longer.";
}

Choice show_report(const Report &p_report) {
	Screen screen;

	std::vector<std::vector<std::string>> pages;
	pages.push_back(p_report.details);
	std::vector<std::string> about;
	VeyrMemory memory = {};
	machine::memory(&memory);
	VeyrDisplay display = {};
	read_display(&display);
	char text[256];
	about.push_back("Veyrmarch " + utf8(app_version) + " on " + utf8(machine::device_name()) + ", system " + utf8(machine::system_version()));
	snprintf(text, sizeof(text), "Memory: %.2f GB may be used, %.2f GB is.", memory.limit / 1073741824.0, memory.used / 1073741824.0);
	about.push_back(text);
	snprintf(text, sizeof(text), "Window %d x %d, television %d x %d at %.2f Hz", display.window_width, display.window_height, display.screen_width, display.screen_height, display.refresh);
	about.push_back(text);
	for (const std::string &line : machine::graphics()) {
		about.push_back(line);
	}
	pages.push_back(about);
	// Before a start the log of the last one, after a failed start its own.
	pages.push_back(p_report.can_start && !journal::last.log.empty() ? journal::last.log : journal::tail(200));
	journal::line("The report: " + p_report.title, false);
	for (const std::string &line : about) {
		journal::line(line, false);
	}
	const char *names[] = { "What happened", "This console", "Log" };

	size_t page = 0;
	std::string note;
	bool draw = true;
	uint32_t before = pads::held();
	while (true) {
		if (draw) {
			screen.begin();
			// Everything stays inside the part of the picture every television shows.
			const float left = 120, width = 1680;
			screen.box(0, 0, 1920, 8, GOLD);
			screen.text(left, 72, width, 80, 52, BONE, p_report.title, true);
			const float height = screen.text(left, 150, width, 200, 30, ASH, p_report.summary);
			const float top = 150 + height + 34;
			float x = left;
			for (size_t i = 0; i < pages.size(); i++) {
				screen.text(x, top, 320, 40, 26, i == page ? GOLD : ASH, names[i], i == page);
				x += 300;
			}
			const float panel = top + 48, bottom = 905;
			screen.box(left, panel, width, bottom - panel, PANEL);
			const std::vector<std::string> &lines = pages[page];
			const float size = page == 2 ? 19.0f : 26.0f;
			const size_t fits = size_t((bottom - panel - 40) / (size * 1.4f));
			const size_t from = page == 2 && lines.size() > fits ? lines.size() - fits : 0;
			float y = panel + 20;
			for (size_t i = from; i < lines.size() && y < bottom - size * 1.4f; i++) {
				y += screen.text(left + 28, y, width - 56, bottom - y - 8, size, lines[i].rfind("! ", 0) == 0 ? GOLD : BONE, lines[i]);
			}
			std::string keys = p_report.can_start ? "A  Start the game" : "A  Close";
			keys += simple_graphics() ? "      X  Simpler graphics: on" : "      X  Simpler graphics: off";
			keys += "      Y  Next page      Left stick press  Clear stored shaders";
			screen.text(left, 935, width, 40, 28, GOLD, keys, true);
			screen.text(left, 978, width, 40, 24, ASH, note);
			screen.end();
			draw = false;
		}
		Sleep(16);
		uint32_t pressed = 0;
		const uint32_t held = pads::held();
		pressed = held & ~before;
		before = held;
		VeyrEvent event;
		while (next(&event)) {
			if (event.kind == VEYR_EVENT_KEY && (event.c & VEYR_KEY_DOWN) && !(event.c & VEYR_KEY_REPEAT)) {
				switch (event.a) {
					case VK_RETURN:
						pressed |= VEYR_PAD_A;
						break;
					case 'X':
						pressed |= VEYR_PAD_X;
						break;
					case 'Y':
						pressed |= VEYR_PAD_Y;
						break;
				}
			} else if (event.kind == VEYR_EVENT_CLOSE) {
				return Choice::CLOSE;
			} else if (event.kind == VEYR_EVENT_VISIBLE || event.kind == VEYR_EVENT_DISPLAY || event.kind == VEYR_EVENT_RESUME) {
				draw = true;
			}
		}
		if (pressed & VEYR_PAD_A) {
			return p_report.can_start ? Choice::START : Choice::CLOSE;
		}
		if (pressed & VEYR_PAD_X) {
			set_simple_graphics(!simple_graphics());
			note = simple_graphics() ? "The next start uses the lighter renderer." : "The next start uses the full renderer.";
			draw = true;
		}
		if (pressed & VEYR_PAD_Y) {
			page = (page + 1) % pages.size();
			draw = true;
		}
		if (pressed & VEYR_PAD_LS) {
			note = clear_shaders();
			draw = true;
		}
	}
}
