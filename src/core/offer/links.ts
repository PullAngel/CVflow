/** Job links: telling whether two addresses point at the same posting. */

/** Host and path in a comparable form; empty when it is not a web address. */
export function normalizeLink(url: string): string {
  try {
    const u = new URL(String(url).trim());
    if (!/^https?:$/.test(u.protocol)) return "";
    let host = u.hostname.toLowerCase().replace(/^www\./, "");
    // "ar.linkedin.com" is "linkedin.com": a country prefix is the same site.
    if (/^[a-z]{2}\.[^.]+\.[a-z.]+$/.test(host)) host = host.slice(3);
    return host + u.pathname.replace(/\/+$/, "").toLowerCase();
  } catch {
    return "";
  }
}

/** LinkedIn posting id, from /jobs/view/123, /jobs/view/title-123 or ?currentJobId=123. */
export function linkedinId(url: string): string {
  try {
    const u = new URL(String(url).trim());
    if (!/(^|\.)linkedin\.com$/i.test(u.hostname)) return "";
    const current = u.searchParams.get("currentJobId");
    if (current && /^\d+$/.test(current)) return current;
    const m = /\/jobs\/view\/(?:[^/]*?-)?(\d{6,})/.exec(u.pathname);
    return m ? m[1] : "";
  } catch {
    return "";
  }
}

export function canonicalLink(url: string): string {
  const id = linkedinId(url);
  return id ? `https://www.linkedin.com/jobs/view/${id}/` : String(url).trim();
}

export function sameJob(a: string, b: string): boolean {
  const ia = linkedinId(a);
  const ib = linkedinId(b);
  if (ia && ib) return ia === ib;
  const na = normalizeLink(a);
  return !!na && na === normalizeLink(b);
}
