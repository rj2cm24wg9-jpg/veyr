extends Node
## Autoload. Things that come and go in a fight (sparks, arrows, numbers, foes) are made while loading and lent out, so
## play never waits for a node to be built or freed.
##
##   Spare.stock("arrow", Arrow.new, 24)          # while loading
##   var a := Spare.take("arrow") as Arrow        # null when all are out: the oldest comes back if `steal` was set
##   Spare.give(a)                                # or Spare.give_after(a, 1.5)

var _make: Dictionary = {}
var _free: Dictionary = {}
var _out: Dictionary = {}
var _steal: Dictionary = {}
var _due: Array[Array] = []


## The nodes live under this one and stay in the tree, hidden and asleep, so taking one costs next to nothing.
func stock(key: String, make: Callable, count: int, steal := true) -> void:
	_make[key] = make
	_steal[key] = steal
	if not _free.has(key):
		_free[key] = []
		_out[key] = []
	while _free[key].size() + _out[key].size() < count:
		var n: Node = make.call()
		n.set_meta(&"pool", key)
		add_child(n)
		_sleep(n)
		_free[key].append(n)


func take(key: String) -> Node:
	assert(_free.has(key), "Spare.stock(%s) first" % key)
	var n: Node
	if not _free[key].is_empty():
		n = _free[key].pop_back()
	elif _steal[key] and not _out[key].is_empty():
		n = _out[key].pop_front()
		_forget(n)
	else:
		return null
	_out[key].append(n)
	n.process_mode = Node.PROCESS_MODE_INHERIT
	if n is Node3D or n is CanvasItem:
		n.show()
	return n


func give(n: Node) -> void:
	var key: String = n.get_meta(&"pool", "")
	if key == "" or not _out[key].has(n):
		return
	_out[key].erase(n)
	_forget(n)
	_sleep(n)
	_free[key].append(n)


func give_after(n: Node, seconds: float) -> void:
	_due.append([n, seconds])


## Everything back at once: the zone is changing.
func recall() -> void:
	for key: String in _out:
		for n: Node in _out[key].duplicate():
			give(n)


func counts(key: String) -> Vector2i:
	return Vector2i(_free[key].size(), _out[key].size()) if _free.has(key) else Vector2i.ZERO


func _process(dt: float) -> void:
	for i in range(_due.size() - 1, -1, -1):
		_due[i][1] -= dt
		if _due[i][1] <= 0.0:
			var n: Node = _due[i][0]
			_due.remove_at(i)
			give(n)


func _forget(n: Node) -> void:
	for i in range(_due.size() - 1, -1, -1):
		if _due[i][0] == n:
			_due.remove_at(i)


func _sleep(n: Node) -> void:
	n.process_mode = Node.PROCESS_MODE_DISABLED
	if n is Node3D or n is CanvasItem:
		n.hide()
	if n.has_method(&"rest"):
		n.call(&"rest")
