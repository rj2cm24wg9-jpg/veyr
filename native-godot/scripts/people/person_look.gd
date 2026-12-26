class_name PersonLook
extends RefCounted
## The five people of the game and the colours each of them can have. Skins, hair and the cloth of the coat are painted
## plainly in the pictures and coloured here, as a few numbers for the shader, so another colour needs neither a new mesh nor
## a new picture. The order of the choices (skin 2, coat 3 …) is that of the browser game's saves and must stay.

const PEOPLE: Array[StringName] = [&"hallam", &"edric", &"aldric", &"corin", &"isolde"]
## What a player reads. Nobody is a class: every one of them can wear, wield and learn everything.
const NAMES: Dictionary[StringName, String] = {
	&"hallam": "Knight", &"edric": "Ranger", &"aldric": "Veteran", &"corin": "Wanderer", &"isolde": "Shieldmaiden",
}
## The colours a point can have (PersonFit.mark): 0 is as painted. The coat is the exception: which cloth is the coat's is
## painted too, in the third part of the `orm` picture, so a belt, a sash or a shirt beside it keeps its own colour.
const SLOTS: Array[StringName] = [&"painted", &"skin", &"scalp", &"coat", &"hair", &"brows", &"lashes"]
const SKINS: Array[Color] = [Color("f0d8c0"), Color("e2c0a0"), Color("c8a080"), Color("a07858"), Color("6e4a32")]
## hair dyes as they come out on real strands, which are never as strong as a flat swatch
const STRANDS: Array[Color] = [Color("2a2118"), Color("53392a"), Color("7d5a38"), Color("a88f6a"), Color("7f4a32"), Color("b4afa7")]
const COATS: Array[Color] = [Color("7a6248"), Color("5e6b45"), Color("6a3b2a"), Color("3c4458"), Color("8a7a5a"), Color("2e2a26")]
## the plain grey a coat was brought to, and every head of hair
const CLOTH := Color("7b7874")
const HAIR_GREY := 0.22
## what each of them has to begin with: skin, hair, coat
const OWN: Dictionary[StringName, Vector3i] = {
	&"hallam": Vector3i(1, 1, 0), &"edric": Vector3i(0, 2, 1), &"aldric": Vector3i(1, 5, 5), &"corin": Vector3i(2, 0, 2), &"isolde": Vector3i(0, 4, 3),
}

## the middle of what is painted on their hands, and of the sleeves that no coat's colour goes over (art/heroes/*_base.webp)
const HANDS: Dictionary[StringName, Color] = {
	&"hallam": Color("cc9e85"), &"edric": Color("d9a286"), &"aldric": Color("e2b291"), &"corin": Color("ca8660"), &"isolde": Color("cf9b7c"),
}
const SLEEVES: Dictionary[StringName, Color] = {&"aldric": Color("6b4033"), &"corin": Color("8c857c"), &"isolde": Color("bcb3a6")}

## Whose work the five and their armour are, for the credits page: rows of ["head" or "line", words]. They stand here, beside
## the people, so that the page changes with the models. Every file and its evidence: Docs/art/RIGHTS_PEOPLE.md.
const CREDITS: Array[Array] = [
	["head", "The five people and their armour"],
	["line", "Bodies, faces, skins, hair and plain trousers: the MakeHuman team (Data Collection AB, Joel Palmius, Jonas Hauquier) and MargaretToigo, static.makehumancommunity.org. Changed for this game."],
	["line", "Model created with Meshy – CC BY 4.0 License"],
	["line", "Clothes: Midnight Quilted Gambeson, The Wayfarer, Leather Adventurer Tunic, Linen Lace Up Tunic, The Weary Peasant and The Iron Wanderer, by Meshy Community. CC BY 4.0, creativecommons.org/licenses/by/4.0. Changed for this game."],
	["line", "Boots and armour: from figures by Mint (mint.gg/free-3d-models). CC0, public domain. Changed for this game."],
]


## The six numbers a journey keeps for each of the five; build, hair and beard say who, the rest is theirs to change. A look
## saved long before there were five is still one of them, and nothing new has to be kept (web/src/game/cast.ts).
const CAST: Dictionary[StringName, Dictionary] = {
	&"hallam": {"body": 1, "hair": 0, "beard": 0, "skin": 1, "hairColor": 1, "coat": 0},
	&"edric": {"body": 2, "hair": 2, "beard": 1, "skin": 0, "hairColor": 2, "coat": 1},
	&"aldric": {"body": 2, "hair": 0, "beard": 1, "skin": 1, "hairColor": 5, "coat": 5},
	&"corin": {"body": 0, "hair": 1, "beard": 0, "skin": 2, "hairColor": 0, "coat": 2},
	&"isolde": {"body": 0, "hair": 2, "beard": 0, "skin": 0, "hairColor": 4, "coat": 3},
}


## Who a kept look is. Anything at all gives an answer: a friend's look arrives unchecked.
static func of(look: Dictionary) -> StringName:
	if PEOPLE.has(StringName(str(look.get("who", "")))):
		return StringName(str(look["who"]))
	var body := _number(look, "body")
	var hair := _number(look, "hair")
	var beard := _number(look, "beard")
	if body == 0:
		return &"isolde" if hair == 2 and beard != 1 else &"corin"
	if hair == 2:
		return &"edric"
	if hair == 3:
		return &"aldric"
	if body == 2:
		return &"hallam" if hair == 1 and beard != 1 else &"aldric"
	return &"aldric" if beard == 1 else &"hallam"


## The six numbers of a look and nothing else, as they are kept and sent: {} for a hero nobody chose. `look` may also name one
## of the five ({"who": "isolde"}) and change skin, hairColor and coat; what it does not say is that person's own.
static func kept(look: Dictionary) -> Dictionary:
	if look.is_empty():
		return {}
	var own := CAST[of(look)]
	var out := {}
	for key: String in own:
		var n := _number(look, key)
		out[key] = n if n >= 0 and not (look.has("who") and key in ["body", "hair", "beard"]) else int(own[key])
	return out


## Skin, hair colour and coat of a kept look, -1 for their own.
static func choice(look: Dictionary) -> Vector3i:
	return Vector3i(_number(look, "skin"), _number(look, "hairColor"), _number(look, "coat"))


## The colour of their hands and sleeves, for hands that are drawn without a picture (OwnHands).
static func skin(look: Dictionary) -> Color:
	var own := OWN[of(look)].x
	var c := _v(HANDS[of(look)]) * _linear(SKINS, _number(look, "skin"), own) / _linear(SKINS, own, own)
	return Color(c.x, c.y, c.z).linear_to_srgb()


static func coat(look: Dictionary) -> Color:
	return SLEEVES.get(of(look), _picked(COATS, _number(look, "coat"), OWN[of(look)].z))


static func _picked(list: Array[Color], pick: int, own: int) -> Color:
	return list[pick if pick >= 0 and pick < list.size() else own]


static func _number(look: Dictionary, key: String) -> int:
	var n: Variant = look.get(key)
	return int(n) if n is int or n is float else -1


## Anyone this build does not know is Hallam.
static func known(who: Variant) -> StringName:
	return StringName(str(who)) if PEOPLE.has(StringName(str(who))) else PEOPLE[0]


## One colour for each of SLOTS, to multiply what is painted. `choice`: skin, hair and coat, or -1 for their own.
static func tints(who: StringName, choice := Vector3i(-1, -1, -1)) -> PackedVector3Array:
	var own := OWN[who]
	var tone := _linear(SKINS, choice.x, own.x)
	var strand := _linear(STRANDS, choice.y, own.y)
	var skin := tone / _linear(SKINS, own.x, own.x)
	var hair := strand / HAIR_GREY
	var out := PackedVector3Array([Vector3.ONE, skin, skin.lerp(strand / tone, 0.8), _linear(COATS, choice.z, own.z) / _v(CLOTH), hair, hair * 0.75, Vector3(0.1, 0.09, 0.08)])
	return out


static func _linear(list: Array[Color], pick: int, own: int) -> Vector3:
	return _v(_picked(list, pick, own))


static func _v(c: Color) -> Vector3:
	c = c.srgb_to_linear()
	return Vector3(c.r, c.g, c.b)
