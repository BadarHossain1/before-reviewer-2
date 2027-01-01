import type { Paper } from "@/lib/paper";
import { ReadError } from "./errors";

export { ReadError } from "./errors";

const MAX_BYTES = 100 * 1024 * 1024;

/** Read a paper. The first bytes of a file say what it is. Its name may be wrong. */
export async function readPaper(file: File): Promise<Paper> {
  if (file.size > MAX_BYTES) throw new ReadError("too-big");
  const data = await bytesOf(file);
  if (data.byteLength === 0) throw new ReadError("empty");
  const start = new TextDecoder("latin1").decode(data.slice(0, 1024));
  // The readers are big, so each one is only loaded when it is needed.
  if (start.startsWith("PK") || start.startsWith("\xd0\xcf\x11\xe0")) return (await import("./docx")).readDocx(data);
  if (start.includes("%PDF-")) return (await import("./pdf")).readPdf(data);
  throw new ReadError("wrong-type");
}

function bytesOf(file: File): Promise<ArrayBuffer> {
  return file.arrayBuffer().catch((e) => { throw new ReadError("unreadable", e); });
}
