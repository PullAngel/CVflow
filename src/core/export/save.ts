/**
 * The one place a generated file leaves the app.
 *
 * A browser saves with a temporary link. A Claude artifact cannot: the frame
 * refuses direct downloads and offers its own call instead. Each build sets the
 * saver it can use, and every exporter just calls `saveFile`.
 */
export type FileSaver = (filename: string, data: Blob) => Promise<void>;

const viaLink: FileSaver = async (filename, data) => {
  const url = URL.createObjectURL(data);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

let saver: FileSaver = viaLink;

export const setFileSaver = (next: FileSaver): void => { saver = next; };
export const resetFileSaver = (): void => { saver = viaLink; };
export const saveFile: FileSaver = (filename, data) => saver(filename, data);
