class_name ItemIcon
extends RefCounted
## The picture of an item: the live game's own drawing (web/src/ui/icons.tsx), all of them on one sheet, so that a whole
## bag of them goes to the graphics card as one. The sheet and its list are written by tools/icons/export_icons.mjs.

const SHEET := "res://art/ui/items.png"

static var _made := {}


## Null for what has no picture, such as a station.
static func of(id: String) -> Texture2D:
	if not _made.has(id):
		var t := GameData.table("item_icons")
		var at: int = t.ids.find(id)
		if at < 0:
			return null
		var cell := int(t.cell)
		var part := AtlasTexture.new()
		part.atlas = load(SHEET)
		part.region = Rect2(at % int(t.columns) * cell, at / int(t.columns) * cell, cell, cell)
		_made[id] = part
	return _made[id]


## In front of a button's words.
static func on(b: Button, id: String, wide := 34) -> void:
	b.icon = of(id)
	b.add_theme_constant_override("icon_max_width", wide)
	b.add_theme_constant_override("h_separation", 10)
	b.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
