// Shared by the tools in this repo (Ah-Eh Sayacı, Kelime Ustası). Loaded with a plain <script> tag,
// so the top-level names below are globals for the page script.
// ---- agenda-parser start ----
// Reads the club's agenda (.docx, .pdf or pasted text) and returns speakers by session.
const TR_MONTHS = ["ocak", "şubat", "mart", "nisan", "mayıs", "haziran", "temmuz", "ağustos", "eylül", "ekim", "kasım", "aralık"];
// Role holders who speak during the meeting. "SAYICI" covers the vote counter and the Ah-Eh counter.
// The person using a tool is skipped through parseAgendaText's isSelfRole (see SELF_ROLES).
const ROLE_WORDS = ["BAŞKAN", "TOPLANTI USTASI", "DOĞAÇLAMA USTASI", "KELİME USTASI", "SAYICI", "ZAMAN TUTUCU",
                    "DİNLEYİCİ", "GENEL DEĞERLENDİRİCİ", "DİLBİLGİSİ", "GRAMER"];

const upTr = (s) => s.toLocaleUpperCase("tr");
// Role labels of each tool's own user: their line is skipped, they get no card.
const SELF_ROLES = {
  ahCounter: (label) => /\bAH\b.*\bEH\b|DOLGU/.test(upTr(label)),
  wordMaster: (label) => /KELİME/.test(upTr(label)),
};
const cleanName = (s) => s.replace(/^[\s•▪◦●❖\-–—*\d.)]+/, "").replace(/[\s.…:]+$/, "").replace(/\s+/g, " ").trim();
const looksLikeName = (s) => s.length >= 3 && s.length <= 40 && s.split(" ").length <= 5 && !/\d/.test(s);
// Unfilled placeholder in the club template ("Adı Soyadı").
const isPlaceholder = (s) => /^ADI\s+SOYADI$/.test(upTr(cleanName(s)));

// Supports two layouts:
//  - Club template (Ajanda Template'leri, "Asıl" files, from 2026-12): "Toplantı No: 302", "01/12/2026",
//    prepared speakers and evaluators in tables. docxToText turns each table row into one line with
//    tab-separated cells (Word does the same when a table is copied as text).
//  - Older free-text agendas (Meeting #301): "Toplantı #301", "17 Kasım 2026", one speaker per line.
function parseAgendaText(text, isSelfRole) {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const out = { title: "", date: "", entries: [] };
  const seen = new Set();
  const add = (name, category) => {
    name = cleanName(name);
    if (!looksLikeName(name) || isPlaceholder(name)) return;
    const key = upTr(name) + "|" + category;
    if (seen.has(key)) return;
    seen.add(key);
    out.entries.push({ name, category });
  };
  const setDate = (y, m, d) => {
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) out.date = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  };
  let section = "";
  for (const line of lines) {
    const U = upTr(line);
    if (U.includes("ROL AÇIKLAMALARI")) break;
    if (!out.title) {
      if (/TOPLANTI\s*#\s*\d+/.test(U)) out.title = line.replace(/\s+/g, " ");
      const no = U.match(/TOPLANTI\s+NO\s*:\s*(\d+)/);
      if (no) out.title = `Toplantı #${no[1]}`;
    }
    if (!out.date) {
      const m = line.match(/(\d{1,2})\s+([A-Za-zÇĞİÖŞÜçğıöşü]+)\s+(\d{4})/);
      const mi = m ? TR_MONTHS.indexOf(m[2].toLocaleLowerCase("tr")) : -1;
      if (mi >= 0) setDate(m[3], mi + 1, +m[1]);
      // Template header: "01/12/2026; 19:30-21:00" (also "01.12.2026", spaces around separators).
      const n = !out.date && line.match(/(\d{1,2})\s*[./]\s*(\d{1,2})\s*[./]\s*(\d{4})/);
      if (n) setDate(n[3], +n[2], +n[1]);
    }

    // Table rows: "1\tZeynep Çelik\tEtkili Sunum/Seviye 1/...\t5-7 dk", "1. değerlendirici\tAyşe Koç\t2-3 dakika"
    const cells = line.split(/\t+/).map(c => c.trim()).filter(Boolean);
    if (cells.length >= 2) {
      if (/^\d+\s*\.?\s*DEĞERLENDİRİCİ$/.test(upTr(cells[0]))) { add(cells[1], "evaluator"); continue; }
      if (section === "prepared" && /^\d+\.?$/.test(cells[0])) { add(cells[1], "prepared"); continue; }
      if (/^NO$/.test(upTr(cells[0]))) continue; // table header row
    }

    if (/HAZIRLIKLI KONUŞMA/.test(U)) { section = "prepared"; continue; }
    if (/DOĞAÇLAMA KONUŞMA/.test(U)) { section = "impromptu"; continue; }
    if (/DEĞERLENDİRME OTURUMU/.test(U)) { section = "evaluation"; continue; }
    if (/TEMA HAKKINDA/.test(U)) { section = "theme"; continue; }
    if (/MİSAFİR/.test(U)) { section = ""; continue; }

    // "Toplantı Ustası: ........ Betül Görünmez"
    const roleMatch = line.match(/^([^:]{2,40}?)\s*:\s*[.…\s]*(.+)$/);
    if (roleMatch && isSelfRole && isSelfRole(roleMatch[1])) continue;
    if (roleMatch && ROLE_WORDS.some(w => upTr(roleMatch[1]).includes(w))) { add(roleMatch[2], "role"); continue; }
    // "Hamza Küçük- Patika: İlgi Çekici Mizah / ..."
    if (section === "prepared" && U.includes("PATİKA")) { add(line.split(/\s*[-–—]\s*|\s+patika/i)[0], "prepared"); continue; }
    // "Şeyda Kocaman (2-3.5 dakika) - 1. Değerlendirici"
    if (/\d+\s*\.\s*DEĞERLENDİRİCİ/.test(U)) { add(line.split(/\s*\(|\s+[-–—]\s+/)[0], "evaluator"); continue; }
  }
  return out;
}

// An agenda file as text: .docx or .pdf, told apart by the first bytes, not the file name.
async function agendaFileToText(file) {
  const buffer = await file.arrayBuffer();
  const head = new TextDecoder().decode(new Uint8Array(buffer, 0, Math.min(5, buffer.byteLength)));
  return head === "%PDF-" ? pdfToText(buffer) : docxToText(buffer);
}

// pdf.js (shared/vendor/pdfjs) is loaded only when a PDF is opened. Its path is taken from this
// script's own URL, so it works from any tool folder.
const PDFJS_BASE = new URL("vendor/pdfjs/", document.currentScript.src).href;
let pdfjsPromise = null;
function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import(PDFJS_BASE + "pdf.min.mjs").then(lib => {
      lib.GlobalWorkerOptions.workerSrc = PDFJS_BASE + "pdf.worker.min.mjs";
      return lib;
    });
    pdfjsPromise.catch(() => { pdfjsPromise = null; });
  }
  return pdfjsPromise;
}

// A PDF has no paragraphs, only positioned text runs. Runs on the same baseline become one line,
// top to bottom. A wide horizontal gap becomes a tab, so a table row (agenda saved from Word as PDF)
// gives the same tab-separated line as docxToText. pdf.js adds whitespace runs of its own for gaps;
// they are skipped and the gap is measured from the positions instead.
async function pdfToText(buffer) {
  const pdfjs = await loadPdfjs();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
  const lines = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const { items } = await (await doc.getPage(p)).getTextContent();
    lines.push(...pdfItemsToLines(items));
  }
  return lines.join("\n");
}

function pdfItemsToLines(items) {
  const rows = [];
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue;
    const x = it.transform[4], y = it.transform[5];
    let row = rows.find(r => Math.abs(r.y - y) <= 2.5);
    if (!row) rows.push(row = { y, runs: [] });
    row.runs.push({ x, end: x + it.width, s: it.str });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map(r => {
    r.runs.sort((a, b) => a.x - b.x);
    let line = "", end = null;
    for (const run of r.runs) {
      if (end !== null) {
        const gap = run.x - end;
        if (gap > 8) line += "\t";
        else if (gap > 1) line += " ";
      }
      line += run.s;
      end = run.end;
    }
    return line.replace(/^([•▪◦●❖\-–—*])\t/, "$1 "); // a bullet and its text stay together
  });
}

// Plain list fallback: one name per line.
function parseNameList(text, category) {
  return text.split(/\r?\n/).map(cleanName).filter(looksLikeName).map(name => ({ name, category }));
}

// Minimal .docx reader: a .docx is a zip; find word/document.xml and inflate it with the browser's
// built-in DecompressionStream, then turn each <w:p> paragraph into one line of text.
async function docxToText(buffer) {
  const view = new DataView(buffer);
  let eocd = -1;
  for (let i = buffer.byteLength - 22; i >= Math.max(0, buffer.byteLength - 66000); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("not a zip");
  const entries = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  for (let n = 0; n < entries; n++) {
    const method = view.getUint16(p + 10, true);
    const compSize = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true), extraLen = view.getUint16(p + 30, true), commentLen = view.getUint16(p + 32, true);
    const localOff = view.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(buffer, p + 46, nameLen));
    if (name === "word/document.xml") {
      const dataStart = localOff + 30 + view.getUint16(localOff + 26, true) + view.getUint16(localOff + 28, true);
      const raw = new Uint8Array(buffer, dataStart, compSize);
      let bytes = raw;
      if (method === 8) {
        const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
        bytes = new Uint8Array(await new Response(stream).arrayBuffer());
      }
      return xmlToText(new TextDecoder("utf-8").decode(bytes));
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error("word/document.xml not found");
}

// Paragraphs become lines. Inside a table, the paragraphs of a cell are joined with spaces and the
// cells of a row with tabs, so one table row becomes one line (nested tables are flattened the same way).
function xmlToText(xml) {
  const decode = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  const lines = [];
  const rows = []; // stack of { cells, cell } for open table rows
  let line = "";
  const tokens = /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<\/w:p>|<w:tr[\s>]|<\/w:tc>|<\/w:tr>/g;
  for (const m of xml.matchAll(tokens)) {
    const t = m[0];
    if (m[1] !== undefined) { line += decode(m[1]); continue; }
    if (t === "<w:tab/>") { line += rows.length ? " " : "\t"; continue; }
    if (t === "</w:p>") {
      if (rows.length) { const r = rows[rows.length - 1]; if (line.trim()) r.cell.push(line.trim()); }
      else lines.push(line);
      line = "";
    } else if (t.startsWith("<w:tr")) rows.push({ cells: [], cell: [] });
    else if (t === "</w:tc>" && rows.length) { const r = rows[rows.length - 1]; r.cells.push(r.cell.join(" ")); r.cell = []; }
    else if (t === "</w:tr>" && rows.length) lines.push(rows.pop().cells.join("\t"));
  }
  if (line) lines.push(line);
  return lines.join("\n");
}
// ---- agenda-parser end ----
