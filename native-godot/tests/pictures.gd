class_name Pictures
extends Suite
## A file of pictures of the real game, for a person to look at: extend this, name the file tests/<area>/shots.gd, and
## each `shot_` method sets a scene up and takes one or more with take(). Run it with tests/shoot.sh. The numbers printed
## are counts from a software renderer: they say how much is drawn, never how fast.

var folder := ""
var main: Main
var hero: Hero


func shoot(p_folder: String, only: PackedStringArray) -> void:
	folder = p_folder
	Main.saving = false
	DirAccess.make_dir_recursive_absolute(folder)
	main = await start()
	hero = main.hero
	for m: Dictionary in get_script().get_script_method_list():
		if m.name.begins_with("shot_") and (only.is_empty() or only.has(m.name)):
			await call(m.name)


## Puts the hero somewhere, looking some way, lets things settle, and takes the picture.
func stand(at: Vector3, way: Vector3, settle := 20) -> void:
	hero.global_position = at
	hero.velocity = Vector3.ZERO
	hero.face(way)
	for i in settle:
		await get_tree().process_frame


func take(name_: String) -> void:
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(folder.path_join(name_ + ".png"))
	print("%s  draw calls %d, triangles %d" % [name_, RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME), RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME)])
