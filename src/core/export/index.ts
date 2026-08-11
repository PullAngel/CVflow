import type { ResumeSnapshot } from "../domain/model";
import { toMarkdown, toPlainText } from "./text";

export { toMarkdown, toPlainText };
export { toPdf } from "./pdf";
export { toDocx } from "./docxExport";

function downloadText(content: string, filename: string, mime: string): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Filesystem-safe base name (no extension). */
export const sanitizeFileBase = (raw: string): string =>
  raw.trim().replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, "-").slice(0, 120) || "CV";

export const defaultFileBase = (s: ResumeSnapshot, company = ""): string =>
  sanitizeFileBase([s.fullName || "CV", "CV", company].filter(Boolean).join("-"));

export const downloadMarkdown = (s: ResumeSnapshot, fileBase: string) =>
  downloadText(toMarkdown(s), `${sanitizeFileBase(fileBase)}.md`, "text/markdown");

export const downloadPlainText = (s: ResumeSnapshot, fileBase: string) =>
  downloadText(toPlainText(s), `${sanitizeFileBase(fileBase)}.txt`, "text/plain");
