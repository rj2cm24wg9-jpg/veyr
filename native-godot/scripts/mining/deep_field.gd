class_name DeepField
extends RefCounted
## The deep's rock, kept a chunk at a time: grown when asked for, forgotten when far away. What was dug or laid is kept
## apart from it, as few numbers as were changed, and that is all a save or another player needs.
## Places are in metres from the shaft head, y down from 0. Only the main thread may touch this.

const PER_ITEM := DigField.PER_ITEM
## One stone lays at most as many points as it takes to win one back, so laying and digging never makes stone.
const PER_STONE := PER_ITEM
const LAY_RADIUS := 1.0

var source: DeepSource
var world_seed: int
var chunks: Dictionary = {} ## Vector3i -> {density, material, solid}
var edits: Dictionary = {} ## Vector3i -> {point index -> density | material << 8}
var spare: Dictionary = {} ## material -> points broken toward the next item


func _init(p_seed := 1234) -> void:
	_begin(p_seed)


func _begin(p_seed: int) -> void:
	world_seed = p_seed & 0x7fffffff
	if source == null or source.world_seed != world_seed:
		source = _source(world_seed)
	chunks.clear()
	edits.clear()
	spare.clear()


func _source(p_seed: int) -> DeepSource:
	return DeepSource.new(p_seed)


func chunk(c: Vector3i) -> Dictionary:
	if not chunks.has(c):
		take(c, source.grow(c))
	return chunks[c]


## Keeps a chunk grown elsewhere (on a thread), with what was changed in it laid over.
func take(c: Vector3i, grown: Dictionary) -> void:
	chunks[c] = grown
	for i: int in edits.get(c, {}):
		_put(grown, i, edits[c][i])


## Lets go of the rock itself. Its edits stay.
func forget(c: Vector3i) -> void:
	chunks.erase(c)


func density_at(p: Vector3i) -> int:
	return chunk(DeepRock.chunk_of(p)).density[DeepRock.index_of(p)]


func material_at(p: Vector3i) -> int:
	return chunk(DeepRock.chunk_of(p)).material[DeepRock.index_of(p)]


## The material of the nearest solid point to a place on the surface.
func material_near(local: Vector3) -> int:
	var mid := Vector3i((local / DeepRock.CELL).round())
	for p in _ball(local, 1.0):
		if (p - mid).abs() <= Vector3i.ONE * 2 and density_at(p) >= DeepRock.SURFACE:
			return material_at(p)
	return DeepRock.BEDROCK


## Why nobody may dig at a point with such a pick, whatever its rock is, or "".
func why(_p: Vector3i, _pick_tier: int) -> String:
	return ""


## One swing. {changed, drops: {item id: n}, broke: [material], cells: what to send another player, for apply(), and why
## nothing gave, if the ground there is kept}
func dig(local: Vector3, radius: float, pick_tier: int) -> Dictionary:
	var out := {"changed": false, "drops": {}, "broke": [], "cells": {}, "why": "", "soil_points": 0}
	var kept := ""
	for p in _ball(local, radius):
		var before := density_at(p)
		if before == 0:
			continue
		var mat := material_at(p)
		var share := DeepRock.bite(mat, pick_tier)
		if share <= 0.0:
			if mat == DeepRock.BEDROCK and kept == "":
				kept = why(p, pick_tier) # the land's end, say
			continue
		var far := (Vector3(p) * DeepRock.CELL).distance_to(local)
		var after := maxi(0, before - ceili(share * 255.0 * smoothstep(1.0, 0.6, far / radius)))
		if after == before:
			continue
		var no := why(p, pick_tier)
		if no:
			kept = no if kept == "" else kept
			continue
		_edit(p, after, DeepRock.SOIL if mat == DeepRock.SKY else mat, out)
		if before >= DeepRock.SURFACE and after < DeepRock.SURFACE:
			if mat == DeepRock.SOIL:
				out.soil_points += 1
			if not out.broke.has(mat):
				out.broke.append(mat)
			if DeepRock.ORE.has(mat):
				var heap := DeepRock.STONE if mat == DeepRock.RUBBLE else mat
				spare[heap] = int(spare.get(heap, 0)) + 1
				if spare[heap] >= PER_ITEM:
					spare.erase(heap)
					var id: String = GameData.ores[DeepRock.ORE[heap]].item
					out.drops[id] = int(out.drops.get(id, 0)) + 1
	if not out.changed:
		out.why = kept
	return out


## Lays one unit's worth of fill, nearest points first: rubble for a stone, soil for backfill. Soil only
## goes back where somebody dug (an edited open point), never into natural air. `clear` is where a body
## stands: nothing is laid there.
func lay(local: Vector3, clear := AABB(), material := DeepRock.RUBBLE) -> Dictionary:
	var out := {"changed": false, "cells": {}}
	for p in _lay_points(local, clear, material):
		_edit(p, 255, material, out)
	return out


## What one unit of fill would set here, counted and not laid: the panel's preview, from the
## same points lay() itself would take, so the word and the deed cannot part.
func preview_lay(local: Vector3, clear := AABB(), material := DeepRock.RUBBLE) -> int:
	return _lay_points(local, clear, material).size()


func _lay_points(local: Vector3, clear: AABB, material: int) -> Array[Vector3i]:
	var points: Array[Vector3i] = []
	for p in _ball(local, LAY_RADIUS):
		if points.size() >= PER_STONE:
			break
		if density_at(p) >= DeepRock.SURFACE or source.is_held(p) or (clear.has_volume() and clear.has_point(Vector3(p) * DeepRock.CELL)):
			continue
		if material == DeepRock.SOIL and not edits.get(DeepRock.chunk_of(p), {}).has(DeepRock.index_of(p)):
			continue # backfill only: aim at an excavated cell, as the web panel says
		points.append(p)
	return points


## Another player's digging, or a save's: {chunk: {point index: density | material << 8}}. False if any of it is nonsense,
## and then none of it is laid.
func apply(cells: Dictionary) -> bool:
	for c: Vector3i in cells:
		if not source.in_world(c):
			return false
		for i: int in cells[c]:
			var v: int = cells[c][i]
			if i < 0 or i >= DeepRock.POINTS or v < 0 or v >> 8 >= DeepRock.COUNT or v >> 8 == DeepRock.BEDROCK \
					or source.is_footing(c * DeepRock.SPAN + Vector3i(i & 15, i >> 8, (i >> 4) & 15)):
				return false
	for c: Vector3i in cells:
		if not edits.has(c):
			edits[c] = {}
		edits[c].merge(cells[c], true)
		if chunks.has(c):
			for i: int in cells[c]:
				_put(chunks[c], i, cells[c][i])
	return true


func edited() -> int:
	var n := 0
	for c: Vector3i in edits:
		n += edits[c].size()
	return n


## The same digging always writes the same text, whatever order it was dug in.
func to_data() -> Dictionary:
	var raw := PackedInt32Array()
	var order := edits.keys()
	order.sort()
	for c: Vector3i in order:
		raw.append_array([c.x, c.y, c.z, edits[c].size()])
		var points: Array = edits[c].keys()
		points.sort()
		for i: int in points:
			raw.append(i | int(edits[c][i]) << 12)
	var bytes := raw.to_byte_array()
	var left := {}
	for m: int in spare:
		left[DeepRock.ORE[m]] = spare[m]
	return {
		"shape": source.shape(), "seed": world_seed, "bytes": bytes.size(), "spare": left,
		"cells": Marshalls.raw_to_base64(bytes.compress(FileAccess.COMPRESSION_DEFLATE)) if bytes.size() else "",
	}


## Becomes the saved deep. False if it is damaged or of another shape: then the rock is whole, on the same seed if known.
func from_data(d: Dictionary) -> bool:
	_begin(int(d.get("seed", world_seed)))
	var size := int(d.get("bytes", -1))
	if int(d.get("shape", 0)) != source.shape() or size < 0 or size % 4 != 0 or size > 1 << 26:
		return false
	var raw := PackedInt32Array()
	if size > 0:
		var packed := Marshalls.base64_to_raw(str(d.get("cells", "")))
		if packed.is_empty():
			return false
		raw = packed.decompress(size, FileAccess.COMPRESSION_DEFLATE).to_int32_array()
		if raw.size() * 4 != size:
			return false
	var cells := {}
	var at := 0
	while at < raw.size():
		if at + 4 > raw.size() or raw[at + 3] < 0 or at + 4 + raw[at + 3] > raw.size():
			return false
		var points := {}
		for k in range(at + 4, at + 4 + raw[at + 3]):
			points[raw[k] & 0xfff] = raw[k] >> 12
		cells[Vector3i(raw[at], raw[at + 1], raw[at + 2])] = points
		at += 4 + raw[at + 3]
	if not apply(cells):
		return false
	var left: Dictionary = d.get("spare", {})
	for m: int in DeepRock.ORE:
		var n := int(left.get(DeepRock.ORE[m], 0))
		if n > 0 and m != DeepRock.RUBBLE:
			spare[m] = mini(n, PER_ITEM - 1)
	return true


func _edit(p: Vector3i, density: int, material: int, out: Dictionary) -> void:
	var c := DeepRock.chunk_of(p)
	var i := DeepRock.index_of(p)
	var v := density | material << 8
	_put(chunk(c), i, v)
	for into: Dictionary in [edits, out.cells]:
		if not into.has(c):
			into[c] = {}
		into[c][i] = v
	out.changed = true


static func _put(c: Dictionary, i: int, v: int) -> void:
	c.density[i] = v & 255
	c.material[i] = v >> 8
	if (v & 255) < DeepRock.SURFACE:
		c.solid = false


## Points in a ball, nearest first, and in one order for the same distance on every machine.
static func _ball(local: Vector3, radius: float) -> Array[Vector3i]:
	var lo := Vector3i(((local - Vector3.ONE * radius) / DeepRock.CELL).ceil())
	var hi := Vector3i(((local + Vector3.ONE * radius) / DeepRock.CELL).floor())
	var found: Array = []
	for y in range(lo.y, hi.y + 1):
		for z in range(lo.z, hi.z + 1):
			for x in range(lo.x, hi.x + 1):
				var far := (Vector3(x, y, z) * DeepRock.CELL).distance_squared_to(local)
				if far <= radius * radius:
					found.append([far, y, z, x])
	found.sort()
	var out: Array[Vector3i] = []
	for f: Array in found:
		out.append(Vector3i(f[3], f[1], f[2]))
	return out
