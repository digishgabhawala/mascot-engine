/** A small PDF writer: one picture per page, stored without loss. Uses only what browsers offer. */

const text = new TextEncoder();
const pack = async (data: Uint8Array): Promise<Uint8Array> =>
  new Uint8Array(await new Response(new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());

/** A finished picture: red, green, blue and a fourth byte for each pixel, top row first. */
export interface Pixels { data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number }

/** Red, green and blue of each pixel, each row written as the difference from the row above, which packs flat colours small. */
function rowsOf({ data, width, height }: Pixels): Uint8Array {
  const line = width * 3, out = new Uint8Array((line + 1) * height);
  for (let y = 0; y < height; y++) {
    const at = y * (line + 1);
    out[at] = 2; // PNG row filter "up"
    for (let x = 0; x < width; x++) for (let c = 0; c < 3; c++) {
      const i = (y * width + x) * 4 + c;
      out[at + 1 + x * 3 + c] = data[i]! - (y ? data[i - width * 4]! : 0);
    }
  }
  return out;
}

export async function pdfOf(pages: readonly Pixels[]): Promise<Uint8Array> {
  const parts: Uint8Array[] = [], starts: number[] = [];
  let long = 0;
  const put = (piece: string | Uint8Array) => { const bytes = typeof piece === 'string' ? text.encode(piece) : piece; parts.push(bytes); long += bytes.length; };
  const object = (id: number, dictionary: string, stream?: Uint8Array) => {
    starts[id] = long;
    put(`${id} 0 obj\n${dictionary}\n`);
    if (stream) { put('stream\n'); put(stream); put('\nendstream\n'); }
    put('endobj\n');
  };
  put('%PDF-1.4\n');
  put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // says that the file is not plain text
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  for (const [i, page] of pages.entries()) {
    const { width: w, height: h } = page, id = 3 + i * 3, pw = w * 0.75, ph = h * 0.75; // 96 pixels to the inch
    const picture = await pack(rowsOf(page));
    const draw = text.encode(`q ${pw} 0 0 ${ph} 0 0 cm /P Do Q`);
    object(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Contents ${id + 1} 0 R /Resources << /XObject << /P ${id + 2} 0 R >> >> >>`);
    object(id + 1, `<< /Length ${draw.length} >>`, draw);
    object(id + 2, `<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors 3 /BitsPerComponent 8 /Columns ${w} >> /Length ${picture.length} >>`, picture);
  }
  const table = long, count = 3 + pages.length * 3;
  put(`xref\n0 ${count}\n0000000000 65535 f \n${starts.slice(1).map((s) => `${String(s).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`);
  const out = new Uint8Array(long);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
