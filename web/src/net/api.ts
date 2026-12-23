/**
 * The realm functions a client may call. server/schema.sql grants exactly these to the public
 * roles (rpc.test.mjs checks the two lists agree); everything else is internal.
 */
export const REALM_API = [
  "vm_register", "vm_profile", "vm_create_character", "vm_import_character", "vm_delete_character", "vm_character",
  "vm_create_world", "vm_join", "vm_enter", "vm_heartbeat", "vm_leave", "vm_gather", "vm_craft", "vm_equip", "vm_use", "vm_trade",
  "vm_loot", "vm_world_flag", "vm_char_flag", "vm_member_flag", "vm_boss_hit", "vm_boss_reset", "vm_died",
  "vm_leave_world", "vm_kick", "vm_rest", "vm_delete_world",
  "vm_quest", "vm_quest_sync", "vm_buy", "vm_sell", "vm_travel", "vm_shrine_rest", "vm_enchant",
  "vm_mine", "vm_claim_runner", "vm_peer_sessions", "vm_mob_engage", "vm_mob_killed", "vm_mob_reward", "vm_boss_rules", "vm_down", "vm_revive_start", "vm_revive_finish", "vm_revive_cancel", "vm_down_status", "vm_encounter_join", "vm_parry",
  "vm_content",
  "vm_xchg_open", "vm_xchg_offer", "vm_xchg_accept", "vm_xchg_cancel", "vm_xchg_status", "vm_drop", "vm_pickup", "vm_ground_near",
  "vm_talent", "vm_mark_note", "vm_progress_sync",
  "vm_pantry_list", "vm_pantry",
];
