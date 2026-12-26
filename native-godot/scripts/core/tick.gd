extends Node
## Autoload. Shares thinking out over frames. A brain that needs ten thoughts a second says so once; the clock spreads
## all of them evenly and never spends more than `budget_us` in one frame. What moves on the screen still moves every frame.
##
##   Tick.add(self, 10.0)          # calls self.think(seconds since its last thought), about ten times a second
##   Tick.rate(self, 2.0)          # farther away now, so think less
##   Tick.drop(self)               # also done for you when the object is freed

var budget_us := 1500
## what the last frame spent, for the performance readout
var spent_us := 0
var late := 0

var _who: Array[Object] = []
var _gap: PackedFloat32Array = []
var _next: PackedFloat64Array = []
var _last: PackedFloat64Array = []
var _now := 0.0
var _at := 0
var _seed := 0


func add(brain: Object, hz: float) -> void:
	drop(brain)
	_who.append(brain)
	_gap.append(1.0 / hz)
	# start apart from each other, so a camp that wakes together does not think together
	_seed = (_seed * 5 + 3) % 16
	_next.append(_now + (_seed / 16.0) / hz)
	_last.append(_now)


func rate(brain: Object, hz: float) -> void:
	var i := _who.find(brain)
	if i >= 0:
		_gap[i] = 1.0 / hz
		_next[i] = minf(_next[i], _now + 1.0 / hz)


func drop(brain: Object) -> void:
	var i := _who.find(brain)
	if i >= 0:
		_remove(i)


func size() -> int:
	return _who.size()


func _physics_process(dt: float) -> void:
	_now += dt
	var start := Time.get_ticks_usec()
	late = 0
	var n := _who.size()
	var i := _at
	for k in n:
		if _who.is_empty():
			break
		i = (i + 1) % _who.size()
		if _next[i] > _now:
			continue
		if Time.get_ticks_usec() - start > budget_us:
			late += 1
			continue
		_at = i
		var brain := _who[i]
		if not is_instance_valid(brain):
			_remove(i)
			continue
		var since := _now - _last[i]
		_last[i] = _now
		_next[i] = _now + _gap[i]
		brain.call(&"think", since)
	spent_us = Time.get_ticks_usec() - start


func _remove(i: int) -> void:
	_who.remove_at(i)
	_gap.remove_at(i)
	_next.remove_at(i)
	_last.remove_at(i)
	if _at >= _who.size():
		_at = 0
