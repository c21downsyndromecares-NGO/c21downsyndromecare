import { c21Brand } from "./branding";
import { countSubscribers, type SubscriberRow } from "./newsletter";
import { createZip } from "./zip";

// Dependency-free .xlsx and .docx report builders (OOXML packages written through app/lib/zip.ts).
const xml = (value: string) => value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const day = (value: string | null) => (value ? value.slice(0, 10) : "");
const reportDate = (now: Date) => now.toISOString().slice(0, 10);

// Spreadsheet apps execute cells starting with = + - @ as formulas; prefix them so subscriber text is always inert.
const safeCell = (value: string) => (/^[=+\-@\t\r]/.test(value) ? `'${value}` : value);

function tableRows(rows: SubscriberRow[]): string[][] {
  return rows.map((row) => [safeCell(row.email), row.status === "subscribed" ? "Subscribed" : "Unsubscribed", day(row.subscribed_at), day(row.unsubscribed_at), row.consent ? "Yes" : "No"]);
}

export const reportColumns = ["Email", "Status", "Subscribed Date", "Unsubscribed Date", "Consent Recorded"] as const;

export function buildSubscribersXlsx(rows: SubscriberRow[], now = new Date()): Buffer {
  const counts = countSubscribers(rows);
  const cell = (ref: string, value: string | number, style = 0) => typeof value === "number"
    ? `<c r="${ref}" s="${style}"><v>${value}</v></c>`
    : `<c r="${ref}" t="inlineStr" s="${style}"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
  const sheet = (data: (string | number)[][], widths: number[], headerRow: number) => `${header}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${data.map((row, r) => `<row r="${r + 1}">${row.map((value, c) => cell(`${String.fromCharCode(65 + c)}${r + 1}`, value, r + 1 === headerRow ? 1 : 0)).join("")}</row>`).join("")}</sheetData></worksheet>`;
  const summary = sheet([
    [`${c21Brand.name} - Newsletter subscriber report`], [`Report date: ${reportDate(now)}`], [],
    ["Measure", "Count"], ["Active Subscribers", counts.active], ["Total All-Time", counts.total], ["Unsubscribed", counts.unsubscribed],
  ], [44, 14], 4);
  const list = sheet([[...reportColumns], ...tableRows(rows)], [38, 16, 18, 20, 18], 1);
  return createZip([
    { name: "[Content_Types].xml", content: `${header}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` },
    { name: "_rels/.rels", content: `${header}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: "xl/workbook.xml", content: `${header}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Summary" sheetId="1" r:id="rId1"/><sheet name="Subscribers" sheetId="2" r:id="rId2"/></sheets></workbook>` },
    { name: "xl/_rels/workbook.xml.rels", content: `${header}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: "xl/styles.xml", content: `${header}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2672B0"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>` },
    { name: "xl/worksheets/sheet1.xml", content: summary },
    { name: "xl/worksheets/sheet2.xml", content: list },
  ]);
}

export function buildSubscribersDocx(rows: SubscriberRow[], now = new Date()): Buffer {
  const counts = countSubscribers(rows);
  const run = (text: string, options: { bold?: boolean; color?: string; size?: number } = {}) => `<w:r><w:rPr>${options.bold ? "<w:b/>" : ""}${options.color ? `<w:color w:val="${options.color}"/>` : ""}<w:sz w:val="${options.size ?? 22}"/></w:rPr><w:t xml:space="preserve">${xml(text)}</w:t></w:r>`;
  const para = (content: string, spacing = 120) => `<w:p><w:pPr><w:spacing w:after="${spacing}"/></w:pPr>${content}</w:p>`;
  const tc = (text: string, width: number, head = false) => `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="2672B0"/>' : ""}</w:tcPr>${para(run(text, head ? { bold: true, color: "FFFFFF", size: 20 } : { size: 20 }), 0)}</w:tc>`;
  const widths = [3000, 1300, 1500, 1600, 1400];
  const tr = (cells: string[], head = false) => `<w:tr>${head ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}${cells.map((text, i) => tc(text, widths[i] ?? 1400, head)).join("")}</w:tr>`;
  const border = (side: string) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="BFC9D4"/>`;
  const table = `<w:tbl><w:tblPr><w:tblW w:w="8800" w:type="dxa"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(border).join("")}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${tr([...reportColumns], true)}${tableRows(rows).map((row) => tr(row)).join("")}</w:tbl>`;
  const body = [
    para(run(c21Brand.name, { bold: true, color: "2672B0", size: 36 }), 40),
    `<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="18" w:space="4" w:color="E0D00C"/></w:pBdr><w:spacing w:after="200"/></w:pPr>${run("Newsletter subscriber report", { bold: true, size: 28 })}</w:p>`,
    para(run(`Report date: ${reportDate(now)}`)),
    para(run("Summary", { bold: true, color: "2672B0", size: 26 })),
    para(run(`Active Subscribers: ${counts.active}`)), para(run(`Total All-Time: ${counts.total}`)), para(run(`Unsubscribed: ${counts.unsubscribed}`), 240),
    para(run("Subscribers", { bold: true, color: "2672B0", size: 26 })),
    table,
    '<w:p/><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1300" w:bottom="1134" w:left="1300" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>',
  ].join("");
  return createZip([
    { name: "[Content_Types].xml", content: `${header}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>` },
    { name: "_rels/.rels", content: `${header}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>` },
    { name: "word/document.xml", content: `${header}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>` },
  ]);
}

export const xlsxMime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const docxMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
