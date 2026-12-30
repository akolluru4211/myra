export function passportCaption(data: { event?: string; team?: string; contribution?: { role?: string; work?: string } | null }, publicUrl?: string) {
  const lines = [`I worked on a project at ${data.event || 'EdThon'}.`];
  if (data.team) lines.push(`Team: ${data.team}`);
  if (data.contribution?.role) lines.push(`My role: ${data.contribution.role}`);
  if (data.contribution?.work) lines.push(`My contribution: ${data.contribution.work.slice(0, 1200)}`);
  lines.push('My EdWorld Career Passport records my contribution and any published reviewer feedback.');
  if (publicUrl) lines.push(publicUrl);
  lines.push('#EdWorld #EdThon #StudentProjects #LearningByBuilding');
  return lines.join('\n\n');
}

export function certificateCaption(event: string, award: string) {
  return `I received an EdWorld Co. ${award === 'winner' ? 'winner' : 'participation'} certificate for ${event}.\n\nA step forward in building, testing and explaining real projects.\n\n#EdWorld #EdThon #StudentProjects #LearningByBuilding`;
}

export function linkedInShareUrl(publicUrl?: string) {
  // Only explicitly shared passport URLs belong in the public share dialog.
  if (publicUrl && /^https:\/\/www\.edworld\.co\.in\/ed-thon\/passports\/[a-f0-9]{64}$/.test(publicUrl)) {
    return 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(publicUrl);
  }
  return 'https://www.linkedin.com/feed/';
}
