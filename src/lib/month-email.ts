import {
  hasGoogleClientId,
  hasGoogleSession,
  listSafetyMonthPdfs,
  sendGmailMessage,
} from "@/lib/drive-archive";
import {
  blobFromUrl,
  buildEmailDraft,
  buildRawEmail,
  downloadBlob,
  loadLastEmailTo,
  saveLastEmailTo,
} from "@/lib/email-sheet";
import { packetUrl } from "@/lib/packet";
import { scannedSheetsInMonth } from "@/lib/scanned-sheets";
import { archivePdfNames } from "@/lib/sheet-pdf";
import { formatMonthName, monthTopics, type ShopStore } from "@/lib/shop-data";
import { readTopicFileBlob } from "@/lib/topic-files";
import type { Topic } from "@/lib/topics";

const SENT_KEY = "dbs-safety-month-email-sent";

export function previousMonthKey(current = shopMonthKey()) {
  const [year, month] = current.split("-").map(Number);
  const date = new Date(year, month - 2, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function shopDateISO(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function shopMonthKey(now = new Date()) {
  return shopDateISO(now).slice(0, 7);
}

/** The day before the last day of that month, as YYYY-MM-DD. */
export function monthSendDate(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number);
  const last = new Date(year, month, 0).getDate();
  return `${monthKey}-${String(last - 1).padStart(2, "0")}`;
}

export function monthReadyToEmail(monthKey: string, today = shopDateISO()) {
  return /^\d{4}-\d{2}$/.test(monthKey) && monthSendDate(monthKey) <= today;
}

/** Current month once its send day has arrived, otherwise the month before. */
export function monthToSendAutomatically(now = new Date()) {
  const today = shopDateISO(now);
  const current = today.slice(0, 7);
  if (today >= monthSendDate(current)) return current;
  return previousMonthKey(current);
}

export function loadEmailedMonths(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(SENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string");
  } catch {
    return [];
  }
}

export function markMonthEmailed(month: string) {
  const next = [...new Set([...loadEmailedMonths(), month])];
  try {
    localStorage.setItem(SENT_KEY, JSON.stringify(next));
  } catch {
    /* the draft is already downloaded */
  }
  return next;
}

/** Months whose send day has arrived and that still need the email, oldest first. */
export function monthsDueForEmail(
  sent: string[],
  candidates: string[],
  now = new Date(),
) {
  const today = shopDateISO(now);
  return [...new Set(candidates)]
    .filter((key) => monthReadyToEmail(key, today) && !sent.includes(key))
    .sort();
}

export function monthsWithSafetyRecords(store: ShopStore) {
  const keys = new Set<string>([
    ...Object.keys(store.schedule),
    ...Object.keys(store.moreTopics || {}),
  ]);
  if (typeof window !== "undefined") {
    const raw = localStorage.getItem("dbs-safety-scanned-sheets");
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Record<string, { month?: string }>;
        for (const sheet of Object.values(parsed)) {
          if (sheet?.month) keys.add(sheet.month);
        }
      } catch {
        /* ignore */
      }
    }
  }
  return [...keys];
}

async function blobForPdf(pdf: string) {
  const stored = await readTopicFileBlob(pdf);
  if (stored) return stored;
  const href = packetUrl(pdf);
  if (!href || href.startsWith("idb:") || href.startsWith("data:")) return null;
  try {
    return await blobFromUrl(href);
  } catch {
    return null;
  }
}

function uniqueFilename(name: string, used: Set<string>) {
  const clean = name.replace(/["\r\n]/g, " ").trim() || "attachment.pdf";
  if (!used.has(clean)) {
    used.add(clean);
    return clean;
  }
  const dot = clean.lastIndexOf(".");
  const stem = dot > 0 ? clean.slice(0, dot) : clean;
  const ext = dot > 0 ? clean.slice(dot) : "";
  let n = 2;
  while (used.has(`${stem} (${n})${ext}`)) n += 1;
  const next = `${stem} (${n})${ext}`;
  used.add(next);
  return next;
}

export async function buildMonthEmail(
  store: ShopStore,
  month: string,
  opts?: { allowPrompt?: boolean },
) {
  const scans = scannedSheetsInMonth(month);
  const topicIds = [
    ...new Set([
      ...monthTopics(store.schedule, store.moreTopics, month),
      ...scans.map((sheet) => sheet.topic),
    ]),
  ];
  const label = /^\d{4}-\d{2}$/.test(month)
    ? `${formatMonthName(month)} ${month.slice(0, 4)}`
    : month;
  const topicLines: string[] = [];
  const attachments: { filename: string; pdf: Blob }[] = [];
  const usedNames = new Set<string>();

  for (const id of topicIds) {
    const topic = store.topics.find((item) => item.id === id);
    const named = topic || ({
      id,
      title: id,
      shortTitle: id,
      pdf: "",
    } as Topic);
    topicLines.push(topic?.title || id);
    if (topic?.pdf) {
      const talk = await blobForPdf(topic.pdf);
      if (talk) {
        attachments.push({
          filename: uniqueFilename(archivePdfNames(named, month).talk, usedNames),
          pdf: talk,
        });
      }
    }
    const scan = scans.find((sheet) => sheet.topic === id);
    if (scan) {
      const paper = await blobForPdf(scan.pdf);
      if (paper) {
        attachments.push({
          filename: uniqueFilename(archivePdfNames(named, month).scanned, usedNames),
          pdf: paper,
        });
      }
    }
  }

  try {
    const driveFiles = await listSafetyMonthPdfs(month, Boolean(opts?.allowPrompt));
    for (const file of driveFiles) {
      if (usedNames.has(file.filename)) continue;
      attachments.push({
        filename: uniqueFilename(file.filename, usedNames),
        pdf: file.pdf,
      });
    }
  } catch {
    /* keep the files already on this browser */
  }

  const body = [
    `${label} safety meeting`,
    "",
    topicLines.length ? "Topics:" : "No topic was filed for this month.",
    ...topicLines.map((line) => `- ${line}`),
    "",
    attachments.length
      ? "Every topic file for this month and the uploaded sign-in sheet are attached."
      : "No topic file or scanned sign-in was available to attach.",
    "",
    "Prepared by DBS Safety.",
  ].join("\n");

  return {
    label,
    subject: `DBS Safety — ${label}`,
    body,
    attachments,
    filename: `DBS Safety ${label}.eml`,
  };
}

export async function deliverMonthEmail(
  store: ShopStore,
  month: string,
  to: string,
  allowPrompt = true,
) {
  const packet = await buildMonthEmail(store, month, { allowPrompt });
  if (!packet.attachments.length) {
    throw new Error(
      `Nothing to attach for ${packet.label}. Add the topic file or the scanned sign-in first.`,
    );
  }
  saveLastEmailTo(to);
  if (hasGoogleClientId()) {
    const raw = await buildRawEmail({
      to,
      subject: packet.subject,
      body: packet.body,
      attachments: packet.attachments,
    });
    const sent = await sendGmailMessage(raw, allowPrompt);
    markMonthEmailed(month);
    return { ...packet, sent: true as const, from: sent.from };
  }
  const eml = await buildEmailDraft({
    to,
    subject: packet.subject,
    body: packet.body,
    attachments: packet.attachments,
  });
  downloadBlob(eml, packet.filename);
  markMonthEmailed(month);
  return { ...packet, sent: false as const, from: "" };
}

export function gmailReadyToSend() {
  return hasGoogleClientId() && hasGoogleSession();
}

export function savedEmailTo() {
  return loadLastEmailTo();
}
