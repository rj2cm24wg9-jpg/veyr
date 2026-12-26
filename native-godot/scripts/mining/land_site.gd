class_name LandSite
extends DeepSite
## The rock under a land, joined to the land's own stream. The stream draws the ground. Where a column of the ground is
## open, a cave's mouth or a hole somebody dug, it must leave that out and the rock's own surface is seen instead. The
## order never lets a hole be seen: first every chunk the ground passes through there is drawn, unseen; then the stream is
## asked to leave the column out; and in the frame it does, the rock's surface shows. It is given back when the stream
## itself no longer draws that square finely, for then the whole ground is there again.

signal replaced ## all of the rock is another now: a save's, a friend's, a new journey's

const BESIDE := [2, 1] ## chunks drawn round a hero on the grass by open ground: sideways, up and down
const DEEPER := 3 ## how many chunks under the ground a pit is drawn from afar

var land: CaveLand
var stream: LandStream
var apart := AABB() ## what stands in the land with rock of its own: the copper hill
var _columns: Dictionary[Vector2i, Array] = {} ## open columns the stream draws finely -> the chunks that must be drawn there
var _own: Dictionary[Vector3i, bool] = {} ## chunks drawn with the ground as theirs
var _left_out: Dictionary[Vector2i, bool] = {} ## columns the stream was asked to leave out
var _seen: Dictionary[Vector2i, bool] = {} ## and has
var _plan: Array[Vector3i] = []
var _keep: Dictionary[Vector3i, bool] = {}
var _grow: Array[Vector3i] = []
var _below := false
var _stale := true
var _broken := 0
var _beside: Array[Vector3i] = []


func _init(p_field: LandField, p_stream: LandStream) -> void:
	super(p_field)
	land = p_field.land
	stream = p_stream
	stream.settled.connect(_on_settled)
	stream.redrawn.connect(_on_redrawn)
	_beside = _offsets(BESIDE[0], BESIDE[1])


func of_land() -> LandField:
	return field


func use(p_field: DeepField) -> void:
	_give_back(_left_out.keys())
	super(p_field)
	land = (p_field as LandField).land
	_own.clear()
	_columns.clear()
	_keep.clear()
	_plan.clear()
	_grow.clear()
	_broken = 0
	_stale = true
	replaced.emit()


func to_data() -> Dictionary:
	return field.to_data()


## Becomes the land of a save. A journey that has none gets one nobody has touched. False if it could not be laid: then it
## is whole.
func from_data(d: Dictionary) -> bool:
	var f := of_land()
	var good := true
	if not d.is_empty():
		good = f.from_data(d)
	elif f.untouched():
		return true
	else:
		f.start_anew(randi())
	use(f)
	return good


static func _column(c: Vector3i) -> Vector2i:
	return Vector2i(c.x, c.z)


static func _leaf(k: Vector2i) -> Vector3i:
	var s := CaveLand.square(k)
	return Vector3i(s.x * TerrainLod.LEAF, s.y * TerrainLod.LEAF, TerrainLod.LEAF)


## Is a place under the ground, in a cave or a pit?
func is_below(where: Vector3) -> bool:
	return where.y < land.height(where.x, where.z) - 0.6 and not apart.has_point(where)


## Above the ground there is always something to stand on.
func ready_at(where: Vector3) -> bool:
	return not is_below(where) or super(where)


func dig_at(where: Vector3, radius: float, pick_tier: int) -> Dictionary:
	var r := super(where, radius, pick_tier)
	_see_breaks()
	return r


## One stone, where LandField.room_for() found room.
func fill(points: PackedInt32Array) -> void:
	_touched(of_land().fill(points).cells)
	_see_breaks()


func lay_at(where: Vector3, body := AABB()) -> Dictionary:
	var r := super(where, body)
	_see_breaks()
	return r


func apply(cells: Dictionary) -> bool:
	var good := super(cells)
	_see_breaks()
	return good


func _see_breaks() -> void:
	if of_land().broken.size() != _broken:
		_broken = of_land().broken.size()
		_stale = true


func follow(where: Vector3) -> void:
	_harvest()
	var c := DeepRock.chunk_of(Vector3i((where / DeepRock.CELL).floor()))
	var preset: String = Settings.preset_name()
	if preset != _order_for:
		_order_for = preset
		_order = _offsets(VIEW[preset][0], VIEW[preset][1])
		_stale = true
	var below := where.y < land.height(where.x, where.z) - 2.5 and not apart.has_point(where)
	if c != _centre or below != _below or _stale:
		_centre = c
		_below = below
		_stale = false
		_make_plan()
		_let_go()
	var free: int = VIEW[preset][2] - _tasks.size()
	for d: Vector3i in _dirty.keys():
		if free > 0 and not _busy.has(d):
			_dirty.erase(d)
			if _start(d):
				free -= 1
	while free > 0 and not _plan.is_empty():
		var next: Vector3i = _plan[-1]
		if _shown.has(next):
			_plan.pop_back()
		elif _busy.has(next):
			break
		else:
			var n := _want(next)
			free -= n
			if n == 0 and not _shown.has(next):
				break # its rock is still being made
	if free > 0 and not _grow.is_empty():
		_grow = _grow.filter(func(g: Vector3i) -> bool: return not field.chunks.has(g))
		if not _grow.is_empty() and not _grow.any(func(g: Vector3i) -> bool: return _busy.has(g)):
			_make_rock(_grow)
	_leave_out()


## What should be drawn, nearest last, where it is taken from.
func _make_plan() -> void:
	_columns.clear()
	_keep.clear()
	var f := of_land()
	for all: Dictionary in [land.opens, f.broken]:
		for k: Vector2i in all:
			if not _columns.has(k) and stream.shown.has(_leaf(k)):
				_columns[k] = _ground_chunks(k)
				for c: Vector3i in _columns[k]:
					_keep[c] = true
					if _shown.has(c) and not _own.has(c):
						_dirty[c] = true # it was drawn while the ground there was whole
	var all: Dictionary[Vector3i, bool] = _keep.duplicate()
	var here := _column(_centre)
	var by := false
	for z in range(-2, 3):
		for x in range(-2, 3):
			by = by or f.is_open(here + Vector2i(x, z))
	if _below or by:
		for o in (_order if _below else _beside):
			all[_centre + o] = true
	_plan.assign(all.keys().filter(func(c: Vector3i) -> bool: return not _shown.has(c)))
	var at := _centre
	_plan.sort_custom(func(a: Vector3i, b: Vector3i) -> bool:
		var p := (a - at).length_squared()
		var q := (b - at).length_squared()
		return p > q or p == q and a < b)
	# rock to be struck is made before anybody strikes it
	_grow.clear()
	for o in _beside:
		if absi(o.x) < 2 and absi(o.z) < 2 and not field.chunks.has(_centre + o):
			_grow.append(_centre + o)


## The chunks the ground passes through in an open column, and what is open under it near enough to be seen from above.
func _ground_chunks(k: Vector2i) -> Array[Vector3i]:
	var top: PackedFloat32Array = land.tops(k)[0]
	var least := INF
	var most := -INF
	for v in top:
		least = minf(least, v)
		most = maxf(most, v)
	var low := floori((least - 1.0) / DeepRock.SPAN)
	var high := floori((most + 1.0) / DeepRock.SPAN)
	if land.opens.has(k):
		low -= 1 # one looks in at the mouth
	for y in range(low - 1, low - 1 - DEEPER, -1):
		if not field.edits.has(Vector3i(k.x, y, k.y)):
			break
		low = y
	var out: Array[Vector3i] = []
	for y in range(low, high + 1):
		out.append(Vector3i(k.x, y, k.y))
	return out


func _make_rock(missing: Array[Vector3i]) -> void:
	var some := missing.duplicate()
	for n: Vector3i in some:
		_busy[n] = true
	var era := _era
	var source := field.source
	_tasks.append(WorkerThreadPool.add_task(func() -> void:
		var grown := {}
		for n: Vector3i in some:
			grown[n] = source.grow(n)
		_hand_in({"era": era, "grown": grown}), false, "grow the rock"))


func _plain(c: Vector3i, around: Array) -> bool:
	if around.all(func(n: Dictionary) -> bool: return n.bare):
		return true
	return super(c, around) and not (of_land().is_open(_column(c)) and around.any(func(n: Dictionary) -> bool: return n.sky))


func _drawing(c: Vector3i, around: Array) -> Callable:
	var open := of_land().is_open(_column(c))
	var whose := land
	return func() -> Dictionary:
		var m := LandWindow.new(whose, open).fill(c, around).draw()
		m.open = open
		return m


func _show(c: Vector3i, m: Dictionary) -> void:
	super(c, m)
	# nothing to draw in it (`m` is empty then) is as good as drawn
	if m.get("open", true):
		_own[c] = true
	else:
		_own.erase(c)
	var body: Node3D = _shown[c]
	if body:
		var skin := _put(body, "Skin", m.get("skin", []), stream.paint())
		if skin:
			skin.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
			skin.visible = _seen.has(_column(c))


func _remove(c: Vector3i) -> void:
	super(c)
	_own.erase(c)


func _let_go() -> void:
	var r: Array = VIEW[_order_for] if _below else BESIDE
	for c: Vector3i in _shown.keys():
		var o := (c - _centre).abs()
		if not _keep.has(c) and (maxi(o.x, o.z) > r[0] + 1 or o.y > r[1] + 1):
			_remove(c)
			_dirty.erase(c)
	for c: Vector3i in field.chunks.keys():
		var o := (c - _centre).abs()
		if (maxi(o.x, o.z) > r[0] + 3 or o.y > r[1] + 3) and not _near_kept(c):
			field.forget(c)


func _near_kept(c: Vector3i) -> bool:
	for z in range(c.z - 1, c.z + 2):
		for x in range(c.x - 1, c.x + 2):
			if _columns.has(Vector2i(x, z)):
				for k: Vector3i in _columns[Vector2i(x, z)]:
					if absi(k.y - c.y) < 2:
						return true
	return false


# ------------------------------------------------------------------ who draws the ground

## Asks the stream to leave out every column that is ready.
func _leave_out() -> void:
	var ready_: Array[Vector2i] = []
	for k in _columns:
		if not _left_out.has(k) and _columns[k].all(func(c: Vector3i) -> bool: return _own.has(c)):
			ready_.append(k)
	if ready_.is_empty():
		return
	for k in ready_:
		_left_out[k] = true
	_reshape(ready_)


func _reshape(columns: Array[Vector2i]) -> void:
	var squares: Dictionary[Vector3i, bool] = {}
	for k in columns:
		# the last metre of the columns before it opens with it, and they may lie in another square
		for o: Vector2i in [Vector2i.ZERO, Vector2i(-1, 0), Vector2i(0, -1), Vector2i(-1, -1)]:
			squares[_leaf(k + o)] = true
	stream.reshape(land.with_gaps(_left_out.duplicate()), squares.keys())


func _on_redrawn(square: Vector3i) -> void:
	for k in _left_out:
		if _leaf(k) == square and not _seen.has(k) and stream.shown.has(square):
			_seen[k] = true
			_show_skins(k, true)


## The stream has other squares now: where it no longer draws a column finely, the ground is whole again.
func _on_settled() -> void:
	_give_back(_left_out.keys().filter(func(k: Vector2i) -> bool: return not stream.shown.has(_leaf(k))))
	_stale = true


func _give_back(columns: Array) -> void:
	if columns.is_empty():
		return
	var some: Array[Vector2i] = []
	some.assign(columns)
	for k in some:
		_left_out.erase(k)
		_seen.erase(k)
		_show_skins(k, false)
	_reshape(some)


func _show_skins(k: Vector2i, on: bool) -> void:
	for c: Vector3i in _columns.get(k, []):
		var body: Node3D = _shown.get(c)
		if body and body.has_node("Skin"):
			(body.get_node("Skin") as Node3D).visible = on


## Is the ground at a place left to the rock already?
func is_seen(k: Vector2i) -> bool:
	return _seen.has(k)
