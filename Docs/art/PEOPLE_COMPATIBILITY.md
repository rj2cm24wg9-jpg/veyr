# Do the people and the armour fit each other?

The five playable people and the nine suits of armour, put together in the game's own code and measured in every move.
Measured on 25 December 2026 on the model files and the cut rule (`people-cut.ts`) of commit `4a870bad`: all five people and nine suits, near and light.

## What was tested

- **Characters:** Hallam, Edric, Aldric, Corin, Isolde.
- **Sets:** leather, iron, steel, hound, grave, blackened, bronze, silver, gilded. Every other piece of armour in the item list is drawn as one of these nine (`suitCode` in `web/src/game/play/wardrobe.ts`; a test holds each item to a suit whose files exist). Sets that have not been made yet are not covered.
- **Slots:** head, chest, hands, legs, feet.
- **Outfits:** every full suit on every person, near and light versions, and their own clothes in both (100); every piece alone on every person (225); 121 mixed outfits, each on one person, chosen so that every piece, an empty slot included, meets every other piece of every other slot once. The gold circlet is in the mixed outfits' codes but its fit is not measured.
- **Moves:** standing, walking, running, sprinting, two light attacks, heavy attack, thrust, block, gathering, dodge roll, being hit, dying, riding, drawing a bow; and with both hands on one haft: greatsword cut and overhead blow, spear thrust, staff blow, mining with a pick, felling with an axe, guarding with a greatsword, and standing with a staff. Played at 60 steps a second as the game plays them and looked at up to five times each (at most twice for the light, single and mixed sets).
- **Views:** front, back, left and right, eight degrees from above, 448 pixels square, about 23,000 pixels to a figure. Single and mixed outfits are seen from two sides at a time, in turn.

446 of 446 dressed people, 54232 looks.

## How it is measured

Each look is drawn as numbers instead of colours: which section of which model, and how far away.

- **Wearer through:** the wearer shows where the outside of a piece worn over that part lies just behind, inside the body.
- **Inside open:** a thin rod along each bone can be seen. Wherever one shows, there is a hole.
- **Legs through what hangs over them:** a leg piece through the skirt of a breastplate or the wearer's own tunic, or the wearer's trousers through their own boots.

All are given as per cent of the figure's pixels, and the tables show the worst single look, not the average. The limit is **0.3 per cent** for each, about 70 pixels of a figure that fills the picture. It is a line to sort by, not a promise that nothing is visible below it.

Rolling and lying dead are kept apart: open hems are looked into from below there, for half a second or once.

## Results

### Full suits, near, standing, moving, fighting, riding: worst look, wearer through / inside open

| suit | hallam | edric | aldric | corin | isolde |
| --- | --- | --- | --- | --- | --- |
| leather | 0.05 / 0.27 | 0.05 / 0.28 | 0.09 / 0.28 | 0.05 / 0.31 | 0.14 / 0.22 |
| iron | 0.12 / 0.07 | 0.11 / 0.03 | 0.14 / 0.07 | 0.09 / 0.02 | 0.19 / 0.20 |
| steel | 0.03 / 0.14 | 0.04 / 0.15 | 0.05 / 0.16 | 0.06 / 0.18 | 0.08 / 0.13 |
| hound | 0.44 / 0.04 | 0.26 / 0.03 | 0.30 / 0.03 | 0.40 / 0.03 | 0.40 / 0.03 |
| blackened | 0.22 / 0.19 | 0.28 / 0.17 | 0.18 / 0.16 | 0.19 / 0.19 | 0.24 / 0.13 |
| grave | 0.05 / 0.09 | 0.06 / 0.08 | 0.07 / 0.10 | 0.06 / 0.12 | 0.09 / 0.12 |
| bronze | 0.04 / 0.18 | 0.07 / 0.18 | 0.06 / 0.17 | 0.06 / 0.19 | 0.04 / 0.18 |
| silver | 0.18 / 0.07 | 0.16 / 0.08 | 0.19 / 0.08 | 0.13 / 0.12 | 0.12 / 0.22 |
| gilded | 0.06 / 0.02 | 0.07 / 0.03 | 0.05 / 0.04 | 0.13 / 0.06 | 0.05 / 0.02 |
| own clothes | 0.00 / 0.11 | 0.00 / 0.10 | 0.00 / 0.08 | 0.00 / 0.09 | 0.00 / 0.16 |

### Full suits, near, rolling or fallen: worst look, wearer through / inside open

| suit | hallam | edric | aldric | corin | isolde |
| --- | --- | --- | --- | --- | --- |
| leather | 0.04 / 0.09 | 0.04 / 0.11 | 0.07 / 0.08 | 0.06 / 0.10 | 0.03 / 0.13 |
| iron | 0.12 / 0.05 | 0.10 / 0.04 | 0.15 / 0.03 | 0.10 / 0.02 | 0.01 / 0.01 |
| steel | 0.01 / 0.05 | 0.01 / 0.05 | 0.02 / 0.06 | 0.01 / 0.10 | 0.02 / 0.09 |
| hound | 0.39 / 0.09 | 0.26 / 0.12 | 0.28 / 0.04 | 0.39 / 0.17 | 0.39 / 0.26 |
| blackened | 0.12 / 0.54 | 0.19 / 0.50 | 0.14 / 0.55 | 0.08 / 0.54 | 0.04 / 0.46 |
| grave | 0.03 / 0.40 | 0.04 / 0.29 | 0.02 / 0.50 | 0.07 / 0.28 | 0.01 / 0.53 |
| bronze | 0.05 / 0.27 | 0.06 / 0.32 | 0.05 / 0.28 | 0.05 / 0.45 | 0.01 / 0.24 |
| silver | 0.10 / 0.26 | 0.09 / 0.24 | 0.11 / 0.25 | 0.08 / 0.24 | 0.07 / 0.14 |
| gilded | 0.04 / 0.55 | 0.05 / 0.57 | 0.03 / 0.62 | 0.02 / 0.70 | 0.01 / 1.58 |
| own clothes | 0.00 / 0.24 | 0.00 / 0.16 | 0.00 / 0.28 | 0.00 / 0.11 | 0.00 / 0.02 |

### Full suits, light versions, standing, moving, fighting, riding: worst look, wearer through / inside open

| suit | hallam | edric | aldric | corin | isolde |
| --- | --- | --- | --- | --- | --- |
| leather | 0.13 / 0.28 | 0.13 / 0.28 | 0.17 / 0.28 | 0.16 / 0.29 | 0.12 / 0.20 |
| iron | 0.21 / 0.04 | 0.24 / 0.04 | 0.24 / 0.04 | 0.27 / 0.05 | 0.18 / 0.09 |
| steel | 0.08 / 0.04 | 0.07 / 0.05 | 0.11 / 0.04 | 0.09 / 0.06 | 0.07 / 0.06 |
| hound | 0.33 / 0.00 | 0.32 / 0.02 | 0.28 / 0.00 | 0.45 / 0.00 | 0.45 / 0.03 |
| blackened | 0.14 / 0.14 | 0.11 / 0.13 | 0.09 / 0.14 | 0.09 / 0.13 | 0.06 / 0.11 |
| grave | 0.08 / 0.14 | 0.09 / 0.14 | 0.10 / 0.12 | 0.11 / 0.13 | 0.07 / 0.11 |
| bronze | 0.08 / 0.24 | 0.11 / 0.27 | 0.09 / 0.24 | 0.09 / 0.35 | 0.08 / 0.30 |
| silver | 0.10 / 0.09 | 0.11 / 0.11 | 0.10 / 0.06 | 0.06 / 0.07 | 0.06 / 0.19 |
| gilded | 0.05 / 0.03 | 0.06 / 0.04 | 0.08 / 0.04 | 0.05 / 0.07 | 0.10 / 0.02 |
| own clothes | 0.00 / 0.28 | 0.00 / 0.44 | 0.00 / 0.13 | 0.00 / 0.67 | 0.00 / 0.36 |

### Full suits, light versions, rolling or fallen: worst look, wearer through / inside open

| suit | hallam | edric | aldric | corin | isolde |
| --- | --- | --- | --- | --- | --- |
| leather | 0.03 / 0.26 | 0.01 / 0.23 | 0.00 / 0.33 | 0.01 / 0.19 | 0.01 / 0.24 |
| iron | 0.03 / 0.05 | 0.02 / 0.07 | 0.01 / 0.03 | 0.01 / 0.23 | 0.02 / 0.24 |
| steel | 0.00 / 0.01 | 0.00 / 0.04 | 0.00 / 0.01 | 0.00 / 0.08 | 0.00 / 0.08 |
| hound | 0.33 / 0.20 | 0.28 / 0.22 | 0.25 / 0.17 | 0.43 / 0.28 | 0.53 / 0.23 |
| blackened | 0.03 / 0.24 | 0.04 / 0.21 | 0.04 / 0.19 | 0.07 / 0.23 | 0.01 / 0.43 |
| grave | 0.01 / 0.09 | 0.01 / 0.09 | 0.01 / 0.34 | 0.01 / 0.15 | 0.00 / 0.40 |
| bronze | 0.07 / 0.41 | 0.05 / 0.44 | 0.04 / 0.40 | 0.05 / 0.55 | 0.03 / 0.37 |
| silver | 0.13 / 0.23 | 0.07 / 0.20 | 0.09 / 0.29 | 0.06 / 0.19 | 0.02 / 0.31 |
| gilded | 0.01 / 0.60 | 0.00 / 0.64 | 0.01 / 0.52 | 0.00 / 1.25 | 0.00 / 1.61 |
| own clothes | 0.00 / 0.49 | 0.00 / 0.37 | 0.00 / 0.58 | 0.00 / 0.91 | 0.00 / 0.54 |

### One piece alone, not rolling or fallen: worst look over all five people, wearer through / inside open

| suit | head | chest | hands | legs | feet |
| --- | --- | --- | --- | --- | --- |
| leather | 0.00 / 0.12 | 0.39 / 0.15 | 0.08 / 0.12 | 0.00 / 0.57 | 1.03 / 0.04 |
| iron | 0.07 / 0.12 | 0.34 / 0.14 | 0.02 / 0.12 | 0.00 / 0.17 | 0.61 / 0.12 |
| steel | 0.01 / 0.11 | 0.51 / 0.15 | 0.08 / 0.12 | 0.00 / 0.03 | 0.33 / 0.12 |
| hound | 0.74 / 0.12 | 0.43 / 0.14 | 0.12 / 0.12 | 0.00 / 0.08 | 0.55 / 0.02 |
| blackened | 0.01 / 0.11 | 0.22 / 0.16 | 0.15 / 0.12 | 0.00 / 0.03 | 0.98 / 0.12 |
| grave | 0.00 / 0.12 | 0.58 / 0.15 | 0.17 / 0.12 | 0.00 / 0.03 | 0.77 / 0.12 |
| bronze | 0.02 / 0.12 | 0.79 / 0.19 | 0.04 / 0.12 | 0.00 / 0.49 | 0.64 / 0.13 |
| silver | 0.12 / 0.12 | 0.37 / 0.15 | 0.05 / 0.12 | 0.00 / 0.06 | 0.73 / 0.13 |
| gilded | 0.01 / 0.12 | 0.08 / 0.14 | 0.12 / 0.12 | 0.00 / 0.04 | 0.90 / 0.13 |

### Leg piece through the skirt or tunic over it, or legs through the wearer's boots, not rolling or fallen: worst look

| leg piece | alone, under the wearer's own tunic | in its full suit | the same, light | under another suit's skirt |
| --- | --- | --- | --- | --- |
| leather | 0.08 | 0.18 | 1.31 | 0.11 |
| iron | 0.18 | 1.00 | 0.91 | 0.85 |
| steel | 0.10 | 0.64 | 0.57 | 0.63 |
| hound | 0.09 | 0.05 | 0.02 | 0.08 |
| blackened | 0.08 | 0.10 | 0.10 | 0.17 |
| grave | 0.19 | 0.17 | 0.20 | 0.25 |
| bronze | 0.24 | 0.20 | 0.29 | 0.19 |
| silver | 0.09 | 0.11 | 0.15 | 0.12 |
| gilded | 0.36 | 0.23 | 0.08 | 0.34 |
| the wearer's own trousers |  | 0.21 | 0.13 |  |

### Looks over the limit

| set | moves | dressed | wearer over 0.3% | worst | leg over 0.3% | worst | inside over 0.3% | worst |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| full | all other | 50 | 132 | 0.44 | 868 | 1.00 | 1 | 0.31 |
| full | rolling, fallen | 50 | 6 | 0.39 | 83 | 1.49 | 27 | 1.58 |
| light | all other | 50 | 49 | 0.45 | 582 | 1.31 | 8 | 0.67 |
| light | rolling, fallen | 50 | 4 | 0.53 | 82 | 2.45 | 30 | 1.61 |
| single | all other | 225 | 1660 | 1.03 | 1 | 0.36 | 59 | 0.57 |
| single | rolling, fallen | 225 | 174 | 2.46 | 0 | 0.18 | 15 | 1.21 |
| mixed | all other | 121 | 1348 | 1.13 | 62 | 0.85 | 65 | 0.58 |
| mixed | rolling, fallen | 121 | 108 | 2.15 | 7 | 0.75 | 31 | 1.00 |

### By move, all of the above: worst look

| move | wearer through | leg through | inside open |
| --- | --- | --- | --- |
| stand | 0.95 | 0.59 | 0.54 |
| walk | 1.04 | 0.85 | 0.49 |
| run | 0.84 | 1.08 | 0.46 |
| sprint | 1.13 | 1.31 | 0.67 |
| light1 | 0.82 | 0.84 | 0.27 |
| light2 | 0.80 | 0.59 | 0.27 |
| heavy | 0.82 | 0.60 | 0.28 |
| thrust | 0.76 | 0.64 | 0.39 |
| block | 0.91 | 0.56 | 0.55 |
| gather | 0.91 | 0.53 | 0.57 |
| dodge | 2.46 | 2.45 | 1.25 |
| hurt | 0.83 | 0.55 | 0.43 |
| dead | 0.98 | 0.94 | 1.61 |
| riding | 0.98 | 0.58 | 0.45 |
| bow | 0.78 | 0.58 | 0.29 |
| greatsword | 0.85 | 0.86 | 0.31 |
| overhead | 0.88 | 0.63 | 0.29 |
| spear | 0.89 | 0.60 | 0.34 |
| staff | 0.79 | 0.61 | 0.43 |
| mining | 0.86 | 0.62 | 0.29 |
| felling | 0.81 | 0.53 | 0.58 |
| guard, two hands | 0.96 | 0.57 | 0.57 |
| staff, standing | 0.96 | 0.60 | 0.54 |

### What still shows

The pictures of the twenty-four worst looks were looked at (standing, moving, fighting, riding). The rolling and fallen looks are numbers only. Outside a roll and death nothing reaches 1.4 per cent; an earlier measuring, on 24 December, had 14.6.

- **One's own boot shafts over a suit's low shoe**, up to 1.0 per cent, in every outfit where a suit's shoes are worn without its leg piece: the shaft of the leather boot ends over the shoe. It looks as it should.
- **A trouser knee over the rim of a tall boot** in a sprint: leather boots 1.0, hound boots 0.6. It looks like trousers bagging over the boot.
- **Knees at the front of the skirt in a sprint**: iron 1.0, leather's light version 1.3, steel in a thrust 0.6. For a few hundredths of a second in each stride a thigh plate shows through the cloth or the tasset that hangs over it.
- **One's own thigh at the slit of a skirt**, a breastplate worn alone over trousers: bronze 0.8, grave 0.6.
- **Hound hood**: 0.4 to 0.7. The edge of the shadowed lining around the face, not the face coming through cloth.
- **Behind the thigh**: leather and bronze leg pieces are wide at the top. Worn without the breastplate one looks a finger's breadth into them when an arm is lifted, 0.5 to 0.6.
- **The light version of one's own clothes**: 0.7 at Corin's heel in a sprint.
- **Rolling**: legs through the skirt that hangs over them, up to 2.5 per cent from behind, a breastplate worn alone or the light iron suit.
- **Lying dead**: up to 1.6 per cent of the inside of the gilded suit on Isolde, seen from below.

## What this does not tell

- Of one piece of armour through another only leg pieces through skirts are counted; a sleeve through a gauntlet of another suit is not.
- Shields, weapons, rings and the circlet are not measured; first-person hands are not part of it.
- The personal ways of standing with empty hands (`stance` in `people-skin.ts`) were not set in this run: everybody stood the plain way.
- Other angles than the four, and moves blended into each other, were not looked at.
- It counts pixels. Whether a suit looks right is for eyes.

## Run it again

```sh
cd web
npx vite --host 127.0.0.1 --port 5180 --strictPort     # in a copy nobody edits meanwhile
node scripts/people/matrix.mjs run full 1/8 <folder>   # full, light, single or mixed; one of so many parts, about a minute each
node scripts/people/matrix.mjs report <folder>         # table.md, worst.json and pictures of the worst looks
```

`people-cut.test.ts` (every one of the 110,000 outfits), `people.assets.test.ts` (the shipped files) and `wardrobe.test.ts` (items to suits) in `web/src/game` run with the unit tests.
