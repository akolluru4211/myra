interface Listing {
  title?: string;
  company?: string;
  description?: string;
  sourceName?: string;
  externalUrl?: string;
  isStale?: boolean;
  applicationDeadline?: string;
  expiresAt?: string;
}

const marketplace = /\b(?:unstop|devpost|devfolio|internshala|hackerearth|hack2skill|dare2compete|naukri|foundit)\b/i;

export function studentListingAllowed(job: Listing, now = Date.now()) {
  if (job.isStale || [job.title, job.company, job.description, job.sourceName, job.externalUrl]
    .some(value => value && marketplace.test(value))) return false;
  if (job.externalUrl) {
    try {
      const url = new URL(job.externalUrl);
      if (url.protocol !== "https:" || url.username || url.password || marketplace.test(url.hostname)) return false;
    } catch {
      return false;
    }
  }
  return [job.applicationDeadline, job.expiresAt].every(date => {
    if (!date) return true;
    const end = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date + "T23:59:59.999Z" : date;
    return Date.parse(end) > now;
  });
}
