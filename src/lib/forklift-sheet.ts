import { jsPDF } from "jspdf";
import { EMPLOYEES, departmentOptions, type Employee } from "@/lib/employees";
import { EMPLOYER, TRAINER_CERT, formatMeetingDate, isSigned } from "@/lib/meeting-record";
import { todayISO } from "@/lib/meeting-store";
import { normalizeSignature } from "@/lib/signature-image";

export const FORKLIFT_EMPTY_ROWS = 8;

export type ForkliftSignRow = {
  id: string;
  employeeId: string;
  name: string;
  dept: string;
  sig: string;
};

export type ForkliftSignSheet = {
  date: string;
  subject: string;
  trainer: string;
  trainerTitle: string;
  trainerSig: string;
  rows: ForkliftSignRow[];
};

const KEY = "dbs-safety-forklift-signin";
const LIST_KEY = "dbs-safety-forklift-saved-list";

export type ForkliftSavedPerson = {
  employeeId: string;
  name: string;
  dept: string;
};

export function forkliftEmployees(): Employee[] {
  return [...EMPLOYEES].sort((a, b) => a.name.localeCompare(b.name));
}

export function forkliftDepartments() {
  return departmentOptions().filter((dept) =>
    EMPLOYEES.some((person) => person.department === dept),
  );
}

function newRow(): ForkliftSignRow {
  const id =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `row-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return { id, employeeId: "", name: "", dept: "", sig: "" };
}

export function emptyForkliftSheet(): ForkliftSignSheet {
  return {
    date: todayISO(),
    subject: "Forklift training",
    trainer: "",
    trainerTitle: "",
    trainerSig: "",
    rows: Array.from({ length: FORKLIFT_EMPTY_ROWS }, () => newRow()),
  };
}

export function blankForkliftRow() {
  return newRow();
}

function isRow(value: unknown): value is ForkliftSignRow {
  if (!value || typeof value !== "object") return false;
  const row = value as ForkliftSignRow;
  return (
    typeof row.id === "string" &&
    typeof row.name === "string" &&
    typeof row.dept === "string" &&
    typeof row.sig === "string"
  );
}

export function loadForkliftSheet(): ForkliftSignSheet {
  if (typeof window === "undefined") return emptyForkliftSheet();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyForkliftSheet();
    const parsed = JSON.parse(raw) as ForkliftSignSheet;
    if (!parsed || !Array.isArray(parsed.rows) || parsed.rows.length === 0) {
      return emptyForkliftSheet();
    }
    return {
      date: typeof parsed.date === "string" ? parsed.date : todayISO(),
      subject:
        typeof parsed.subject === "string" && parsed.subject.trim()
          ? parsed.subject
          : "Forklift training",
      trainer: typeof parsed.trainer === "string" ? parsed.trainer : "",
      trainerTitle:
        typeof parsed.trainerTitle === "string" ? parsed.trainerTitle : "",
      trainerSig: typeof parsed.trainerSig === "string" ? parsed.trainerSig : "",
      rows: parsed.rows.filter(isRow).map((row) => ({
        ...row,
        employeeId: typeof row.employeeId === "string" ? row.employeeId : "",
      })),
    };
  } catch {
    return emptyForkliftSheet();
  }
}

export function saveForkliftSheet(sheet: ForkliftSignSheet) {
  localStorage.setItem(KEY, JSON.stringify(sheet));
}

export function loadSavedForkliftList(): ForkliftSavedPerson[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LIST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is ForkliftSavedPerson => {
      if (!item || typeof item !== "object") return false;
      const person = item as ForkliftSavedPerson;
      return (
        typeof person.name === "string" &&
        person.name.trim() !== "" &&
        typeof person.dept === "string" &&
        typeof person.employeeId === "string"
      );
    });
  } catch {
    return [];
  }
}

export function saveSavedForkliftList(rows: ForkliftSignRow[]) {
  const list = rows
    .filter((row) => row.name.trim())
    .map((row) => ({
      employeeId: row.employeeId,
      name: row.name.trim(),
      dept: row.dept,
    }));
  localStorage.setItem(LIST_KEY, JSON.stringify(list));
  return list.length;
}

async function addSignatureImage(
  doc: jsPDF,
  dataUrl: string,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const src = await normalizeSignature(dataUrl);
  const format = src.includes("image/png") ? "PNG" : "JPEG";
  doc.addImage(src, format, x, y, w, h);
}

export async function buildForkliftSignPdf(sheet: ForkliftSignSheet): Promise<Blob> {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const pageW = doc.internal.pageSize.getWidth();
  const left = 40;
  const right = pageW - 40;
  const width = right - left;
  const bottom = doc.internal.pageSize.getHeight() - 40;
  let y = 44;
  const rowH = 22;

  function ensure(space: number) {
    if (y + space <= bottom) return;
    doc.addPage();
    y = 44;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(EMPLOYER, left, y);
  y += 16;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text("Forklift training sign-in", left, y);
  y += 18;
  doc.setFontSize(10);
  doc.text(`Date: ${formatMeetingDate(sheet.date) || sheet.date}`, left, y);
  doc.text(`Topic: ${sheet.subject || "Forklift training"}`, left + 220, y);
  y += 14;
  doc.text(`Trainer: ${sheet.trainer || ""}`, left, y);
  y += 18;

  const cols = [left, left + 36, left + width * 0.52, left + width * 0.74, right];

  function headerRow() {
    ensure(rowH);
    doc.setFillColor(0, 0, 0);
    doc.rect(left, y - 10, width, rowH, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    const labels = ["No.", "Employee name", "Department", "Employee signature"];
    for (let i = 0; i < labels.length; i += 1) {
      const mid = (cols[i] + cols[i + 1]) / 2;
      doc.text(labels[i], mid, y, { align: "center" });
    }
    doc.setTextColor(0, 0, 0);
    y += 12;
  }

  headerRow();
  for (let i = 0; i < sheet.rows.length; i += 1) {
    const row = sheet.rows[i];
    ensure(rowH + 16);
    if (y < 60) headerRow();
    const rowTop = y - 10;
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.4);
    doc.rect(left, rowTop, width, rowH);
    for (const x of cols.slice(1, -1)) doc.line(x, rowTop, x, rowTop + rowH);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    const textY = y + 2;
    doc.text(String(i + 1), (cols[0] + cols[1]) / 2, textY, { align: "center" });
    if (row.name) doc.text(row.name.slice(0, 42), cols[1] + 4, textY);
    if (row.dept) {
      doc.text(row.dept.slice(0, 18), (cols[2] + cols[3]) / 2, textY, {
        align: "center",
      });
    }
    if (isSigned(row.sig)) {
      try {
        await addSignatureImage(doc, row.sig, cols[3] + 4, rowTop + 3, 120, 16);
      } catch {
        doc.text("Signed", cols[3] + 4, textY);
      }
    }
    y += rowH;
  }

  y += 12;
  ensure(96);
  doc.setLineWidth(1);
  doc.rect(left, y, width, 88);
  y += 16;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("TRAINER CERTIFICATION", left + 8, y);
  y += 14;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const cert = doc.splitTextToSize(TRAINER_CERT, width - 16);
  doc.text(cert, left + 8, y);
  y += cert.length * 11 + 8;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("Trainer signature", left + 8, y);
  doc.text(`Title: ${sheet.trainerTitle || ""}`, left + width / 2, y);
  if (isSigned(sheet.trainerSig)) {
    try {
      await addSignatureImage(doc, sheet.trainerSig, left + 110, y - 12, 140, 18);
    } catch {
      /* leave the label */
    }
  }

  return doc.output("blob");
}
