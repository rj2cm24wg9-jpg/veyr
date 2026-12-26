extends RefCounted
## Recordings sent for on another thread and given up before they came. The engine keeps each of them until somebody
## takes it, for as long as the game runs, and reports what is left as an error when it quits: so they are taken here.

static var _left: PackedStringArray = []


static func give_up(path: String) -> void:
	if path != "":
		_left.append(path)


## Every frame: takes what has come by now. To quit, `wait` for the rest.
static func tidy(wait := false) -> void:
	for i in range(_left.size() - 1, -1, -1):
		if wait or ResourceLoader.load_threaded_get_status(_left[i]) != ResourceLoader.THREAD_LOAD_IN_PROGRESS:
			ResourceLoader.load_threaded_get(_left[i])
			_left.remove_at(i)
