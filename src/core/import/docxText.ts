/**
 * Plain text out of a .docx, on the device. A .docx is a zip of XML, and the
 * platform can already inflate it (DecompressionStream), so no library.
 */
const readable = (name: string) => /^word\/(header\d*|document|footer\d*)\.xml$/.test(name);
/** Contact details often live in the header, so it goes first. */
const rank = (name: string) => (name.includes("header") ? 0 : name.includes("document") ? 1 : 2);

async function inflate(data: Uint8Array): Promise<string> {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Response(stream).text();
}

export function xmlToText(xml: string): string {
  return xml
    .replace(/<w:(tab|br)\b[^>]*\/>/g, " ")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

/** The entries of a zip: name, how each is stored and its (still compressed) bytes. */
function zipEntries(buffer: ArrayBuffer): { name: string; method: number; data: Uint8Array }[] {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const invalid = () => new Error("No pude leer el archivo. ¿Es un .docx válido? También puedes pegar el texto.");

  // The central directory is located from the record at the end of the zip.
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw invalid();

  const entries: { name: string; method: number; data: Uint8Array }[] = [];
  let entry = view.getUint32(end + 16, true);
  for (let i = 0; i < view.getUint16(end + 10, true); i++) {
    const method = view.getUint16(entry + 10, true);
    const size = view.getUint32(entry + 20, true);
    const nameLength = view.getUint16(entry + 28, true);
    const local = view.getUint32(entry + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(entry + 46, entry + 46 + nameLength));
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    entries.push({ name, method, data: bytes.subarray(start, start + size) });
    entry += 46 + nameLength + view.getUint16(entry + 30, true) + view.getUint16(entry + 32, true);
  }
  return entries;
}

export async function docxToText(
  buffer: ArrayBuffer, unzip: (data: Uint8Array) => Promise<string> = inflate,
): Promise<string> {
  const invalid = () => new Error("No pude leer el archivo. ¿Es un .docx válido? También puedes pegar el texto.");
  const parts: { name: string; text: string }[] = [];
  for (const e of zipEntries(buffer)) {
    if (!readable(e.name)) continue;
    const xml = e.method === 0 ? new TextDecoder().decode(e.data) : await unzip(e.data);
    parts.push({ name: e.name, text: xmlToText(xml) });
  }

  const text = parts
    .sort((a, b) => rank(a.name) - rank(b.name))
    .map((p) => p.text)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!text) throw invalid();
  return text;
}

const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };

async function inflateBytes(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** The pictures stored in a .docx (its media folder), at most a few, for finding the person's photo. */
export async function docxImages(
  buffer: ArrayBuffer, unzip: (data: Uint8Array) => Promise<Uint8Array> = inflateBytes,
): Promise<{ name: string; mime: string; bytes: Uint8Array }[]> {
  const found: { name: string; mime: string; bytes: Uint8Array }[] = [];
  for (const e of zipEntries(buffer)) {
    const ext = /^word\/media\/[^/]+\.(png|jpe?g|webp)$/i.exec(e.name)?.[1]?.toLowerCase();
    if (!ext || found.length >= 6) continue;
    found.push({ name: e.name, mime: MIME[ext], bytes: e.method === 0 ? e.data : await unzip(e.data) });
  }
  return found;
}
