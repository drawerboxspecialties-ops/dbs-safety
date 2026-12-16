"use client";

import { useEffect, useState } from "react";
import { todayISO } from "@/lib/meeting-store";
import { normalizeTopicUpload, titleFromPdfName } from "@/lib/packet";
import { deleteTopicFileBlob, saveTopicFileBlob } from "@/lib/topic-files";

export const FORKLIFT_KINDS = [
  {
    id: "documentation",
    label: "Documentation",
    hint: "Licenses, inspections, and the written forklift program.",
  },
  {
    id: "training",
    label: "Training",
    hint: "The packet operators train from.",
  },
  {
    id: "sign-in",
    label: "Sign-in sheets",
    hint: "Paper scans and completed sign-in sheets from forklift training.",
  },
] as const;

export type ForkliftKind = (typeof FORKLIFT_KINDS)[number]["id"];

export type ForkliftFile = {
  id: string;
  kind: ForkliftKind;
  title: string;
  fileName: string;
  pdf: string;
  date: string;
  addedAt: string;
};

const KEY = "dbs-safety-forklift";

function newId() {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `forklift-${Date.now()}`;
}

function isKind(value: string): value is ForkliftKind {
  return FORKLIFT_KINDS.some((kind) => kind.id === value);
}

export function loadForklift(): ForkliftFile[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is ForkliftFile => {
      if (!item || typeof item !== "object") return false;
      const file = item as ForkliftFile;
      return (
        typeof file.id === "string" &&
        isKind(file.kind) &&
        typeof file.title === "string" &&
        typeof file.pdf === "string" &&
        typeof file.date === "string"
      );
    });
  } catch {
    return [];
  }
}

function saveForklift(files: ForkliftFile[]) {
  localStorage.setItem(KEY, JSON.stringify(files));
}

export function useForklift() {
  const [files, setFiles] = useState<ForkliftFile[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setFiles(loadForklift());
    setReady(true);
  }, []);

  function commit(next: ForkliftFile[]) {
    setFiles(next);
    saveForklift(next);
  }

  async function addFiles(
    kind: ForkliftKind,
    incoming: File[],
    extras?: { date?: string; title?: string },
  ) {
    const stored: ForkliftFile[] = [];
    const dated =
      extras?.date && /^\d{4}-\d{2}-\d{2}$/.test(extras.date)
        ? extras.date
        : todayISO();
    for (const file of incoming) {
      const readyFile = await normalizeTopicUpload(file);
      if (readyFile.size > 25 * 1024 * 1024) {
        throw new Error("File must be under 25 MB.");
      }
      let pdf = "";
      try {
        pdf = await saveTopicFileBlob(readyFile, readyFile.name);
      } catch {
        throw new Error(
          "Could not save that file on this device. Try a smaller PDF or image.",
        );
      }
      stored.push({
        id: newId(),
        kind,
        title: extras?.title?.trim() || titleFromPdfName(file.name),
        fileName: readyFile.name,
        pdf,
        date: dated,
        addedAt: new Date().toISOString(),
      });
    }
    const next = [...stored, ...loadForklift()];
    commit(next);
    return stored;
  }

  function updateFile(id: string, patch: Partial<Pick<ForkliftFile, "title" | "date" | "kind">>) {
    commit(
      files.map((file) => (file.id === id ? { ...file, ...patch } : file)),
    );
  }

  async function removeFile(id: string) {
    const current = files.find((file) => file.id === id);
    if (current) await deleteTopicFileBlob(current.pdf);
    commit(files.filter((file) => file.id !== id));
  }

  return { files, ready, addFiles, updateFile, removeFile };
}
