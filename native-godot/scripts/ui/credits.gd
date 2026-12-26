class_name Credits
## Whose work is in the game, as rows of ["head" or "line", words]. The models come from their own list (data/models.json), the
## heroes' from PersonLook and the engine's from the engine, so none can be forgotten here. Sound: AUDIO_ASSET_CREDITS.md.

const SOUND := [
	["head", "Sound"],
	["line", "Steps, blows, tools and weather: Fantozzi, Kenney (kenney.nl), TinyWorlds, rubberduck, CaveboyTup, WuxiaScrub, Joseph Sardin (bigsoundbank.com), artisticdude, StarNinjas and Jan Schupke. CC0, public domain. Changed for this game."],
	["line", "Battle Theme A, Battle Theme B for RPG and Sinister Boss Appears!, by cynicmusic (cynicmusic.com). CC0, public domain. Changed for this game."],
	["line", "All other sound: made for this game."],
]


static func rows() -> Array:
	var out := Models.credits()
	out.append_array(PersonLook.CREDITS)
	out.append_array(SOUND)
	out.append(["head", "Engine"])
	out.append(["line", "This game uses Godot Engine, available under the following licence:"])
	out.append(["line", Engine.get_license_text().strip_edges()])
	out.append(["head", "Inside the engine"])
	out.append(["line", "Mesa. Copyright the Mesa authors. MIT and others."])
	for part: Dictionary in Engine.get_copyright_info():
		if part.name == "Godot Engine":
			continue
		var who := {}
		var under := {}
		for p: Dictionary in part.parts:
			for c: String in p.copyright:
				who[c] = true
			under[p.license] = true
		out.append(["line", "%s. Copyright %s. %s." % [part.name, "; ".join(who.keys()), ", ".join(under.keys())]])
	return out
