extends RefCounted

# Quarry staging. Lines come from the Task A manifest subset.
const CAST := {
	"tanic": ["Tanic",6,6.5],
	"mara": ["Mara",11,5],
	"penn": ["Old Penn",2,2],
	"bramble": ["Captain Bramble",8,1],
	"sera": ["Sera",14,2],
	"corrin": ["Corrin",14,8],
	"child1": ["Wren",4,11],
	"child2": ["Bryn",7,13],
	"v1": ["Harl",1,6],
	"v2": ["Edda",11,12],
	"v3": ["Old Mabry",14,14],
	"miners_wife": ["The miner's wife",1,14],
}
const RANGE := 2.6
var actors := {}
var lines := {}
var audio := AudioStreamPlayer3D.new()
var holding := false
var bridge: JavaScriptObject
var reply := ""
var subtitle := ""
var controller_only := false
var consent := false
var poll_time := 0.0
var speaker := ""
var line := 0
var remaining := 0.0
var listener: Node3D
var last_caption := ""
var clip_status := ""

func _init():
	for entry in preload("res://village_lines.json").data:
		if not lines.has(entry.npc):
			lines[entry.npc] = []
		lines[entry.npc].append(entry)

func setup(parent: Node):
	parent.add_child(audio)
	audio.unit_size = 2
	audio.attenuation_model = AudioStreamPlayer3D.ATTENUATION_INVERSE_DISTANCE
	if OS.has_feature("web"):
		var api = JavaScriptBridge.get_interface("VeyrNPC")
		if api:
			bridge = api.create(JSON.stringify(preload("res://village_lines.json").data))

func push(down: bool):
	if controller_only or down == holding or speaker == "":
		return
	if not bridge:
		reply = "Voice unavailable • subtitles only"
		return
	remaining = 12.0
	if not consent:
		if not down:
			holding = false
			return
		consent = true
		bridge.optIn(true)
		reply = "Mic enabled • hold Y / I to reply"
		return
	if down:
		# Re-sample camera and actor coordinates and offer just this turn's two lines.
		if not open_turn():
			reply = "Voice unavailable • subtitles only"
			return
		bridge.optIn(true)
		holding = true
		bridge.down()
	else:
		holding = false
		bridge.up()
	poll_voice(0.2)

func poll_voice(dt: float):
	if not bridge or speaker == "":
		return
	poll_time -= dt
	if poll_time > 0:
		return
	poll_time = 0.15
	var state = JSON.parse_string(bridge.poll())
	if state is Dictionary:
		apply_status(state)

func apply_status(state: Dictionary):
	if speaker == "":
		return
	var caption: String = state.get("caption","")
	if caption != "" and caption != last_caption:
		last_caption = caption
		# Never echo a transcript, host error or another actor's line into the HUD.
		for i in lines[speaker].size():
			var entry: Dictionary = lines[speaker][i]
			if caption == entry.name + " — " + entry.subtitle:
				line = i
				subtitle = caption
				remaining = 9.0
				break
	clip_status = "Subtitles only" if state.get("audio") == "caption-only" else ""
	var mic: String = state.get("mic","off")
	match mic:
		"listening": reply = "Listening… release to finish"
		"finishing": reply = "Waiting for local reply…"
		"unsupported", "denied", "unavailable":
			reply = "Mic " + mic + " • use the controller"
			consent = false
		"idle":
			if consent:
				reply = "Mic enabled • say hello or repeat"
		"off":
			consent = false
			reply = ""

func point(p: Vector3) -> Dictionary:
	return {"x":p.x,"y":p.y,"z":p.z,"zone":"hearthfen"}

func choice(index: int) -> Dictionary:
	var entry: Dictionary = lines[speaker][index]
	return {"id":entry.id,"questState":entry.questState}

func choices() -> Dictionary:
	return {"greet":choice((line + 1) % lines[speaker].size()), "repeat":choice(line)}

func open_turn() -> bool:
	var ear := point(listener.global_position)
	ear.rightX = listener.global_basis.x.x
	ear.rightZ = listener.global_basis.x.z
	last_caption = ""
	return bridge.open(JSON.stringify({"npc":speaker, "listener":ear,
		"source":point(audio.global_position), "choices":choices()}))

func play(entry: Dictionary):
	audio.stop()
	audio.stream = null
	audio.position = actors[speaker].position + Vector3.UP * 1.5
	audio.max_distance = entry.range
	clip_status = ""
	if bridge and open_turn():
		bridge.choose("repeat")
		return
	var path := "res://voice/%s.mp3" % entry.clip
	if ResourceLoader.exists(path,"AudioStream"):
		audio.stream = load(path)
		audio.play()
	else:
		clip_status = "Subtitles only"

func nearest(point: Vector3) -> String:
	var best := ""
	var distance := RANGE * RANGE
	for id in actors:
		var d := point.distance_squared_to(actors[id].position)
		if d < distance:
			best = id
			distance = d
	return best

func talk(id: String, camera: Node3D, repeat_line := false) -> String:
	if not CAST.has(id):
		return ""
	if holding and bridge:
		bridge.cancel()
	if bridge:
		bridge.close()
	consent = false
	holding = false
	reply = ""
	if speaker != id:
		line = 0
	elif not repeat_line:
		line = (line + 1) % lines[id].size()
	listener = camera
	speaker = id
	remaining = 9.0
	var entry: Dictionary = lines[id][line]
	play(entry)
	subtitle = "%s: %s" % [entry.name,entry.subtitle]
	return subtitle

func close():
	listener = null
	clip_status = ""
	subtitle = ""
	if holding and bridge:
		bridge.cancel()
	if bridge:
		bridge.close()
	consent = false
	holding = false
	reply = ""
	audio.stop()
	speaker = ""
	remaining = 0
