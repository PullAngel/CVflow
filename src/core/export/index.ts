import type { ResumeSnapshot } from "../domain/model";
import { toMarkdown, toPlainText } from "./text";
import { saveFile } from "./save";

export { toMarkdown, toPlainText };
export { toPdf } from "./pdf";
export { toDocx } from "./docxExport";

const downloadText = (content: string, filename: string, mime: string): Promise<void> =>
  saveFile(filename, new Blob([content], { type: `${mime};charset=utf-8` }));

/** Filesystem-safe base name (no extension). */
export const sanitizeFileBase = (raw: string): string =>
  raw.trim().replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, "-").slice(0, 120) || "CV";

export const defaultFileBase = (s: ResumeSnapshot, company = ""): string =>
  sanitizeFileBase([s.fullName || "CV", "CV", company].filter(Boolean).join("-"));

export const downloadMarkdown = (s: ResumeSnapshot, fileBase: string) =>
  downloadText(toMarkdown(s), `${sanitizeFileBase(fileBase)}.md`, "text/markdown");

export const downloadPlainText = (s: ResumeSnapshot, fileBase: string) =>
  downloadText(toPlainText(s), `${sanitizeFileBase(fileBase)}.txt`, "text/plain");
