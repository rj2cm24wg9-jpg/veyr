/** Prompts that are work done with the hands or a tool: the attack trigger does these too, and keeps on while held. */
export const isWork = (prompt: string) => /^(Gather|Mine|Excavate|Chop|Cut|Dig|Quarry|Harvest|Dress|Pick|Skin|Collect|Break)\b/.test(prompt);
