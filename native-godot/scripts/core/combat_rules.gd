class_name CombatRules
## Pure combat sums, the same as web/src/game/rules.ts, so both games price a blow alike.

const PARRY_WINDOW := 0.22
const STOREY := 2.5 ## metres up or down that still count as the same floor: under the grass there are caves


static func strike(damage: float, heavy := false, power := 1.0, blocking := false, shield := false, defence := 0.0) -> int:
	var raw := damage * (1.6 if heavy else 1.0) * power
	if blocking and shield:
		raw *= 0.35
	elif not blocking and defence > 0.0:
		raw *= 1.0 - defence / (defence + 40.0)
	return maxi(1, roundi(raw))


## What a light blow that answers a parry is multiplied by (web: systems/combat/riposte.ts).
static func riposte(family: String) -> float:
	return 2.0 if family == "sword" else 1.6


## Is `target` within `reach` of `from`, inside `half` radians either side of `forward`, on much the same
## floor?
static func in_arc(from: Vector3, forward: Vector3, target: Vector3, reach: float, half: float) -> bool:
	var to := Vector2(target.x - from.x, target.z - from.z)
	if to.length() > reach or absf(target.y - from.y) > STOREY + reach * 0.1:
		return false
	if to.length() < 0.05:
		return true
	return absf(Vector2(forward.x, forward.z).angle_to(to)) <= half


static func boss_hp(def: Dictionary, fighters: int) -> int:
	return roundi(float(def.hp) * (1.0 + float(def.scale) * (clampi(fighters, 1, 4) - 1)))
