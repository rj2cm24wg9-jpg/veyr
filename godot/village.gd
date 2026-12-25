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
		if JavaScriptBridge.eval("typeof window.VeyrNpcVoice?.beginTurn === 'function' && typeof window.VeyrNpcVoice?.endTurn === 'function' && typeof window.VeyrNpcVoice?.cancel === 'function'",true):
			bridge = JavaScriptBridge.get_interface("VeyrNpcVoice")

func push(down: bool):
	if down == holding or speaker == "":
		return
	if not down:
		holding = false
		if bridge:
			bridge.endTurn()
		reply = ""
		return
	if not bridge or bridge.ready != true:
		reply = "Voice unavailable • subtitles only"
		return
	# The host must have explicit prior consent. No mic access or secrets here.
	holding = bridge.beginTurn(speaker,lines[speaker][line].id) == true
	reply = "Listening… release to finish" if holding else "Voice unavailable"

func play(entry: Dictionary):
	audio.stop()
	audio.stream = null
	audio.position = actors[speaker].position + Vector3.UP * 1.5
	audio.max_distance = entry.range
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

func talk(id: String) -> String:
	if not CAST.has(id):
		return ""
	if holding and bridge:
		bridge.cancel()
	holding = false
	reply = ""
	line = (line + 1) % lines[id].size() if speaker == id else 0
	speaker = id
	remaining = 9.0
	var entry: Dictionary = lines[id][line]
	play(entry)
	subtitle = "%s: %s" % [entry.name,entry.subtitle]
	return subtitle

func close():
	subtitle = ""
	if holding and bridge:
		bridge.cancel()
	holding = false
	reply = ""
	audio.stop()
	speaker = ""
	remaining = 0
