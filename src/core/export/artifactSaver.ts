/**
 * Saving a file from inside a Claude artifact. The frame refuses direct
 * downloads; the host offers `downloads.save`, which asks the viewer to
 * confirm. A "no" from the viewer is an answer, not a failure.
 */
import type { FileSaver } from "./save";

interface Downloads { save(request: { filename: string; data: Blob }): Promise<unknown> }

const EXPLAIN: Record<string, string> = {
  host_unavailable: "Esta app de Claude no puede guardar archivos. Abre el artefacto en un navegador o en una computadora.",
  rate_limited: "Ya hay una descarga esperando tu respuesta. Espera un momento y vuelve a intentar.",
  rejected_extension: "Este formato no se puede guardar desde aquí. Usa Copiar.",
};

export function makeArtifactSaver(host: unknown): FileSaver {
  return async (filename, data) => {
    const use = (host as { use?: (name: string) => Promise<unknown> } | undefined)?.use;
    const downloads = (await use?.("downloads").catch(() => null)) as Downloads | null | undefined;
    if (!downloads) {
      throw new Error("Este entorno no permite descargar archivos. Usa Copiar y pégalo donde lo necesites.");
    }
    try {
      await downloads.save({ filename, data });
    } catch (e) {
      const code = (e as { code?: string })?.code ?? "";
      if (code === "declined") return;
      throw new Error(EXPLAIN[code] ?? "No pude guardar el archivo. Intenta de nuevo.");
    }
  };
}
