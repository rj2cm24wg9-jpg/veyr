class_name MenuFocus
extends RefCounted
## Moving through a list with a stick or D-pad.


static func buttons(list: Node) -> Array[Button]:
	var out: Array[Button] = []
	for c in list.get_children():
		if c is Button and not c.is_queued_for_deletion() and c.focus_mode != Control.FOCUS_NONE:
			out.append(c)
	return out


## One column. Sideways stays put, so a push that is a little off never jumps. With `round` the ends meet; without it
## a push past the end goes nowhere.
static func chain(rows: Array[Button], round_ := true) -> void:
	for i in rows.size():
		var b := rows[i]
		var up := i - 1 if i > 0 else (rows.size() - 1 if round_ else 0)
		var down := i + 1 if i < rows.size() - 1 else (0 if round_ else i)
		b.focus_neighbor_top = rows[up].get_path()
		b.focus_neighbor_bottom = rows[down].get_path()
		b.focus_previous = rows[up].get_path()
		b.focus_next = rows[down].get_path()
		b.focus_neighbor_left = b.get_path()
		b.focus_neighbor_right = b.get_path()
		at_once(b)


## A acts as it goes down, as in the web game. Waiting for it to come up loses the choice when the other thumb is on the
## D-pad again before that, or when news has the page drawn anew.
static func at_once(b: Button) -> void:
	b.action_mode = BaseButton.ACTION_MODE_BUTTON_PRESS


## Something must always be lit, or a controller has nothing to press. True if it had to be put back.
static func keep(list: Node, at := 0) -> bool:
	var owner_ := list.get_viewport().gui_get_focus_owner()
	if owner_ and owner_.is_visible_in_tree():
		return false
	var rows := buttons(list)
	if rows.is_empty():
		for c in list.get_children():
			if keep(c, at):
				return true
		return false
	rows[clampi(at, 0, rows.size() - 1)].grab_focus()
	return true
