// Data minimisation: only contact, skills and motivation are collected. Do not add location or demographic fields.
export const volunteerMessageFields: readonly [string, string][] = [
  ["phone", "Phone"], ["skills", "Skills"], ["availability", "Availability"], ["motivation", "Motivation"],
];

export function buildVolunteerMessage(read: (name: string) => string) {
  return volunteerMessageFields.map(([name, label]) => `${label}: ${read(name) || "—"}`).join("\n");
}
