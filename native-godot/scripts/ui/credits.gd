class_name Credits
## Whose work is in the game, as rows of ["head" or "line", words]. The models come from their own list (data/models.json) and the
## engine's from the engine, so neither can be forgotten here. Sound: AUDIO_ASSET_CREDITS.md.

const SOUND := [
	["head", "Sound"],
	["line", "Steps, blows, tools and weather: Fantozzi, Kenney (kenney.nl), TinyWorlds, rubberduck, CaveboyTup, WuxiaScrub, Joseph Sardin (bigsoundbank.com), artisticdude, StarNinjas and Jan Schupke. CC0, public domain. Changed for this game."],
	["line", "Battle Theme A, Battle Theme B for RPG and Sinister Boss Appears!, by cynicmusic (cynicmusic.com). CC0, public domain. Changed for this game."],
	["line", "All other sound: made for this game."],
]


## Not models of their own but parts, joined and changed until they fit: CREDITS.md and Docs/art/RIGHTS_PEOPLE.md have every one.
const HEROES := [
	["head", "The five people and their armour"],
	["line", "Bodies, faces and skins: the MakeHuman team (Data Collection AB, Joel Palmius, Jonas Hauquier) and MargaretToigo, static.makehumancommunity.org. Changed for this game."],
	["line", "Tunic, trousers, boots and Aldric's beard: Rehman Polanski, MakeHuman community. Changed for this game."],
	["line", "Armour: from figures by Mint (mint.gg/free-3d-models). CC0, public domain. Changed for this game."],
]
## Their licences go into the package with them: scripts/ui/fonts/LICENSE-*.txt.
const LETTERS := [
	["head", "Letters"],
	["line", "Cinzel. Copyright 2020 The Cinzel Project Authors (github.com/NDISCOVER/Cinzel). SIL Open Font License 1.1 (scripts.sil.org/OFL)."],
	["line", "Alegreya Sans. Copyright 2013 The Alegreya Sans Project Authors (github.com/huertatipografica/Alegreya-Sans). SIL Open Font License 1.1 (scripts.sil.org/OFL)."],
]


static func rows() -> Array:
	var out := Models.credits()
	out.append_array(HEROES)
	out.append_array(SOUND)
	out.append_array(LETTERS)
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
