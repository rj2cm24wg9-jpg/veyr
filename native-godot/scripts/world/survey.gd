class_name Survey
## The map walked so far: 32 by 32 cells for each land, kept as hex, bit for bit as web/src/game/data/discovery.ts.

const SIZE := 32
const NEAR := 26.0


static func read(hex: String) -> PackedByteArray:
	if hex.length() == SIZE * SIZE / 4 and hex.is_valid_hex_number():
		return hex.hex_decode()
	var b := PackedByteArray()
	b.resize(SIZE * SIZE / 8)
	return b


static func write(b: PackedByteArray) -> String:
	return b.hex_encode()


static func _cell(v: float, lo: float, hi: float) -> int:
	return clampi(floori((v - lo) * SIZE / (hi - lo)), 0, SIZE - 1)


static func seen(b: PackedByteArray, land: Dictionary, x: float, z: float) -> bool:
	if x < land.minX or x > land.maxX or z < land.minZ or z > land.maxZ:
		return false
	var i := _cell(z, land.minZ, land.maxZ) * SIZE + _cell(x, land.minX, land.maxX)
	return b[i >> 3] & (1 << (i & 7)) != 0


## Opens the cells round a place. True if any was new.
static func walk(b: PackedByteArray, land: Dictionary, px: float, pz: float) -> bool:
	var x := clampf(px, land.minX, land.maxX)
	var z := clampf(pz, land.minZ, land.maxZ)
	var dx: float = (land.maxX - land.minX) / SIZE
	var dz: float = (land.maxZ - land.minZ) / SIZE
	var own := Vector2i(_cell(x, land.minX, land.maxX), _cell(z, land.minZ, land.maxZ))
	var more := false
	for row in range(_cell(z - NEAR, land.minZ, land.maxZ), _cell(z + NEAR, land.minZ, land.maxZ) + 1):
		for col in range(_cell(x - NEAR, land.minX, land.maxX), _cell(x + NEAR, land.minX, land.maxX) + 1):
			var i := row * SIZE + col
			if b[i >> 3] & (1 << (i & 7)):
				continue
			var off := Vector2(land.minX + (col + 0.5) * dx - x, land.minZ + (row + 0.5) * dz - z)
			if Vector2i(col, row) != own and off.length_squared() > NEAR * NEAR:
				continue
			b[i >> 3] |= 1 << (i & 7)
			more = true
	return more


static func percent(b: PackedByteArray) -> int:
	var n := 0
	for i in SIZE * SIZE:
		n += (b[i >> 3] >> (i & 7)) & 1
	return n * 100 / (SIZE * SIZE)
