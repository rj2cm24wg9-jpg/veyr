class_name Hosted
extends Suite
## The running game as the host of friends whose consoles are the test itself: there is no network, only their word.

const BEA := 7
const HERE := Vector3(-1.5, 0.1, 20)
const DEADLY := 200 ## more than anybody has. Not a great deal more, for the view shakes as hard as the blow was


func together() -> Main:
	var m := await start()
	Net.set_process(false)
	Net.state = Net.HOST
	Net.roster = {1: {"name": "Ash", "seat": 0}}
	Net.entered.emit()
	joins(BEA, "Bea")
	return m


func joins(id: int, who: String) -> void:
	Net.roster[id] = {"name": who, "seat": Net.roster.size()}
	Net.joined.emit(id)


func alone_again(m: Main) -> void:
	await stop(m)
	Net.state = Net.ALONE
	Net.roster = {}
	Net.asking = {}
	Net.set_process(true)


## Word from their console. They stand there at once: how they are smoothed goes by the real clock, which a test outruns.
func tell(m: Main, at: Vector3, hp := 100.0, flags := 0, swing := 0.0, id := BEA) -> void:
	var f: Friend = m.coop.friends[id]
	f.trail.clear()
	f.hear(PackedFloat32Array([at.x, at.y, at.z, 0.0, hp, 100.0, flags, swing]))
