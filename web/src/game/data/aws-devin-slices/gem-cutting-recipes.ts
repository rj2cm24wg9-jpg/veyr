// PROPOSAL data only — not wired in, awaiting main-lane approval.

export interface GemCuttingRecipe {
  id: string;
  inputId: string;
  outputId: string;
  seconds: number;
  proposal: true;
}

export const GEM_CUTTING_RECIPES: GemCuttingRecipe[] = [
  {
    id: "gemcut_rough_ruby",
    inputId: "rough_ruby",
    outputId: "cut_ruby",
    seconds: 30,
    proposal: true,
  },
  {
    id: "gemcut_rough_sapphire",
    inputId: "rough_sapphire",
    outputId: "cut_sapphire",
    seconds: 35,
    proposal: true,
  },
  {
    id: "gemcut_rough_emerald",
    inputId: "rough_emerald",
    outputId: "cut_emerald",
    seconds: 40,
    proposal: true,
  },
  {
    id: "gemcut_rough_diamond",
    inputId: "rough_diamond",
    outputId: "cut_diamond",
    seconds: 60,
    proposal: true,
  },
];
