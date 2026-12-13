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

export async function docxToText(
  buffer: ArrayBuffer, unzip: (data: Uint8Array) => Promise<string> = inflate,
): Promise<string> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const invalid = () => new Error("No pude leer el archivo. ¿Es un .docx válido? También puedes pegar el texto.");

  // The central directory is located from the record at the end of the zip.
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw invalid();

  const parts: { name: string; text: string }[] = [];
  let entry = view.getUint32(end + 16, true);
  for (let i = 0; i < view.getUint16(end + 10, true); i++) {
    const method = view.getUint16(entry + 10, true);
    const size = view.getUint32(entry + 20, true);
    const nameLength = view.getUint16(entry + 28, true);
    const local = view.getUint32(entry + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(entry + 46, entry + 46 + nameLength));

    if (readable(name)) {
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const data = bytes.subarray(start, start + size);
      const xml = method === 0 ? new TextDecoder().decode(data) : await unzip(data);
      parts.push({ name, text: xmlToText(xml) });
    }
    entry += 46 + nameLength + view.getUint16(entry + 30, true) + view.getUint16(entry + 32, true);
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
