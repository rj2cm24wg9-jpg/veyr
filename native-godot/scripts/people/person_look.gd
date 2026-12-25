class_name PersonLook
extends RefCounted
## The five people of the game and the colours each of them can have. Skins, hair and wool are painted plainly in the
## pictures and coloured here, as eleven numbers for the shader, so another colour needs neither a new mesh nor a new
## picture. The order of the choices (skin 2, coat 3 …) is that of the browser game's saves and must stay.

const PEOPLE: Array[StringName] = [&"hallam", &"edric", &"aldric", &"corin", &"isolde"]
const NAMES: Dictionary[StringName, String] = {
	&"hallam": "Ser Hallam Voss", &"edric": "Edric Fenwood", &"aldric": "Aldric Thane", &"corin": "Corin Vale", &"isolde": "Isolde of the Marches",
}
const TITLES: Dictionary[StringName, String] = {
	&"hallam": "Knight of the Ashen Seal", &"edric": "Ranger of the Mire", &"aldric": "The Veteran", &"corin": "The Wanderer", &"isolde": "The Shieldmaiden",
}
## the colours a point can have (PersonFit.mark): 0 is as painted
const SLOTS: Array[StringName] = [&"painted", &"skin", &"scalp", &"wool", &"sleeves", &"belt", &"trousers", &"boots", &"hair", &"brows", &"lashes"]
const SKINS: Array[Color] = [Color("f0d8c0"), Color("e2c0a0"), Color("c8a080"), Color("a07858"), Color("6e4a32")]
## hair dyes as they come out on real strands, which are never as strong as a flat swatch
const STRANDS: Array[Color] = [Color("2a2118"), Color("53392a"), Color("7d5a38"), Color("a88f6a"), Color("7f4a32"), Color("b4afa7")]
const COATS: Array[Color] = [Color("7a6248"), Color("5e6b45"), Color("6a3b2a"), Color("3c4458"), Color("8a7a5a"), Color("2e2a26")]
## the mean of the undyed wool, and what every head of hair was brought to
const WOOL := Color("7b7874")
const HAIR_GREY := 0.22
## sleeves, belt, trousers and boots: how they are painted, and what each of the five wears
const PAINTED: Array[Color] = [Color("4a433b"), Color("6d4529"), Color("523928"), Color("684d37")]
const OUTFIT: Dictionary[StringName, Array] = {
	&"hallam": [Color("8a8070"), Color("43291c"), Color("37332f"), Color("48352a")],
	&"edric": [Color("4c4433"), Color("7a5a38"), Color("7b5f3f"), Color("54402f")],
	&"aldric": [Color("5c3127"), Color("7a5a30"), Color("57514a"), Color("352b25")],
	&"corin": [Color("857660"), Color("3a2b21"), Color("4b4640"), Color("7f6243")],
	&"isolde": [Color("8f8472"), Color("8a5030"), Color("3a322c"), Color("6d4029")],
}
## what each of them has to begin with: skin, hair, coat
const OWN: Dictionary[StringName, Vector3i] = {
	&"hallam": Vector3i(1, 1, 0), &"edric": Vector3i(0, 2, 1), &"aldric": Vector3i(1, 5, 5), &"corin": Vector3i(2, 0, 2), &"isolde": Vector3i(0, 4, 3),
}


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


## Skin, hair colour and coat of a kept look, -1 for their own.
static func choice(look: Dictionary) -> Vector3i:
	return Vector3i(_number(look, "skin"), _number(look, "hairColor"), _number(look, "coat"))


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
	var out := PackedVector3Array([Vector3.ONE, skin, skin.lerp(strand / tone, 0.8), _linear(COATS, choice.z, own.z) / _v(WOOL)])
	for i: int in 4:
		out.append(_v(OUTFIT[who][i]) / _v(PAINTED[i]))
	out.append_array([hair, hair * 0.75, Vector3(0.1, 0.09, 0.08)])
	return out


static func _linear(list: Array[Color], pick: int, own: int) -> Vector3:
	return _v(list[pick if pick >= 0 and pick < list.size() else own])


static func _v(c: Color) -> Vector3:
	c = c.srgb_to_linear()
	return Vector3(c.r, c.g, c.b)
