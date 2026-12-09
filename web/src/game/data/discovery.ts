import { ZONES, toLocal, type ZoneDef, type ZoneId } from "./zones.ts";

export const SURVEY_SIZE = 32;
const CELL_COUNT = SURVEY_SIZE ** 2;
const BYTE_COUNT = CELL_COUNT / 8;
const HEX = /^[0-9a-f]+$/i;

export type Discovery = Partial<Record<ZoneId, string>>;
type Bounds = ZoneDef["bounds"];

export function decodeSurvey(encoded?: string): Uint8Array {
  const bytes = new Uint8Array(BYTE_COUNT);
  if (typeof encoded !== "string" || encoded.length !== BYTE_COUNT * 2 || !HEX.test(encoded)) return bytes;
  for (let i = 0; i < BYTE_COUNT; i++) bytes[i] = Number.parseInt(encoded.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

export function encodeSurvey(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function cellRevealed(bytes: Uint8Array, col: number, row: number): boolean {
  if (col < 0 || row < 0 || col >= SURVEY_SIZE || row >= SURVEY_SIZE) return false;
  const i = row * SURVEY_SIZE + col;
  return (bytes[i >> 3] & (1 << (i & 7))) !== 0;
}

const axisCell = (value: number, min: number, max: number) =>
  Math.max(0, Math.min(SURVEY_SIZE - 1, Math.floor((value - min) * SURVEY_SIZE / (max - min))));

export function pointRevealed(bytes: Uint8Array, b: Bounds, x: number, z: number): boolean {
  if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) return false;
  return cellRevealed(bytes, axisCell(x, b.minX, b.maxX), axisCell(z, b.minZ, b.maxZ));
}

export function exploredPercent(bytes: Uint8Array): number {
  let count = 0;
  for (let byte of bytes) while (byte) { count++; byte &= byte - 1; }
  return Math.floor(count * 100 / CELL_COUNT);
}

/** Reveals cells around a position in world metres, without writing when the survey is unchanged. */
export function revealSurvey(survey: Discovery, zone: ZoneId, worldX: number, worldZ: number, radius = 26): boolean {
  if (![worldX, worldZ, radius].every(Number.isFinite) || radius < 0) return false;
  const b = ZONES[zone].bounds;
  const local = toLocal(zone, worldX, worldZ);
  const x = Math.max(b.minX, Math.min(local.x, b.maxX));
  const z = Math.max(b.minZ, Math.min(local.z, b.maxZ));
  const dx = (b.maxX - b.minX) / SURVEY_SIZE;
  const dz = (b.maxZ - b.minZ) / SURVEY_SIZE;
  const ownCol = axisCell(x, b.minX, b.maxX);
  const ownRow = axisCell(z, b.minZ, b.maxZ);
  const bytes = decodeSurvey(survey[zone]);
  let expanded = false;
  for (let row = axisCell(z - radius, b.minZ, b.maxZ); row <= axisCell(z + radius, b.minZ, b.maxZ); row++) {
    for (let col = axisCell(x - radius, b.minX, b.maxX); col <= axisCell(x + radius, b.minX, b.maxX); col++) {
      if (cellRevealed(bytes, col, row)) continue;
      const cx = b.minX + (col + 0.5) * dx - x;
      const cz = b.minZ + (row + 0.5) * dz - z;
      if ((col !== ownCol || row !== ownRow) && cx * cx + cz * cz > radius * radius) continue;
      const i = row * SURVEY_SIZE + col;
      bytes[i >> 3] |= 1 << (i & 7);
      expanded = true;
    }
  }
  if (expanded) survey[zone] = encodeSurvey(bytes);
  return expanded;
}
