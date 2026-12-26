class_name FirstLetters
extends Control
## The first time a letter is seen in some size, the engine paints it and sends the whole page it stands on to the graphics
## card. The first line somebody says has forty such letters, and held the game still for it. So while the curtain is still
## down, all of them are written once in every size the HUD has words in, one size a frame. Nobody sees it: it is drawn, and
## never shown.

## The seldom ones last: a page may be full before them, and a word with letters from two pages is drawn in pieces. The first
## pairs are one letter each to the font.
const LETTERS := "fi fl ff ft abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,’'“”:/!?-–—•·…()%°;+&\"‘#*=_@"

var _looks: Array[Array] = [] ## [font, size, dark edge] still to be written


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	modulate.a = 0.0
	_gather.call_deferred(get_parent()) # once all of the HUD stands


func _gather(of: Node) -> void:
	for c in of.get_children():
		if c is Label and c.text.length() != 1: # a single mark needs no alphabet
			var look := [c.get_theme_font("font"), c.get_theme_font_size("font_size"), c.get_theme_constant("outline_size")]
			if not look in _looks:
				_looks.append(look)
		_gather(c)


func _process(_dt: float) -> void:
	if _looks.is_empty():
		queue_free()
	queue_redraw()


func _draw() -> void:
	if _looks.is_empty():
		return
	var look: Array = _looks.pop_back()
	var line := TextLine.new()
	line.add_string(LETTERS, look[0], look[1])
	# painted one after the other first, the page is sent once. The engine takes whole pixels here: at some text sizes it is
	# sent for each letter after all, but still behind the curtain
	var scale_ := get_viewport().get_oversampling()
	var size_: float = look[1] * scale_
	if is_equal_approx(size_, roundf(size_)):
		var engine := TextServerManager.get_primary_interface()
		for wide: int in [0, int(look[2] * scale_)]:
			for letter in engine.shaped_text_get_glyphs(line.get_rid()):
				engine.font_render_glyph(letter.font_rid, Vector2i(roundi(size_), wide), letter.index)
	line.draw_outline(get_canvas_item(), Vector2.ZERO, look[2])
	line.draw(get_canvas_item(), Vector2.ZERO)
