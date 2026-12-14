// Render with the site's Persian font and the browser's RTL shaping. The PDF
// contains one A4 JPEG per page, so readers need no installed Persian fonts.
export async function saveProgram(title: string, lines: string[]) {
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  canvas.width = 1240;
  canvas.height = 1754;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Canvas unavailable");
  const theme = getComputedStyle(document.documentElement);
  const family = getComputedStyle(document.body).fontFamily;
  const pages: Blob[] = [];
  let y = 0;
  function startPage(context:CanvasRenderingContext2D) {
    context.fillStyle = "#fff";
    context.fillRect(0,0,1240,1754);
    context.direction = "rtl";
    context.textAlign = "right";
    context.fillStyle = theme.getPropertyValue("--pink");
    context.font = "700 36px " + family;
    context.fillText("قسطی‌رو   |   برنامه سفر",1150,96);
    context.fillRect(90,125,1060,3);
    context.fillStyle = theme.getPropertyValue("--navy");
    context.font = "500 28px " + family;
    y = 195;
  }
  async function finishPage() {
    pages.push(await new Promise<Blob>((resolve,reject) =>
      canvas.toBlob(file=>file ? resolve(file) : reject(Error("JPEG unavailable")), "image/jpeg", .91)));
  }
  startPage(ctx);
  for (const text of [title,...lines].join("\n").split(/\n+/)) {
    if (!text.trim()) continue;
    let row = "";
    for (const word of text.trim().split(/\s+/)) {
      if (row && ctx.measureText(row+" "+word).width > 1050) {
        ctx.fillText(row,1150,y,1060);
        y += 52;
        if (y > 1660) { await finishPage(); startPage(ctx); }
        row = "";
      }
      row = row ? row + " " + word : word;
    }
    ctx.fillText(row,1150,y,1060);
    y += 68;
    if (y > 1660) { await finishPage(); startPage(ctx); }
  }
  if (y > 195) await finishPage();
  const url = URL.createObjectURL(programPdf(pages));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "ghestiroo-tour.pdf";
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}

export function programPdf(pages:Blob[]) {
  const parts: Blob[] = [];
  const offsets = [0];
  let size = 0;
  function write(value:string|Blob) {
    const bytes = typeof value === "string" ? new Blob([value]) : value;
    parts.push(bytes);
    size += bytes.size;
  }
  function object(body:string, stream?:Blob) {
    const id = offsets.length;
    offsets.push(size);
    write(id + " 0 obj\n<<" + body + ">>\n");
    if (stream) { write("stream\n"); write(stream); write("\nendstream\n"); }
    write("endobj\n");
  }
  write("%PDF-1.4\n");
  object("/Type /Catalog /Pages 2 0 R");
  object("/Type /Pages /Count "+pages.length+" /Kids ["+pages.map((_,i)=>(3+i*3)+" 0 R").join(" ")+"]");
  pages.forEach((image,i)=>{
    const id = 3+i*3;
    object("/Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im "+(id+1)+" 0 R >> >> /Contents "+(id+2)+" 0 R");
    object("/Type /XObject /Subtype /Image /Width 1240 /Height 1754 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+image.size,image);
    const ops = new Blob(["q 595 0 0 842 0 0 cm /Im Do Q"]);
    object("/Length "+ops.size,ops);
  });
  const xref=size;
  write("xref\n0 "+offsets.length+"\n0000000000 65535 f \n");
  for (const offset of offsets.slice(1)) write(String(offset).padStart(10,"0")+" 00000 n \n");
  write("trailer\n<< /Size "+offsets.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF");
  return new Blob(parts,{type:"application/pdf"});
}
