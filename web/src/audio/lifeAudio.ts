import type { At } from "./audio02/engineBridge.ts";

export type UiAudioEvent = { type:
  | "click" | "hover" | "open" | "close" | "bag-open" | "bag-close"
  | "equip" | "hotbar" | "loot" | "coin" | "buy" | "sell"
  | "quest-accept" | "quest-complete" | "level-up" | "mark-earned"
  | "codex-discovery" | "error" | "notification"
};

export type GatherAudioEvent = {
  type: "wood-chop" | "tree-fall" | "herb-pick" | "fish-catch" | "skin";
  at?: At;
};

export type CraftAudioEvent = {
  station: "workbench" | "forge" | "anvil" | "alchemy" | "tanning" | "cooking";
  type: "start" | "success" | "fail";
  at?: At;
};

export const LIFE_SFX = {
  life_ui_click: 1,
  life_ui_hover: 1,
  life_ui_open: 1,
  life_ui_close: 1,
  life_ui_equip: 1,
  life_ui_loot: 1,
  life_ui_trade: 1,
  life_ui_quest: 1,
  life_ui_quest_complete: 1,
  life_ui_level: 1,
  life_ui_codex: 1,
  life_ui_error: 1,
  life_ui_notify: 1,
  life_gather_chop: 1,
  life_gather_fall: 1,
  life_gather_herb: 1,
  life_gather_fish: 1,
  life_gather_skin: 1,
  life_craft_workbench: 1,
  life_craft_forge: 1,
  life_craft_alchemy: 1,
  life_craft_cooking: 1,
  life_craft_success: 1,
} as const;

export type LifeSfxId = keyof typeof LIFE_SFX;
