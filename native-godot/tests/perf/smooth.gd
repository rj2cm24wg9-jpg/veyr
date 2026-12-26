extends Suite
## What the tests of a smooth game share: how much this thread has worked, and a machine that is busy with something else.

const Plain := preload("res://tests/perf/plain_rock.gd")


## Milliseconds this thread has worked, whatever else the machine was doing meanwhile. Only Linux tells, and only up to
## when the thread last paused, so it does; elsewhere the clock has to do.
static func _worked() -> float:
	OS.delay_usec(1)
	var f := FileAccess.open("/proc/thread-self/schedstat", FileAccess.READ)
	return f.get_line().get_slice(" ", 0).to_int() / 1e6 if f else Time.get_ticks_usec() / 1e3


## Gives the threads that also shape rock and land something else to do for so many seconds, as loading does.
func _keep_busy(seconds := 1.6) -> Array[int]:
	var threads := maxi(1, int(OS.get_processor_count() * float(ProjectSettings.get_setting("threading/worker_pool/low_priority_thread_ratio"))))
	var tasks: Array[int] = []
	for i in threads * ceili(seconds / 0.4):
		tasks.append(WorkerThreadPool.add_task(func() -> void: OS.delay_msec(400), false, "something else"))
	return tasks


func _let_go(tasks: Array[int]) -> void:
	for t in tasks:
		WorkerThreadPool.wait_for_task_completion(t)
