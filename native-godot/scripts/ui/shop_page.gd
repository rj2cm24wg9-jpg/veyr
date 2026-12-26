class_name ShopPage
extends RefCounted
## What stands on a shop's page: what they sell and for how much, and what they give for what you carry. The realm asks the price
## and pays it (rules buy and sell); this only shows both and asks.

## Whose counter, and which side of it.
var id := ""
var selling := false


static func at(id_: String) -> ShopPage:
	var out := ShopPage.new()
	out.id = id_
	return out


func title() -> String:
	return "%s   %s" % [GameData.shop(id).name, "Sell" if selling else "Buy"]


## LB and RB: the other side, where they buy as well.
func turn() -> bool:
	if not GameData.shop(id).buys:
		return false
	selling = not selling
	return true


## [{id or uid, name, count, price, ok}] of the side that is open.
func rows(bag: Inventory, crowns: int) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	if not selling:
		for s: Array in GameData.shop(id).stock:
			var price := int(s[1] if s.size() > 1 else GameData.item(s[0]).value)
			out.append({"id": s[0], "name": GameData.item(s[0]).name, "count": 1, "price": price, "ok": crowns >= price})
		return out
	for s in bag.stacks:
		var d := GameData.item(s.def)
		var price := int(floorf(float(d.value) * float(GameData.table("station_rules").shops.SELL_RATE) + 1e-9))
		if price >= 1 and not s.equipped and not d.get("soulbound", false) and not d.kind in ["key", "coin"]:
			out.append({"id": s.def, "uid": s.get("uid", ""), "name": d.name, "count": s.count, "price": price, "ok": true})
	return out


static func words(row: Dictionary) -> String:
	return "%s%s\n%s%s" % [row.name, "  x%d" % row.count if row.count > 1 else "", crowns_of(row.price), " each" if row.count > 1 else ""]


static func crowns_of(n: int) -> String:
	return "%d crown%s" % [n, "" if n == 1 else "s"]


func nothing() -> String:
	return "Nothing they want. Equipped and soulbound things stay with you." if selling else "Nothing for sale here."


## Buys one, or sells `n`. What there is to say about it, and whether it was done.
func deal(row: Dictionary, n := 1) -> Dictionary:
	Game.beat() # the counter is measured from the last beat
	var r := Game.at_once("sell", {"shop": id, "uid": row.uid, "n": n}) if selling else Game.at_once("buy", {"shop": id, "item": row.id, "n": n})
	if r.has("error"):
		var no := str(r.error)
		return {"done": false, "words": no if no.ends_with(".") else no + "."}
	return {"done": true, "words": "%s %s%s" % ["Sold" if selling else "Bought", "%d " % n if n > 1 else "", row.name]}
