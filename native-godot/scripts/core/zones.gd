class_name Zones
## The web game keeps every land on one long x line (ZoneDef.ox); native positions are a zone plus zone-local
## coordinates. These turn one into the other and answer what stands in a zone. Data: tables "zones", "zone_spans".

## zone -> [portals] and zone -> [stations], built once on first use.
static var _portals: Dictionary = {}
static var _stations: Dictionary = {}
static var _none: Array = []


## The zone's row: id, name, sub, indoor, ox, bounds (local), music, level. Empty for an unknown id.
static func def(zone: String) -> Dictionary:
	return GameData.table("zones").get(zone, {})


## The zone a web world x falls in, by zoneAt's own thresholds.
static func at(world_x: float) -> String:
	var spans: Array = GameData.rows("zone_spans")
	for i in range(spans.size() - 1, -1, -1):
		if world_x >= spans[i].from:
			return spans[i].zone
	return spans[0].zone


## A web world x as [zone, local_x]. For reading data, not for every frame.
static func split(world_x: float) -> Array:
	var zone: String = at(world_x)
	return [zone, world_x - float(def(zone).ox)]


## A zone-local x back on the web's one line, for the realm and saves.
static func world_x(zone: String, x: float) -> float:
	return x + float(def(zone).ox)


static func is_cave(zone: String) -> bool:
	return GameData.table("caves").has(zone)


## Ways out of a zone. `world` is "solo" or "realm": the two differ.
static func portals_of(zone: String, world := "solo") -> Array:
	if _portals.is_empty():
		for p: Dictionary in GameData.rows("portals"):
			for w: String in p.where:
				var key: String = w + ":" + String(p.from)
				if not _portals.has(key):
					_portals[key] = []
				_portals[key].append(p)
	return _portals.get(world + ":" + zone, _none)


## Benches, forges, fires and stalls standing in a zone.
static func stations_of(zone: String) -> Array:
	if _stations.is_empty():
		for s: Dictionary in GameData.rows("stations"):
			if not _stations.has(s.zone):
				_stations[s.zone] = []
			_stations[s.zone].append(s)
	return _stations.get(zone, _none)
