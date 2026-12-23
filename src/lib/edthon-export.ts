type Participant = Record<string, unknown>;

export function groupEdthonParticipants(rows: Participant[]): Participant[] {
  const teams = new Map<string, Participant[]>();
  rows.forEach((row, index) => {
    const key = String(row.entry_id ?? `unknown-${index}`);
    const members = teams.get(key) ?? [];
    members.push(row);
    teams.set(key, members);
  });
  const sorted = Array.from(teams.entries()).sort(([idA, a], [idB, b]) =>
    String(a[0].team_name ?? "").localeCompare(String(b[0].team_name ?? "")) || idA.localeCompare(idB));
  return sorted.flatMap(([, members], index) => {
    members.sort((a, b) => Number(b.role === "Lead") - Number(a.role === "Lead") || String(a.email ?? "").localeCompare(String(b.email ?? "")));
    const lead = members.find(member => member.role === "Lead");
    return members.map(member => ({
      ...member,
      team_number: index + 1,
      team_name: member.team_name || "Solo registration",
      team_size: members.length,
      verified_members: members.filter(member => member.verified === true).length,
      lead_name: lead?.name ?? "",
      lead_email: lead?.email ?? "",
    }));
  });
}
