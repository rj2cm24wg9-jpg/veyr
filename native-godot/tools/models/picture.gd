extends SceneTree
## A picture of a model in a form the importer takes: `-- in.ktx2 out.webp`. Run by foes.mjs.


func _init() -> void:
	var a := OS.get_cmdline_user_args()
	var bytes := FileAccess.get_file_as_bytes(a[0])
	var i := Image.new()
	var err := i.load_ktx_from_buffer(bytes) if a[0].ends_with("ktx2") else i.load_png_from_buffer(bytes) if a[0].ends_with("png") else i.load_jpg_from_buffer(bytes)
	if err == OK and i.is_compressed():
		err = i.decompress()
	if err == OK:
		i.clear_mipmaps()
		err = i.save_webp(a[1], true, 0.92)
	if err != OK:
		printerr(a[0], ": ", error_string(err))
	quit(0 if err == OK else 1)
