import PDFDocument from 'pdfkit';
import sharp from 'sharp';
import { AUTHENTICITY_THRESHOLDS } from '../config/constants.ts';
import { LABEL_MEANING, MODULE_ORDER, MODULE_TITLES, moduleVerdict } from './forensicLabels.ts';

/**
 * Builds the case forensic report as a styled, multi-page A4 PDF in the app's green theme:
 * cover, evidence summary, one section per image (original, verdict, technique scores,
 * heatmaps, findings, metadata), documents, and a "how to read this report" page.
 */

// ── Theme (matches the frontend's CSS variables) ─────────────────────────────
const C = {
  primary: '#1b4d3e',
  primaryDark: '#123629',
  primarySoft: '#e6efe9',
  primaryTint: '#a9c9b8',
  earth: '#8b6f47',
  earthLight: '#f6f1eb',
  border: '#dfd6c7',
  surface: '#faf8f4',
  text: '#0e1728',
  textSecondary: '#4e617c',
  muted: '#7d90a8',
  white: '#ffffff',
  green: '#15803d',
  greenSoft: '#dcfce7',
  amber: '#b45309',
  amberSoft: '#fef3c7',
  red: '#b91c1c',
  redSoft: '#fee2e2',
  grey: '#94a3b8',
  greySoft: '#f1f5f9'
};

const PAGE = { width: 595.28, height: 841.89, margin: 50 };
const CONTENT_W = PAGE.width - PAGE.margin * 2;
const FOOTER_H = 40;

// ── Input shape ──────────────────────────────────────────────────────────────
export interface ReportModule {
  status?: string;
  subScore?: number | null;
  explanation?: string;
  heatmapBase64?: string | null;
  details?: {
    summary?: string;
    description?: string;
    findings?: string[];
    flags?: string[];
    inconclusive?: boolean;
    data?: Record<string, unknown>;
  };
}

export interface ReportImage {
  filename: string;
  mimeType?: string;
  sizeBytes?: number;
  sha256Hash?: string;
  uploadedAt?: Date | string;
  analyzedAt?: Date | string | null;
  fusionScore: number | null;
  authenticityLabel: string;
  modules: Record<string, ReportModule> | null;
  weightsApplied?: Record<string, number> | null;
  /** Original image bytes; JPEG and PNG are embedded, other formats get a placeholder. */
  imageBytes?: Buffer | null;
}

export interface ReportDocument {
  filename: string;
  sizeBytes?: number;
  sha256Hash?: string;
  uploadedAt?: Date | string;
}

export interface ReportInput {
  reportId: string;
  generatedAt: Date;
  generatedBy: { name?: string; email?: string };
  /** Set when the report covers one image only; its file name is shown on the cover. */
  exhibitName?: string;
  caseInfo: {
    caseId: string;
    caseName: string;
    clientName?: string;
    matterType?: string;
    status?: string;
    description?: string;
  };
  images: ReportImage[];
  documents: ReportDocument[];
}

// ── Small helpers ────────────────────────────────────────────────────────────
type Doc = PDFKit.PDFDocument;

// Built-in PDF fonts only cover Windows-1252; swap common symbols and drop anything else.
const SYMBOLS: Record<string, string> = {
  '→': '->', '←': '<-', '≥': '>=', '≤': '<=', '≈': '~', '±': '+/-', 'σ': 'sigma', 'μ': 'mu',
  'Δ': 'delta', '✓': 'Yes', '✗': 'No', '\u00a0': ' ', '\u202f': ' '
};
const WIN_ANSI_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
/** Undo UTF-8 text that was stored as Latin-1 (e.g. garbled macOS screenshot names); real Latin-1 is kept. */
function fixMojibake(text: string): string {
  if (!/[\u00c2-\u00f4][\u0080-\u00bf]/.test(text) || /[^\x00-\xff]/.test(text)) return text;
  const decoded = Buffer.from(text, 'latin1').toString('utf8');
  return decoded.includes('\ufffd') ? text : decoded;
}

function clean(value: unknown): string {
  return fixMojibake(String(value ?? ''))
    // Long raw decimals from the analysis engine (0.9411764705882353) read better as 0.94.
    .replace(/\b\d+\.\d{4,}\b/g, (n) => Number(n).toFixed(2))
    .replace(/[^\x00-\xff]/g, (ch) => SYMBOLS[ch] ?? (WIN_ANSI_EXTRA.has(ch) ? ch : ''))
    .trim();
}

function formatDate(value?: Date | string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function scoreTone(score: number | null | undefined): { fg: string; bg: string } {
  if (score === null || score === undefined) return { fg: C.grey, bg: C.greySoft };
  if (score < 0.35) return { fg: C.green, bg: C.greenSoft };
  if (score < 0.7) return { fg: C.amber, bg: C.amberSoft };
  return { fg: C.red, bg: C.redSoft };
}

function labelTone(label: string): { fg: string; bg: string } {
  if (label === 'Authentic') return { fg: C.green, bg: C.greenSoft };
  if (label === 'Suspicious') return { fg: C.amber, bg: C.amberSoft };
  if (label === 'Highly Manipulated') return { fg: C.red, bg: C.redSoft };
  return { fg: C.grey, bg: C.greySoft };
}

/**
 * Re-encode a picture as a print-sized JPEG. Heatmaps arrive as full-resolution PNGs (1-2 MB each),
 * which made a five-image report about 30 MB; this also lets WEBP/BMP/TIFF originals be embedded,
 * since pdfkit only reads JPEG and PNG. Returns null for anything that will not decode.
 */
async function printable(bytes: Buffer | null | undefined, maxSide: number): Promise<Buffer | null> {
  if (!bytes || bytes.length === 0) return null;
  try {
    return await sharp(bytes)
      .rotate()
      .resize({ width: maxSide, height: maxSide, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer();
  } catch {
    return null;
  }
}

/** Pictures for one image section, already shrunk for print. */
interface PreparedPictures {
  original: Buffer | null;
  heatmaps: Record<string, Buffer>;
}

async function preparePictures(img: ReportImage): Promise<PreparedPictures> {
  const heatmaps: Record<string, Buffer> = {};
  await Promise.all(
    Object.entries(img.modules ?? {}).map(async ([key, mod]) => {
      if (!mod.heatmapBase64) return;
      const jpeg = await printable(Buffer.from(mod.heatmapBase64, 'base64'), 700);
      if (jpeg) heatmaps[key] = jpeg;
    })
  );
  return { original: await printable(img.imageBytes, 900), heatmaps };
}

function bottomLimit(): number {
  return PAGE.height - PAGE.margin - FOOTER_H;
}

/** Start a new page if the next block of `height` points would not fit. */
function ensureSpace(doc: Doc, height: number): void {
  if (doc.y + height > bottomLimit()) {
    doc.addPage();
    doc.y = PAGE.margin;
  }
}

function pill(doc: Doc, text: string, x: number, y: number, tone: { fg: string; bg: string }, size = 9): number {
  doc.font('Helvetica-Bold').fontSize(size);
  const w = doc.widthOfString(text) + 16;
  const h = size + 9;
  doc.roundedRect(x, y, w, h, h / 2).fill(tone.bg);
  doc.fillColor(tone.fg).text(text, x, y + 4.5, { width: w, align: 'center', lineBreak: false });
  return w;
}

function scoreBar(doc: Doc, x: number, y: number, width: number, score: number | null | undefined, height = 6): void {
  doc.roundedRect(x, y, width, height, height / 2).fill('#e8ece9');
  if (score !== null && score !== undefined) {
    const w = Math.max(height, width * Math.max(0, Math.min(1, score)));
    doc.roundedRect(x, y, w, height, height / 2).fill(scoreTone(score).fg);
  }
}

function sectionTitle(doc: Doc, eyebrow: string, title: string): void {
  ensureSpace(doc, 60);
  const y = doc.y;
  doc.rect(PAGE.margin, y, 4, 34).fill(C.primary);
  doc.font('Helvetica-Bold').fontSize(8).fillColor(C.earth)
    .text(eyebrow.toUpperCase(), PAGE.margin + 14, y + 1, { characterSpacing: 1.2, lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(17).fillColor(C.text)
    .text(clean(title), PAGE.margin + 14, y + 13, { width: CONTENT_W - 14, lineBreak: false, ellipsis: true });
  doc.y = y + 50;
}

/** Section label with a rule; `keepWith` reserves room for what follows so the label is never stranded. */
function subheading(doc: Doc, text: string, keepWith = 60): void {
  ensureSpace(doc, 30 + keepWith);
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(C.primary)
    .text(text.toUpperCase(), PAGE.margin, doc.y, { characterSpacing: 1 });
  const y = doc.y + 4;
  doc.moveTo(PAGE.margin, y).lineTo(PAGE.margin + CONTENT_W, y).lineWidth(0.6).strokeColor(C.border).stroke();
  doc.y = y + 10;
}

/** Two-column key/value grid inside a soft card. */
function infoCard(doc: Doc, rows: Array<[string, string]>, opts: { columns?: number } = {}): void {
  const columns = opts.columns ?? 2;
  const colW = CONTENT_W / columns;
  const rowH = 38;
  const lines = Math.ceil(rows.length / columns);
  const h = lines * rowH + 16;
  ensureSpace(doc, h);
  const top = doc.y;
  doc.roundedRect(PAGE.margin, top, CONTENT_W, h, 10).fill(C.surface);
  doc.roundedRect(PAGE.margin, top, CONTENT_W, h, 10).lineWidth(0.6).strokeColor(C.border).stroke();
  rows.forEach(([label, value], i) => {
    const x = PAGE.margin + 16 + (i % columns) * colW;
    const y = top + 12 + Math.floor(i / columns) * rowH;
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor(C.muted)
      .text(label.toUpperCase(), x, y, { characterSpacing: 0.8, lineBreak: false });
    doc.font('Helvetica').fontSize(10.5).fillColor(C.text)
      .text(clean(value) || '—', x, y + 12, { width: colW - 28, lineBreak: false, ellipsis: true });
  });
  doc.y = top + h + 16;
}

/** Simple table with a green header row and zebra stripes. Cells may draw custom content. */
function table(
  doc: Doc,
  columns: Array<{ header: string; width: number; align?: 'left' | 'right' | 'center' }>,
  rows: Array<Array<string | ((x: number, y: number, w: number) => void)>>,
  opts: { rowHeight?: number; font?: string; fontSize?: number } = {}
): void {
  const rowH = opts.rowHeight ?? 26;
  const drawHeader = () => {
    const y = doc.y;
    doc.roundedRect(PAGE.margin, y, CONTENT_W, 24, 6).fill(C.primary);
    let x = PAGE.margin;
    for (const col of columns) {
      doc.font('Helvetica-Bold').fontSize(8).fillColor(C.white)
        .text(col.header.toUpperCase(), x + 10, y + 8.5, { width: col.width - 20, align: col.align ?? 'left', characterSpacing: 0.6, lineBreak: false });
      x += col.width;
    }
    doc.y = y + 24;
  };

  ensureSpace(doc, 24 + rowH);
  drawHeader();
  rows.forEach((row, index) => {
    if (doc.y + rowH > bottomLimit()) {
      doc.addPage();
      doc.y = PAGE.margin;
      drawHeader();
    }
    const y = doc.y;
    if (index % 2 === 1) doc.rect(PAGE.margin, y, CONTENT_W, rowH).fill(C.surface);
    let x = PAGE.margin;
    row.forEach((cell, c) => {
      const col = columns[c]!;
      if (typeof cell === 'function') {
        cell(x + 10, y, col.width - 20);
      } else {
        doc.font(opts.font ?? 'Helvetica').fontSize(opts.fontSize ?? 9.5).fillColor(C.text)
          .text(clean(cell) || '—', x + 10, y + (rowH - 10) / 2, { width: col.width - 20, align: col.align ?? 'left', lineBreak: false, ellipsis: true });
      }
      x += col.width;
    });
    doc.moveTo(PAGE.margin, y + rowH).lineTo(PAGE.margin + CONTENT_W, y + rowH).lineWidth(0.4).strokeColor(C.border).stroke();
    doc.y = y + rowH;
  });
  doc.y += 16;
}

/** Text that may wrap, with emphasised numbers left plain (PDF has no inline bold without segments). */
function paragraph(doc: Doc, text: string, opts: { font?: string; size?: number; color?: string; indent?: number; gap?: number } = {}): void {
  const indent = opts.indent ?? 0;
  doc.font(opts.font ?? 'Helvetica').fontSize(opts.size ?? 10);
  const h = doc.heightOfString(clean(text), { width: CONTENT_W - indent, lineGap: 2 });
  ensureSpace(doc, h + 4);
  doc.fillColor(opts.color ?? C.textSecondary)
    .text(clean(text), PAGE.margin + indent, doc.y, { width: CONTENT_W - indent, lineGap: 2 });
  doc.y += opts.gap ?? 6;
}

function bullet(doc: Doc, text: string, color: string, indent = 14): void {
  doc.font('Helvetica').fontSize(9.5);
  const width = CONTENT_W - indent - 12;
  const h = doc.heightOfString(clean(text), { width, lineGap: 2 });
  ensureSpace(doc, h + 4);
  const y = doc.y;
  doc.circle(PAGE.margin + indent + 2, y + 5, 2).fill(color);
  doc.fillColor(C.text).text(clean(text), PAGE.margin + indent + 12, y, { width, lineGap: 2 });
  doc.y += 3;
}

// ── Sections ─────────────────────────────────────────────────────────────────
function cover(doc: Doc, input: ReportInput): void {
  const { caseInfo } = input;
  const bandH = 300;
  doc.rect(0, 0, PAGE.width, bandH).fill(C.primary);
  // Subtle diagonal accent shapes in the band.
  doc.save();
  doc.fillOpacity(0.08).fillColor(C.white);
  doc.polygon([PAGE.width - 220, 0], [PAGE.width, 0], [PAGE.width, 220]).fill();
  doc.polygon([PAGE.width - 120, bandH], [PAGE.width, bandH - 120], [PAGE.width, bandH]).fill();
  doc.restore();
  doc.rect(0, bandH, PAGE.width, 5).fill(C.earth);

  // Wordmark
  doc.circle(PAGE.margin + 9, 66, 9).lineWidth(1.6).strokeColor(C.white).stroke();
  doc.circle(PAGE.margin + 9, 66, 3).fill(C.white);
  doc.font('Helvetica-Bold').fontSize(13).fillColor(C.white)
    .text('LegalLens', PAGE.margin + 26, 59, { lineBreak: false });
  doc.font('Helvetica').fontSize(8).fillColor(C.primaryTint)
    .text('DIGITAL EVIDENCE & FORENSICS', PAGE.margin + 26, 75, { characterSpacing: 1.4, lineBreak: false });

  doc.font('Helvetica-Bold').fontSize(9).fillColor(C.primaryTint)
    .text('CONFIDENTIAL  ·  FORENSIC ANALYSIS REPORT', PAGE.margin, 150, { characterSpacing: 1.6 });
  doc.font('Helvetica-Bold').fontSize(30).fillColor(C.white)
    .text(clean(caseInfo.caseName), PAGE.margin, 170, { width: CONTENT_W, lineGap: 2 });
  if (input.exhibitName) {
    doc.font('Helvetica-Bold').fontSize(13).fillColor(C.white)
      .text(`Exhibit: ${clean(input.exhibitName)}`, PAGE.margin, doc.y + 6, { width: CONTENT_W, lineBreak: false, ellipsis: true });
  }
  doc.font('Helvetica').fontSize(11).fillColor(C.primaryTint)
    .text(`Prepared ${formatDate(input.generatedAt)}`, PAGE.margin, doc.y + 8);

  doc.y = bandH + 36;
  infoCard(doc, [
    ['Client', caseInfo.clientName || '—'],
    ['Matter type', caseInfo.matterType || '—'],
    ['Case status', caseInfo.status || '—'],
    ['Case reference', caseInfo.caseId.slice(0, 8).toUpperCase()],
    ['Prepared by', input.generatedBy.name || input.generatedBy.email || '—'],
    ['Report ID', input.reportId.slice(0, 8).toUpperCase()]
  ]);

  // A single-image report goes straight to its exhibit; the case-wide numbers would only say "1".
  if (input.exhibitName) {
    const img = input.images[0];
    if (img) {
      const tone = labelTone(img.authenticityLabel);
      const top = doc.y;
      doc.roundedRect(PAGE.margin, top, CONTENT_W, 96, 10).fill(tone.bg);
      doc.font('Helvetica-Bold').fontSize(8).fillColor(tone.fg)
        .text('VERDICT AT A GLANCE', PAGE.margin + 18, top + 16, { characterSpacing: 1.2, lineBreak: false });
      doc.font('Helvetica-Bold').fontSize(22).fillColor(tone.fg)
        .text(img.authenticityLabel, PAGE.margin + 18, top + 32, { lineBreak: false });
      doc.font('Helvetica-Bold').fontSize(22).fillColor(C.text)
        .text(img.fusionScore === null ? '—' : img.fusionScore.toFixed(2), PAGE.margin + CONTENT_W - 118, top + 32, { width: 100, align: 'right', lineBreak: false });
      doc.font('Helvetica').fontSize(9.5).fillColor(C.textSecondary)
        .text(LABEL_MEANING[img.authenticityLabel] || 'This image has not been analysed yet.', PAGE.margin + 18, top + 66, { width: CONTENT_W - 36, lineBreak: false, ellipsis: true });
      doc.y = top + 116;
    }
    if (caseInfo.description) {
      subheading(doc, 'Case description');
      paragraph(doc, caseInfo.description, { size: 10 });
    }
    return;
  }

  // Headline numbers
  const analysed = input.images.filter((img) => img.fusionScore !== null);
  const counts = {
    Authentic: analysed.filter((i) => i.authenticityLabel === 'Authentic').length,
    Suspicious: analysed.filter((i) => i.authenticityLabel === 'Suspicious').length,
    'Highly Manipulated': analysed.filter((i) => i.authenticityLabel === 'Highly Manipulated').length
  };
  const stats: Array<[string, string, string]> = [
    [String(input.images.length + input.documents.length), 'Evidence files', C.primary],
    [String(analysed.length), 'Images analysed', C.primary],
    [String(counts.Suspicious + counts['Highly Manipulated']), 'Flagged for review', counts.Suspicious + counts['Highly Manipulated'] ? C.red : C.green],
    [String(input.documents.length), 'Documents', C.primary]
  ];
  const gap = 12;
  const cardW = (CONTENT_W - gap * 3) / 4;
  const top = doc.y;
  stats.forEach(([value, label, color], i) => {
    const x = PAGE.margin + i * (cardW + gap);
    doc.roundedRect(x, top, cardW, 70, 10).lineWidth(0.6).strokeColor(C.border).stroke();
    doc.rect(x + 14, top + 14, 18, 3).fill(color);
    doc.font('Helvetica-Bold').fontSize(22).fillColor(C.text).text(value, x + 14, top + 24, { lineBreak: false });
    doc.font('Helvetica').fontSize(8.5).fillColor(C.textSecondary).text(label, x + 14, top + 50, { width: cardW - 20, lineBreak: false });
  });
  doc.y = top + 90;

  // Verdict distribution bar
  if (analysed.length > 0) {
    subheading(doc, 'Overall picture');
    const y = doc.y;
    let x = PAGE.margin;
    (Object.keys(counts) as Array<keyof typeof counts>).forEach((label) => {
      const w = (counts[label] / analysed.length) * CONTENT_W;
      if (w > 0) doc.rect(x, y, w, 12).fill(labelTone(label).fg);
      x += w;
    });
    let lx = PAGE.margin;
    (Object.keys(counts) as Array<keyof typeof counts>).forEach((label) => {
      doc.circle(lx + 4, y + 27, 4).fill(labelTone(label).fg);
      const text = `${label}: ${counts[label]}`;
      doc.font('Helvetica').fontSize(9).fillColor(C.textSecondary).text(text, lx + 12, y + 23, { lineBreak: false });
      lx += doc.widthOfString(text) + 34;
    });
    doc.y = y + 48;
  }

  if (caseInfo.description) {
    subheading(doc, 'Case description');
    paragraph(doc, caseInfo.description, { size: 10 });
  }
}

function evidenceSummary(doc: Doc, input: ReportInput): void {
  doc.addPage();
  doc.y = PAGE.margin;
  sectionTitle(doc, 'Section 1', 'Evidence summary');
  paragraph(
    doc,
    'Each image was checked with several independent forensic techniques. Their scores are combined into a fusion score from 0 to 1, where a higher score means more signs of manipulation.',
    { gap: 14 }
  );

  if (input.images.length === 0) {
    paragraph(doc, 'No images have been uploaded to this case yet.', { font: 'Helvetica-Oblique' });
    return;
  }

  table(
    doc,
    [
      { header: 'Exhibit', width: 58 },
      { header: 'Image', width: 170 },
      { header: 'Verdict', width: 120 },
      { header: 'Fusion score', width: 147 }
    ],
    input.images.map((img, i) => [
      `${i + 1}`,
      img.filename,
      (x, y) => {
        pill(doc, img.authenticityLabel, x, y + 6, labelTone(img.authenticityLabel), 8);
      },
      (x, y, w) => {
        doc.font('Helvetica-Bold').fontSize(9.5).fillColor(C.text)
          .text(img.fusionScore === null ? '—' : img.fusionScore.toFixed(2), x, y + 9, { width: 32, lineBreak: false });
        scoreBar(doc, x + 36, y + 12, w - 36, img.fusionScore);
      }
    ]),
    { rowHeight: 30 }
  );
}

function imageSection(doc: Doc, img: ReportImage, index: number, pictures: PreparedPictures): void {
  doc.addPage();
  doc.y = PAGE.margin;
  sectionTitle(doc, `Exhibit ${index + 1}`, img.filename);

  // Original image (left) + verdict card (right)
  const top = doc.y;
  const imgBox = 230;
  doc.roundedRect(PAGE.margin, top, imgBox, imgBox, 10).fill(C.surface);
  doc.roundedRect(PAGE.margin, top, imgBox, imgBox, 10).lineWidth(0.6).strokeColor(C.border).stroke();
  const bytes = pictures.original;
  if (bytes) {
    try {
      doc.image(bytes, PAGE.margin + 10, top + 10, { fit: [imgBox - 20, imgBox - 20], align: 'center', valign: 'center' });
    } catch {
      doc.font('Helvetica-Oblique').fontSize(9).fillColor(C.muted)
        .text('Image preview unavailable.', PAGE.margin, top + imgBox / 2 - 5, { width: imgBox, align: 'center' });
    }
  } else {
    doc.font('Helvetica-Oblique').fontSize(9).fillColor(C.muted)
      .text('Image preview unavailable.', PAGE.margin + 16, top + imgBox / 2 - 5, { width: imgBox - 32, align: 'center' });
  }
  doc.font('Helvetica').fontSize(7.5).fillColor(C.muted)
    .text('Original evidence as uploaded', PAGE.margin, top + imgBox + 6, { width: imgBox, align: 'center' });

  const cardX = PAGE.margin + imgBox + 16;
  const cardW = CONTENT_W - imgBox - 16;
  const tone = labelTone(img.authenticityLabel);
  doc.roundedRect(cardX, top, cardW, 130, 10).fill(tone.bg);
  doc.font('Helvetica-Bold').fontSize(8).fillColor(tone.fg)
    .text('OVERALL VERDICT', cardX + 16, top + 14, { characterSpacing: 1.2, lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(20).fillColor(tone.fg)
    .text(img.authenticityLabel, cardX + 16, top + 28, { width: cardW - 32, lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(26).fillColor(C.text)
    .text(img.fusionScore === null ? '—' : img.fusionScore.toFixed(2), cardX + 16, top + 54, { lineBreak: false, continued: true })
    .font('Helvetica').fontSize(10).fillColor(C.textSecondary).text('  / 1.00 fusion score');
  scoreBar(doc, cardX + 16, top + 88, cardW - 32, img.fusionScore, 7);
  doc.font('Helvetica').fontSize(8.5).fillColor(C.textSecondary)
    .text(LABEL_MEANING[img.authenticityLabel] || 'This image has not been analysed yet.', cardX + 16, top + 102, { width: cardW - 32, lineGap: 1 });

  const facts: Array<[string, string]> = [
    ['File size', formatBytes(img.sizeBytes)],
    ['Uploaded', formatDate(img.uploadedAt)],
    ['Analysed', formatDate(img.analyzedAt)]
  ];
  let fy = top + 144;
  for (const [label, value] of facts) {
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor(C.muted).text(label.toUpperCase(), cardX, fy, { characterSpacing: 0.8, lineBreak: false });
    doc.font('Helvetica').fontSize(9.5).fillColor(C.text).text(value, cardX + 70, fy - 1, { width: cardW - 70, lineBreak: false });
    fy += 18;
  }
  doc.font('Helvetica-Bold').fontSize(7.5).fillColor(C.muted).text('SHA-256', cardX, fy, { characterSpacing: 0.8, lineBreak: false });
  doc.font('Courier').fontSize(7.5).fillColor(C.text).text(img.sha256Hash || '—', cardX + 70, fy - 1, { width: cardW - 70 });

  doc.y = top + imgBox + 30;

  const modules = img.modules;
  if (!modules) {
    paragraph(doc, 'This image has not been analysed yet, so no technique results are available.', { font: 'Helvetica-Oblique' });
    return;
  }
  const keys = MODULE_ORDER.filter((key) => modules[key]);

  // Technique scores table
  subheading(doc, 'Technique results', 120);
  table(
    doc,
    [
      { header: 'Technique', width: 140 },
      { header: 'Score', width: 135 },
      { header: 'Verdict', width: 220 }
    ],
    keys.map((key) => {
      const mod = modules[key]!;
      const score = mod.subScore ?? null;
      const verdict = mod.details?.summary || moduleVerdict(score, mod.status === 'failed', mod.details?.inconclusive);
      return [
        MODULE_TITLES[key] || key,
        (x, y, w) => {
          doc.font('Helvetica-Bold').fontSize(9.5).fillColor(C.text)
            .text(score === null ? '—' : score.toFixed(2), x, y + 9, { width: 30, lineBreak: false });
          scoreBar(doc, x + 34, y + 12, w - 34, score);
        },
        (x, y, w) => {
          doc.circle(x + 3, y + 14, 3).fill(scoreTone(score).fg);
          doc.font('Helvetica').fontSize(9).fillColor(C.text).text(clean(verdict), x + 12, y + 9.5, { width: w - 12, lineBreak: false, ellipsis: true });
        }
      ];
    }),
    { rowHeight: 28 }
  );

  // Heatmaps, two per row
  const visuals = keys.filter((key) => pictures.heatmaps[key]);
  if (visuals.length > 0) {
    subheading(doc, 'Visual evidence', 190);
    paragraph(doc, 'Heatmaps highlight the regions each technique found unusual. Brighter or warmer areas deserve closer inspection.', { size: 9, gap: 10 });
    const perRow = 3;
    const gap = 12;
    const w = (CONTENT_W - gap * (perRow - 1)) / perRow;
    const h = 130;
    for (let i = 0; i < visuals.length; i += perRow) {
      ensureSpace(doc, h + 40);
      const y = doc.y;
      visuals.slice(i, i + perRow).forEach((key, j) => {
        const x = PAGE.margin + j * (w + gap);
        const mod = modules[key]!;
        doc.roundedRect(x, y, w, h + 28, 8).fill('#0f1a17');
        try {
          doc.image(pictures.heatmaps[key]!, x + 8, y + 8, { fit: [w - 16, h - 8], align: 'center', valign: 'center' });
        } catch {
          // Skip a heatmap that will not decode; the caption still names the technique.
        }
        doc.font('Helvetica-Bold').fontSize(8).fillColor(C.white)
          .text(MODULE_TITLES[key] || key, x + 10, y + h + 9, { width: w - 50, lineBreak: false, ellipsis: true });
        const score = mod.subScore ?? null;
        doc.font('Helvetica-Bold').fontSize(8).fillColor(scoreTone(score).bg)
          .text(score === null ? '—' : score.toFixed(2), x + w - 44, y + h + 9, { width: 34, align: 'right', lineBreak: false });
      });
      doc.y = y + h + 40;
    }
  }

  // Detailed findings per technique
  subheading(doc, 'Detailed findings', 110);
  for (const key of keys) {
    const mod = modules[key]!;
    const score = mod.subScore ?? null;
    const tone = scoreTone(score);
    const verdict = mod.details?.summary || moduleVerdict(score, mod.status === 'failed', mod.details?.inconclusive);
    const findings = (mod.details?.findings ?? []).filter(Boolean);
    const flags = (mod.details?.flags ?? []).filter(Boolean);

    ensureSpace(doc, 70);
    const startY = doc.y;
    // Title row
    doc.font('Helvetica-Bold').fontSize(11.5).fillColor(C.text)
      .text(MODULE_TITLES[key] || key, PAGE.margin + 14, startY, { lineBreak: false });
    pill(doc, score === null ? 'n/a' : score.toFixed(2), PAGE.margin + CONTENT_W - 50, startY - 2, tone, 8.5);
    doc.y = startY + 18;

    paragraph(doc, verdict, { font: 'Helvetica-Bold', size: 10, color: tone.fg, indent: 14, gap: 2 });
    if (mod.details?.description) {
      paragraph(doc, mod.details.description, { font: 'Helvetica-Oblique', size: 9, color: C.muted, indent: 14, gap: 6 });
    }
    if (findings.length > 0) {
      for (const finding of findings) bullet(doc, finding, C.primary, 14);
    } else if (mod.explanation) {
      paragraph(doc, mod.explanation, { size: 9.5, indent: 14 });
    }
    if (flags.length > 0) {
      ensureSpace(doc, 30);
      doc.font('Helvetica-Bold').fontSize(8).fillColor(C.amber)
        .text('WARNING SIGNS', PAGE.margin + 14, doc.y + 4, { characterSpacing: 1 });
      doc.y += 4;
      for (const flag of flags) bullet(doc, flag, C.amber, 14);
    }
    // Accent rule down the left side of this block (drawn last so its height is known; same page only).
    const endY = doc.y;
    if (endY > startY) doc.rect(PAGE.margin, startY, 3, endY - startY).fill(tone.fg);
    doc.y = endY + 14;
  }

  // Metadata table
  const data = modules.exif?.details?.data;
  if (data && Object.keys(data).length > 0) {
    subheading(doc, 'Extracted metadata', 80);
    const show = (value: unknown) =>
      value && typeof value === 'object'
        ? Object.entries(value as Record<string, unknown>).map(([k, v]) => `${k}: ${String(v)}`).join(', ')
        : String(value ?? '—');
    table(
      doc,
      [
        { header: 'Field', width: 180 },
        { header: 'Value', width: 315 }
      ],
      Object.entries(data).map(([field, value]) => [field, show(value)]),
      { rowHeight: 22, fontSize: 9 }
    );
  }
}

function documentsSection(doc: Doc, input: ReportInput, sectionNo: number): void {
  if (input.documents.length === 0) return;
  doc.addPage();
  doc.y = PAGE.margin;
  sectionTitle(doc, `Section ${sectionNo}`, 'Supporting documents');
  paragraph(doc, 'Documents are not forensically scored. Their SHA-256 fingerprints are recorded so any later change to a file can be detected.', { gap: 14 });
  table(
    doc,
    [
      { header: 'Document', width: 150 },
      { header: 'Size', width: 60 },
      { header: 'Uploaded', width: 95 },
      { header: 'SHA-256', width: 190 }
    ],
    input.documents.map((d) => [
      d.filename,
      formatBytes(d.sizeBytes),
      formatDate(d.uploadedAt),
      (x, y, w) => {
        doc.font('Courier').fontSize(6.5).fillColor(C.textSecondary).text(d.sha256Hash || '—', x, y + 7, { width: w });
      }
    ]),
    { rowHeight: 30 }
  );
}

function methodology(doc: Doc, input: ReportInput, sectionNo: number): void {
  doc.addPage();
  doc.y = PAGE.margin;
  sectionTitle(doc, `Section ${sectionNo}`, 'How to read this report');

  subheading(doc, 'Fusion score and verdict');
  paragraph(doc, `Each technique gives a score from 0 to 1. These are combined, using the weights below, into one fusion score. A fusion score up to ${AUTHENTICITY_THRESHOLDS.AUTHENTIC_MAX.toFixed(2)} is reported as Authentic, up to ${AUTHENTICITY_THRESHOLDS.SUSPICIOUS_MAX.toFixed(2)} as Suspicious, and above that as Highly Manipulated.`);
  doc.y += 4;
  const legend: Array<[string, string]> = [
    ['Authentic', LABEL_MEANING.Authentic ?? ''],
    ['Suspicious', LABEL_MEANING.Suspicious ?? ''],
    ['Highly Manipulated', LABEL_MEANING['Highly Manipulated'] ?? '']
  ];
  for (const [label, meaning] of legend) {
    ensureSpace(doc, 26);
    const y = doc.y;
    const w = pill(doc, label, PAGE.margin, y, labelTone(label), 8);
    doc.font('Helvetica').fontSize(9.5).fillColor(C.textSecondary).text(meaning, PAGE.margin + Math.max(w, 110) + 10, y + 3, { width: CONTENT_W - 130 });
    doc.y = Math.max(doc.y, y + 22) + 4;
  }

  doc.y += 8;
  subheading(doc, 'Technique score colours');
  const colours: Array<[string, number]> = [
    ['Below 0.35: no strong signs of manipulation', 0.1],
    ['0.35 to 0.70: some signs of possible manipulation', 0.5],
    ['Above 0.70: strong signs of manipulation', 0.9]
  ];
  for (const [text, sample] of colours) {
    ensureSpace(doc, 20);
    const y = doc.y;
    doc.roundedRect(PAGE.margin, y + 2, 24, 8, 4).fill(scoreTone(sample).fg);
    doc.font('Helvetica').fontSize(9.5).fillColor(C.textSecondary).text(text, PAGE.margin + 34, y, { lineBreak: false });
    doc.y = y + 18;
  }

  const weights = input.images.find((img) => img.weightsApplied && Object.keys(img.weightsApplied).length > 0)?.weightsApplied;
  if (weights) {
    doc.y += 10;
    subheading(doc, 'Technique weights');
    table(
      doc,
      [
        { header: 'Technique', width: 200 },
        { header: 'Weight in fusion score', width: 295 }
      ],
      Object.entries(weights)
        .filter(([, w]) => w > 0)
        .map(([key, w]) => [
          MODULE_TITLES[key] || key,
          (x, y, width) => {
            doc.font('Helvetica-Bold').fontSize(9.5).fillColor(C.text).text(`${Math.round(w * 100)}%`, x, y + 8, { width: 34, lineBreak: false });
            doc.roundedRect(x + 40, y + 11, width - 40, 6, 3).fill('#e8ece9');
            doc.roundedRect(x + 40, y + 11, Math.max(6, (width - 40) * w * 2), 6, 3).fill(C.primary);
          }
        ]),
      { rowHeight: 26 }
    );
  }

  subheading(doc, 'Integrity and limitations');
  paragraph(doc, 'Every file is fingerprinted with SHA-256 when uploaded, and analysis runs on a working copy so the original stays untouched. Re-computing the hash of a file and comparing it with this report shows whether the file has changed since.');
  paragraph(doc, 'Automated forensic techniques indicate likelihood, not certainty. Heavy compression, resizing or screenshots can trigger false signals, and skilled edits can go undetected. Findings should be weighed by a qualified examiner alongside the other evidence in the case.', { font: 'Helvetica-Oblique', color: C.muted });
}

/** Footer on every page except the cover: case name, confidentiality note and page numbers. */
function footers(doc: Doc, input: ReportInput): void {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    if (i === 0) continue;
    const savedBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0; // let us write inside the bottom margin without adding a page
    const y = PAGE.height - PAGE.margin + 6;
    doc.moveTo(PAGE.margin, y - 10).lineTo(PAGE.margin + CONTENT_W, y - 10).lineWidth(0.5).strokeColor(C.border).stroke();
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor(C.primary).text('LegalLens', PAGE.margin, y, { lineBreak: false, continued: true })
      .font('Helvetica').fillColor(C.muted).text(`  ·  ${clean(input.caseInfo.caseName)}  ·  Confidential`, { lineBreak: false });
    doc.font('Helvetica').fontSize(7.5).fillColor(C.muted)
      .text(`Page ${i + 1} of ${range.count}`, PAGE.margin, y, { width: CONTENT_W, align: 'right', lineBreak: false });
    doc.page.margins.bottom = savedBottom;
  }
}

export async function buildCaseReportPdf(input: ReportInput): Promise<Buffer> {
  const pictures = await Promise.all(input.images.map(preparePictures));
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: PAGE.margin,
      bufferPages: true,
      info: {
        Title: `Forensic Analysis Report — ${clean(input.caseInfo.caseName)}`,
        Author: 'LegalLens',
        Subject: 'Digital evidence forensic analysis',
        CreationDate: input.generatedAt
      }
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    try {
      cover(doc, input);
      if (!input.exhibitName) evidenceSummary(doc, input);
      input.images.forEach((img, i) => imageSection(doc, img, i, pictures[i]!));
      let sectionNo = input.exhibitName ? 1 : 2;
      if (input.documents.length > 0) documentsSection(doc, input, sectionNo++);
      methodology(doc, input, sectionNo);
      footers(doc, input);
      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}
