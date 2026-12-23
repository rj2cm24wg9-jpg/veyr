import { capacityLabel } from "./buildHelp";

// Capacity readout (builder pieces, chest slots): count / limit,
// announced with what the numbers mean. The label is computed once
// for aria-label and title.
export function Capacity({ count, limit, unit }: { count: number; limit: number; unit: string }) {
  const label = capacityLabel(count, limit, unit);
  return <span role="img" aria-label={label} title={label}>{count} / {limit}</span>;
}
