#pragma once

#include "joypad_uwp.h"
#include "veyr_host.h"

#include "core/error/error_macros.h"
#include "core/io/logger.h"
#include "core/os/os.h"

#ifdef XAUDIO2_ENABLED
#include "drivers/xaudio2/audio_driver_xaudio2.h"
#endif

class RenderingDevice;

class OS_UWP : public OS {
	const VeyrHost *host = nullptr;
	MainLoop *main_loop = nullptr;
	JoypadUWP *joypad = nullptr;
	uint64_t ticks_start = 0;
	uint64_t ticks_per_second = 1;
	bool close_wanted = false;

#ifdef XAUDIO2_ENABLED
	AudioDriverXAudio2 driver_xaudio2;
#endif

protected:
	virtual void initialize() override;
	virtual void initialize_joypads() override;
	virtual void set_main_loop(MainLoop *p_main_loop) override { main_loop = p_main_loop; }
	virtual void delete_main_loop() override;
	virtual void finalize() override;
	virtual void finalize_core() override;
	virtual bool _check_internal_feature_support(const String &p_feature) override;

	virtual String get_stdin_string(int64_t p_buffer_size = 1024) override { return String(); }
	virtual PackedByteArray get_stdin_buffer(int64_t p_buffer_size = 1024) override { return PackedByteArray(); }

public:
	static OS_UWP *get_singleton() { return static_cast<OS_UWP *>(OS::get_singleton()); }
	const VeyrHost *get_host() const { return host; }
	JoypadUWP *get_joypad() const { return joypad; }
	void want_close() { close_wanted = true; }
	void suspend(RenderingDevice *p_rendering_device); // Returns when the app is in use again.
	void run();

	virtual Vector<String> get_video_adapter_driver_info() const override { return Vector<String>(); }
	virtual Error get_entropy(uint8_t *r_buffer, int p_bytes) override;
	virtual void alert(const String &p_alert, const String &p_title = "ALERT!") override;

	virtual Error execute(const String &p_path, const List<String> &p_arguments, String *r_pipe = nullptr, int *r_exitcode = nullptr, bool p_read_stderr = false, Mutex *p_pipe_mutex = nullptr, bool p_open_console = false) override { return ERR_UNAVAILABLE; }
	virtual Error create_process(const String &p_path, const List<String> &p_arguments, ProcessID *r_child_id = nullptr, bool p_open_console = false) override { return ERR_UNAVAILABLE; }
	virtual Error kill(const ProcessID &p_pid) override { return ERR_UNAVAILABLE; }
	virtual int get_process_id() const override;
	virtual bool is_process_running(const ProcessID &p_pid) const override { return false; }
	virtual int get_process_exit_code(const ProcessID &p_pid) const override { return -1; }

	virtual bool has_environment(const String &p_var) const override;
	virtual String get_environment(const String &p_var) const override;
	virtual void set_environment(const String &p_var, const String &p_value) const override;
	virtual void unset_environment(const String &p_var) const override;

	virtual String get_name() const override { return "UWP"; }
	virtual String get_distribution_name() const override { return "Xbox"; }
	virtual String get_version() const override;
	virtual String get_model_name() const override;
	virtual String get_locale() const override;
	virtual Dictionary get_memory_info() const override;
	virtual MainLoop *get_main_loop() const override { return main_loop; }

	virtual DateTime get_datetime(bool p_utc) const override;
	virtual TimeZoneInfo get_time_zone_info() const override;
	virtual double get_unix_time() const override;
	virtual void delay_usec(uint32_t p_usec) const override;
	virtual uint64_t get_ticks_usec() const override;

	virtual String get_executable_path() const override;
	virtual String get_data_path() const override;
	virtual String get_config_path() const override;
	virtual String get_cache_path() const override;
	virtual String get_temp_path() const override;
	virtual String get_user_data_dir(const String &p_user_dir) const override;
	virtual bool is_sandboxed() const override { return true; }
	virtual Error shell_open(const String &p_uri) override;

	OS_UWP(const VeyrHost *p_host);
	~OS_UWP();
};
