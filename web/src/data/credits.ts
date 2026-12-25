/** Who made what, shown in the Credits panel. Every fact comes from CREDITS.md at the
 * repository root; credits.test.ts fails if a CC BY maker there is missing here.
 * Makers whose licence demands credit come first, the CC0 makers after them. */
export type Credit = {
  maker: string;
  link?: string;
  licence: { name: string; url: string };
  uses: { what: string; changed?: string; links?: { label: string; url: string }[] }[];
  note?: string;
};

const CC_BY_3 = { name: "CC BY 3.0", url: "https://creativecommons.org/licenses/by/3.0/" };
const CC_BY_4 = { name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" };
const CC0 = { name: "CC0 1.0", url: "https://creativecommons.org/publicdomain/zero/1.0/" };
const icon = (author: string, slug: string, label: string) => ({ label, url: `https://game-icons.net/1x1/${author}/${slug}.html` });

export const CREDITS: Credit[] = [
  {
    maker: "vinish.dev",
    link: "https://vinish.dev/free-3d-models/zombies",
    licence: CC_BY_4,
    uses: [
      {
        what: "The walking dead: \u201cRotten Zombie\u201d, \u201cZombie Woman\u201d and \u201cZombie Brute\u201d",
        changed: "Simplified, recoloured and weathered, re-weighted to fewer bones and packed for the game.",
      },
    ],
  },
  {
    maker: "Meshy",
    link: "https://www.meshy.ai",
    licence: CC_BY_4,
    note: "Model created with Meshy \u2013 CC BY 4.0 License. The models were resized and packed for the game; some were also simplified, repainted, rigged or animated.",
    uses: [
      { what: "Your hero and the other players" },
      { what: "Weapons, shields and tools" },
      { what: "Townsfolk of Hearthfen and Harrenvale" },
      { what: "Beasts, outlaws, raiders and the Ironclad Warlord" },
      { what: "Stevie, Lord of Burger Land" },
      { what: "Trees, rocks, crops, crystals, camp goods and the causeway battlements" },
    ],
  },
  {
    maker: "game-icons.net",
    licence: CC_BY_3,
    uses: [
      {
        what: "Crafting icons: anvil and guarded tower, by Lorc",
        changed: "Bronze versions.",
        links: [icon("lorc", "anvil", "Anvil"), icon("lorc", "guarded-tower", "Guarded Tower")],
      },
      {
        what: "Quantity buttons: plus and minus, by Badges",
        changed: "Badge circles removed and symbols tinted.",
        links: [icon("badges", "plus", "Plus"), icon("badges", "minus", "Minus")],
      },
      { what: "Materials check mark, by Delapouite", changed: "Tinted.", links: [icon("delapouite", "check-mark", "Check Mark")] },
    ],
  },
  {
    maker: "Mint",
    link: "https://mint.gg",
    licence: CC0,
    note: "Sculpts generated with AI, as their maker states.",
    uses: [
      { what: "Skeletons, grave knights, necromancers, wraiths and ghosts" },
      { what: "Goblins, redcaps, deserters, witches and the kennelmaster" },
      { what: "The Black Guard and the knights of the Keep" },
      { what: "Bram, Captain Finlay and the Grave King" },
      { what: "Wolves and hounds" },
    ],
  },
  {
    maker: "Daniel Gruginski",
    link: "https://algumacoisaqq.itch.io/fantasy-creatures-wolf-giant-rat-spider-wasp-centipede",
    licence: CC0,
    uses: [{ what: "Deer" }, { what: "How wolves and hounds move" }],
  },
  {
    maker: "Kay Lousberg (KayKit)",
    link: "https://kaylousberg.com",
    licence: CC0,
    uses: [{ what: "How people and the risen dead move and fight" }],
  },
  {
    maker: "MakeHuman team",
    licence: CC0,
    uses: [{ what: "Gloves and linings of the Keep\u2019s knights" }],
  },
  {
    maker: "Quaternius",
    link: "https://opengameart.org/content/lowpoly-medieval-weapons",
    licence: CC0,
    uses: [{ what: "Bows and the arrows they loose" }],
  },
  {
    maker: "3dassets.dev",
    link: "https://3dassets.dev/packs/swords-shields-and-melee-arms",
    licence: CC0,
    note: "AI-generated models.",
    uses: [{ what: "The seax and the steel buckler" }],
  },
];
