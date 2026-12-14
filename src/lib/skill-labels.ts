export function skillLabels(skills: unknown): string[] {
  if (!Array.isArray(skills)) return [];
  const labels = new Set<string>();
  for (const skill of skills) {
    const candidates = typeof skill === "string" ? [skill] : [skill?.name, skill?.id];
    const label = candidates.find(value => typeof value === "string" && value.trim());
    if (label) labels.add(label.trim());
  }
  return Array.from(labels);
}
