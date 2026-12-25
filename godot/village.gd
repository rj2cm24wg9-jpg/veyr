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
var consent := false
var poll_time := 0.0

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
	if down == holding or speaker == "":
		return
	if not bridge:
		reply = "Voice unavailable • subtitles only"
		return
	if not consent:
		consent = true
		bridge.optIn(true)
		reply = "Mic enabled • hold Y / I to reply"
		return
	holding = down
	if down:
		bridge.down()
	else:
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
	if not state is Dictionary:
		return
	if state.get("caption","") != "":
		subtitle = state.caption
	var mic: String = state.get("mic","off")
	if mic == "listening":
		reply = "Listening… release to finish"
	elif mic != "off" and mic != "idle":
		reply = "Mic: " + mic
	elif consent and mic == "idle":
		reply = "Mic enabled • hold Y / I to reply"

func point(p: Vector3) -> Dictionary:
	return {"x":p.x,"y":p.y,"z":p.z,"zone":"hearthfen"}

func play(entry: Dictionary, listener: Node3D):
	audio.stop()
	audio.stream = null
	audio.position = actors[speaker].position + Vector3.UP * 1.5
	audio.max_distance = entry.range
	if bridge:
		var ear := point(listener.global_position)
		ear.rightX = listener.global_basis.x.x
		ear.rightZ = listener.global_basis.x.z
		var cue := {"id":entry.id,"questState":entry.questState}
		if bridge.open(JSON.stringify({"npc":speaker,"listener":ear,"source":point(audio.position),
				"choices":{"greet":cue,"repeat":cue}})):
			bridge.choose("greet")
			return
	var path := "res://voice/%s.mp3" % entry.clip
	if ResourceLoader.exists(path,"AudioStream"):
		audio.stream = load(path)
		audio.play()

var speaker := ""
var line := 0
var remaining := 0.0

func nearest(point: Vector3) -> String:
	var best := ""
	var distance := RANGE * RANGE
	for id in actors:
		var d := point.distance_squared_to(actors[id].position)
		if d < distance:
			best = id
			distance = d
	return best

func talk(id: String, listener: Node3D) -> String:
	if not CAST.has(id):
		return ""
	if holding and bridge:
		bridge.cancel()
	if bridge:
		bridge.close()
	consent = false
	holding = false
	reply = ""
	line = (line + 1) % lines[id].size() if speaker == id else 0
	speaker = id
	remaining = 9.0
	var entry: Dictionary = lines[id][line]
	play(entry,listener)
	subtitle = "%s: %s" % [entry.name,entry.subtitle]
	return subtitle

func close():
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
