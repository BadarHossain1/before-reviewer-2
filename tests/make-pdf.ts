/** A small PDF made by hand: one list of lines for each page. */
export function makePdf(pages: string[][], { locked = false } = {}): ArrayBuffer {
  const objects: string[] = [];
  const add = (body: string) => objects.push(body); // gives the number of the object
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ")}] >>`);
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  pages.forEach((lines, i) => {
    const draw = lines.map((t, n) => `BT /F1 10 Tf 72 ${700 - n * 24} Td (${t.replace(/[\\()]/g, "\\$&")}) Tj ET`).join("\n");
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${5 + i * 2} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`);
    add(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
  });
  if (locked) add(`<< /Filter /Standard /V 1 /R 2 /Length 40 /P -4 /O <${"ab".repeat(32)}> /U <${"cd".repeat(32)}> >>`);

  let out = "%PDF-1.4\n";
  const starts = objects.map((body, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const table = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${starts.map((s) => `${String(s).padStart(10, "0")} 00000 n \n`).join("")}`;
  const id = `/ID [<${"01".repeat(16)}> <${"01".repeat(16)}>]`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R ${id}${locked ? ` /Encrypt ${objects.length} 0 R` : ""} >>\nstartxref\n${table}\n%%EOF`;
  return new Uint8Array([...out].map((c) => c.charCodeAt(0))).buffer;
}
