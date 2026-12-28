extends Suite
## A controller always has a row lit, and the ends meet.

func _rows(n: int) -> Array[Button]:
	var list := VBoxContainer.new()
	add_child(list)
	var rows: Array[Button] = []
	for i in n:
		var b := Button.new()
		b.text = str(i)
		list.add_child(b)
		rows.append(b)
	return rows

func test_chain_wraps_and_stays_in_its_column() -> void:
	var rows := _rows(3)
	MenuFocus.chain(rows)
	check(rows[0].focus_neighbor_top == rows[2].get_path(), "top wraps to last")
	check(rows[2].focus_neighbor_bottom == rows[0].get_path(), "bottom wraps to first")
	check(rows[1].focus_neighbor_left == rows[1].get_path(), "sideways stays put")
	check(rows[0].action_mode == BaseButton.ACTION_MODE_BUTTON_PRESS, "A acts as it goes down")

func test_chain_without_round_stops_at_ends() -> void:
	var rows := _rows(2)
	MenuFocus.chain(rows, false)
	check(rows[0].focus_neighbor_top == rows[0].get_path(), "first stays")
	check(rows[1].focus_neighbor_bottom == rows[1].get_path(), "last stays")

func test_keep_lights_a_row() -> void:
	var rows := _rows(2)
	var list := rows[0].get_parent()
	check(MenuFocus.keep(list), "focus put back")
	check(list.get_viewport().gui_get_focus_owner() == rows[0], "first row lit")
	check(not MenuFocus.keep(list), "already lit, left alone")
