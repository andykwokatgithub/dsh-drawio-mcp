// A margin around the page, for a PDF whose page is exactly the drawing.
//
// `--crop` is what makes the draw.io CLI's PDF usable — the page is the
// diagram instead of A4 — but it also leaves nothing around it, and the CLI
// has no margin flag for that combination (`-b` is ignored, measured). So the
// page gets one here, where a PDF page box is just four numbers.
//
// The file is not rewritten: a revision is appended, which is how PDF has
// always handled edits. The page object is restated with a wider `/MediaBox`
// — a negative lower-left corner keeps the existing content exactly where it
// is and adds an equal margin on all four sides — and a new cross-reference
// stream points at both the restated page and itself.
//
// Everything here is best-effort. A file whose shape is not the one Chromium
// writes (page object inside an object stream, no page-level `/MediaBox`)
// comes back unchanged: a tight page is a better outcome than a broken file.
//
// One page is all the route ever exports — the Client posts the page on screen —
// so one page object is all this restates.

import { deflateSync } from "node:zlib";

/**
 * @param {Buffer} pdf
 * @param {number} marginPt - points to add on every side (1 pt = 1/72 inch)
 * @returns {Buffer} the padded file, or `pdf` itself when it cannot be padded
 */
export function padPdfPage(pdf, marginPt)
{
  if (!Buffer.isBuffer(pdf) || pdf.length === 0 || !(marginPt > 0))
  {
    return pdf;
  }

  try
  {
    return pad(pdf, marginPt);
  }
  catch (error)
  {
    return pdf;
  }
}

function pad(pdf, marginPt)
{
  const text = pdf.toString("latin1");

  const previous = lastIndex(text, "startxref");
  if (previous < 0)
  {
    return pdf;
  }
  const previousOffset = Number(/^startxref\s+(\d+)/.exec(text.slice(previous))?.[1]);
  if (!Number.isSafeInteger(previousOffset) || previousOffset <= 0)
  {
    return pdf;
  }

  const trailer = trailerOf(text);
  if (trailer === null)
  {
    return pdf;
  }

  // Every page, not just the first: a multi-page document exports as one page
  // per sheet, and a margin on only the first sheet is worse than none.
  const pages = pageObjectsOf(text);
  if (pages.length === 0)
  {
    return pdf;
  }

  // The appended cross-reference stream takes the first free object number.
  const xrefNumber = trailer.size;
  if (pages.some((page) => Number(page.number) >= xrefNumber))
  {
    return pdf;
  }

  const chunks = [];
  let length = pdf.length;

  const append = (text) => {
    const buffer = Buffer.from(text, "latin1");
    chunks.push(buffer);
    length += buffer.length;
  };

  // A restated page keeps its own object number — the page tree and every link
  // still name it — so only the offset it lives at changes.
  const entries = [];

  append("\n");
  for (const page of pages)
  {
    entries.push({ number: Number(page.number), offset: length });
    append(`${page.number} 0 obj\n${widen(page.body, marginPt)}\nendobj\n`);
  }

  const xrefOffset = length;
  entries.push({ number: xrefNumber, offset: xrefOffset });
  entries.sort((left, right) => left.number - right.number);

  const packed = deflateSync(Buffer.concat(entries.map((entry) => row(1, entry.offset))));

  const section = [
    `${xrefNumber} 0 obj`,
    "<<",
    `/Type /XRef`,
    `/Size ${xrefNumber + 1}`,
    `/Prev ${previousOffset}`,
    `/Root ${trailer.root}`,
    ...(trailer.info === null ? [] : [`/Info ${trailer.info}`]),
    `/W [ 1 4 2 ]`,
    `/Index [ ${rangesOf(entries.map((entry) => entry.number))} ]`,
    "/Filter /FlateDecode",
    `/Length ${packed.length}`,
    ">>",
    "stream",
  ].join("\n");

  append(section + "\n");
  append(packed.toString("latin1"));
  append(`\nendstream\nendobj\n`);
  append(`startxref\n${xrefOffset}\n%%EOF\n`);

  return Buffer.concat([pdf, ...chunks]);
}

/** One five-entry row of a `/W [ 1 4 2 ]` section: type, offset, generation. */
function row(type, offset)
{
  const entry = Buffer.alloc(7);
  entry.writeUInt8(type, 0);
  entry.writeUInt32BE(offset, 1);
  entry.writeUInt16BE(0, 5);

  return entry;
}

function round(value)
{
  return Math.round(value * 1000) / 1000;
}

/** One page's dict, with its `/MediaBox` pushed out by `marginPt` on every side. */
function widen(body, marginPt)
{
  const box = /\/MediaBox\s*\[\s*(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s*\]/.exec(body);
  if (box === null)
  {
    return body;
  }

  const corners = [
    round(Number(box[1]) - marginPt),
    round(Number(box[2]) - marginPt),
    round(Number(box[3]) + marginPt),
    round(Number(box[4]) + marginPt),
  ];

  return body.replace(box[0], `/MediaBox [ ${corners.join(" ")} ]`);
}

/**
 * `/Index` pairs: each run of consecutive object numbers as start and length,
 * in ascending order, which is what the cross-reference stream requires.
 */
function rangesOf(numbers)
{
  const sorted = [...numbers].sort((left, right) => left - right);
  const pairs = [];

  for (const number of sorted)
  {
    const last = pairs[pairs.length - 1];
    if (last !== undefined && number === last.start + last.length)
    {
      last.length += 1;
    }
    else
    {
      pairs.push({ start: number, length: 1 });
    }
  }

  return pairs.map((pair) => `${pair.start} ${pair.length}`).join(" ");
}

/**
 * `/Root`, `/Info` and `/Size` from the newest cross-reference section —
 * either the stream Chromium writes or a classic trailer.
 */
function trailerOf(text)
{
  const start = lastIndex(text, "/Type /XRef");
  const classic = lastIndex(text, "trailer");
  const from = start >= 0 ? start : classic;
  if (from < 0)
  {
    return null;
  }
  // `/Size` and `/Root` are written before `/Type /XRef` in the same
  // dictionary, so the window starts at the object header, not at the type.
  const region = text.slice(Math.max(0, from - 600), from + 200);

  const root = /\/Root\s+(\d+\s+\d+\s+R)/.exec(region);
  const size = /\/Size\s+(\d+)/.exec(region);
  if (root === null || size === null)
  {
    return null;
  }
  const info = /\/Info\s+(\d+\s+\d+\s+R)/.exec(region);

  return {
    // Kept as written: a trailer entry is a reference, `11 0 R`, not a number.
    root: root[1].replace(/\s+/g, " "),
    info: info === null ? null : info[1].replace(/\s+/g, " "),
    size: Number(size[1]),
  };
}

/**
 * Every page object stored plainly, each with the dict that runs from `<<` to
 * `endobj` — so its MediaBox can be restated without touching anything else it
 * holds: fonts, resources, content streams.
 *
 * A page that inherits `/MediaBox` from the page tree is skipped rather than
 * given one: the parent is not ours to restate, and a page without a margin is
 * better than a page with a guess.
 */
function pageObjectsOf(text)
{
  const pages = [];
  const seen = new Set();
  const pattern = /\/Type\s*\/Page(?![a-zA-Z])/g;
  let match;

  while ((match = pattern.exec(text)) !== null)
  {
    const page = objectAround(text, match.index);
    if (page === null || seen.has(page.number) || !/\/MediaBox/.test(page.body))
    {
      continue;
    }
    seen.add(page.number);
    pages.push(page);
  }

  return pages;
}

/** The object whose body contains `index`, or null when it is not stored plainly. */
function objectAround(text, index)
{
  const before = text.slice(0, index);
  const headers = [...before.matchAll(/(\d+)\s+0\s+obj/g)];
  if (headers.length === 0)
  {
    return null;
  }

  const header = headers[headers.length - 1];
  const start = header.index;
  const end = text.indexOf("endobj", index);
  if (end < 0)
  {
    return null;
  }

  // An object stream holds its objects compressed; the text above this one
  // would then be that stream's own bytes, not the object.
  if (text.slice(start, start + 64).includes("/ObjStm"))
  {
    return null;
  }

  return { number: header[1], body: text.slice(text.indexOf("<<", start + header[0].length), end).trim() };
}

function lastIndex(text, needle)
{
  return text.lastIndexOf(needle);
}
