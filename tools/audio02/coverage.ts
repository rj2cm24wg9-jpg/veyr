/** Prints which stems each SFX cue resolves to. Run: node --experimental-strip-types tools/audio02/coverage.ts [inventory.json] */
import { readFileSync } from 'node:fs';
import { coverageReport, type Inventory } from '../../web/src/audio/audio02/sfxCatalog.ts';
import { SFX_PINS } from '../../web/src/audio/audio02/sfxPins.config.ts';

const path = process.argv[2] ?? 'web/src/audio/audio02/audioInventory.generated.json';
const inv = JSON.parse(readFileSync(path, 'utf8')) as Inventory;
console.log(coverageReport(inv, SFX_PINS));
