"use client";

import { useEffect, useState } from "react";
import { appendPdfPages, pagesToPdf } from "@/lib/packet";
import {
  deleteTopicFileBlob,
  readTopicFileBlob,
  saveTopicFileBlob,
} from "@/lib/topic-files";

export type ScannedSheet = {
  month: string;
  topic: string;
  fileName: string;
  pdf: string;
  addedAt: string;
};

const KEY = "dbs-safety-scanned-sheets";
const EVENT = "dbs-scanned-sheets";

export function scannedSheetId(month: string, topic: string) {
  return `${month}::${topic}`;
}

function loadAll(): Record<string, ScannedSheet> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as Record<string, ScannedSheet>;
  } catch {
    return {};
  }
}

function writeAll(sheets: Record<string, ScannedSheet>) {
  localStorage.setItem(KEY, JSON.stringify(sheets));
  window.dispatchEvent(new Event(EVENT));
}

export function scannedSheetsInMonth(month: string): ScannedSheet[] {
  if (!month) return [];
  return Object.values(loadAll()).filter(
    (sheet) => sheet.month === month && typeof sheet.pdf === "string",
  );
}

export function scannedSheetFor(month: string, topic: string): ScannedSheet | null {
  if (!month || !topic) return null;
  const sheet = loadAll()[scannedSheetId(month, topic)];
  if (!sheet || typeof sheet.pdf !== "string") return null;
  return sheet;
}

export function useScannedSheet(month: string, topic: string) {
  const [sheet, setSheet] = useState<ScannedSheet | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const load = () => setSheet(scannedSheetFor(month, topic));
    load();
    setReady(true);
    window.addEventListener(EVENT, load);
    return () => window.removeEventListener(EVENT, load);
  }, [month, topic]);

  async function savePages(files: File[], mode: "add" | "replace" = "replace") {
    const incoming = await pagesToPdf(files);
    const id = scannedSheetId(month, topic);
    const all = loadAll();
    const previous = all[id];
    let pdfFile = incoming;
    if (mode === "add" && previous?.pdf) {
      const existing = await readTopicFileBlob(previous.pdf);
      if (!existing) {
        throw new Error("The scan on file could not be opened. It was left as it is.");
      }
      try {
        pdfFile = await appendPdfPages(existing, incoming);
      } catch {
        throw new Error("Could not add those pages to the scan already on file.");
      }
    }
    if (pdfFile.size > 25 * 1024 * 1024) {
      throw new Error("File must be under 25 MB.");
    }
    const pdf = await saveTopicFileBlob(pdfFile, pdfFile.name);
    if (previous?.pdf && previous.pdf !== pdf) {
      await deleteTopicFileBlob(previous.pdf);
    }
    const next: ScannedSheet = {
      month,
      topic,
      fileName: pdfFile.name,
      pdf,
      addedAt: new Date().toISOString(),
    };
    all[id] = next;
    writeAll(all);
    setSheet(next);
    return next;
  }

  async function remove() {
    const id = scannedSheetId(month, topic);
    const all = loadAll();
    const previous = all[id];
    if (previous?.pdf) await deleteTopicFileBlob(previous.pdf);
    delete all[id];
    writeAll(all);
    setSheet(null);
  }

  return { sheet, ready, savePages, remove, readTopicFileBlob };
}
