class_name Seal
extends RefCounted
## Closes what goes over a line with a key made from the world's code: who does not have the code can neither read it nor
## get anything in. (Friends in the same world share the code, so among themselves they are trusted.)

var _key: PackedByteArray
var _check: PackedByteArray
## Names the world on a line without giving its code away.
var topic := ""
var _crypto := Crypto.new()


func _init(code: String) -> void:
	_key = ("veyrmarch key " + code).sha256_buffer()
	_check = ("veyrmarch check " + code).sha256_buffer()
	topic = ("veyrmarch topic " + code).sha256_text().left(24)


func close(msg: Dictionary) -> PackedByteArray:
	var body := var_to_bytes(msg)
	var size := body.size()
	var packed := size > 400
	if packed:
		body = body.compress(FileAccess.COMPRESSION_ZSTD)
	var head := PackedByteArray()
	head.resize(5)
	head.encode_u32(0, size)
	head[4] = 1 if packed else 0
	body = head + body
	body.resize(ceili(body.size() / 16.0) * 16)
	var iv := _crypto.generate_random_bytes(16)
	var aes := AESContext.new()
	aes.start(AESContext.MODE_CBC_ENCRYPT, _key, iv)
	var out := iv + aes.update(body)
	aes.finish()
	return out + _crypto.hmac_digest(HashingContext.HASH_SHA256, _check, out).slice(0, 12)


## {} for anything not closed with this key.
func open(data: PackedByteArray) -> Dictionary:
	var n := data.size() - 12
	if n < 32 or n % 16 != 0:
		return {}
	var body := data.slice(0, n)
	if not _crypto.constant_time_compare(_crypto.hmac_digest(HashingContext.HASH_SHA256, _check, body).slice(0, 12), data.slice(n)):
		return {}
	var aes := AESContext.new()
	aes.start(AESContext.MODE_CBC_DECRYPT, _key, body.slice(0, 16))
	var plain := aes.update(body.slice(16))
	aes.finish()
	var size := plain.decode_u32(0)
	if size > 8 << 20:
		return {}
	var packed := plain[4] == 1
	plain = plain.slice(5)
	if packed:
		plain = plain.decompress(size, FileAccess.COMPRESSION_ZSTD)
	var msg: Variant = bytes_to_var(plain) if plain.size() >= size else null
	return msg if msg is Dictionary else {}
