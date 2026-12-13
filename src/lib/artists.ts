/** Artist page path. Names are used as written ("陈苛铭DiorGoFlex"), URL-encoded. */
export function artistHref(name: string): string {
  return `/artists/${encodeURIComponent(name.replace(/\s+/g, ' ').trim())}`;
}

/** The artist name from an /artists/[name] route segment. */
export function artistFromParam(param: string): string {
  let name = param;
  try {
    name = decodeURIComponent(param);
  } catch {
    // keep the raw segment
  }
  return name.replace(/\s+/g, ' ').trim().slice(0, 80);
}
