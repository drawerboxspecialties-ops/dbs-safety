"use client";

import {
  DRIVE_FORKLIFT_FOLDER,
  DRIVE_MEETINGS_FOLDER,
  forkliftDrivePath,
  hasGoogleClientId,
  safetyMeetingsPath,
  uploadDrivePdfs,
} from "@/lib/drive-archive";
import { packetUrl } from "@/lib/packet";
import { readTopicFileBlob } from "@/lib/topic-files";

export {
  DRIVE_FORKLIFT_FOLDER,
  DRIVE_MEETINGS_FOLDER,
  forkliftDrivePath,
  safetyMeetingsPath,
};

export function driveSafeName(name: string) {
  return (
    name
      .replace(/[\\/:*?"<>|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "document"
  );
}

async function blobForStoredPdf(pdf: string) {
  const direct = await readTopicFileBlob(pdf);
  if (direct) return direct;
  const href = packetUrl(pdf);
  if (!href || href.startsWith("idb:") || href.startsWith("data:")) return null;
  try {
    const res = await fetch(href);
    if (!res.ok) return null;
    return await res.blob();
  } catch {
    return null;
  }
}

/** Send one stored PDF to Drive. The local copy stays either way. */
export async function sendPdfToDrive(
  folderPath: string[],
  name: string,
  pdf: string,
) {
  if (!hasGoogleClientId()) {
    return "Saved on this browser. Google Drive is not connected for this site.";
  }
  const blob = await blobForStoredPdf(pdf);
  if (!blob) {
    throw new Error("Saved here. Could not read the file to send to Google Drive.");
  }
  const uploaded = await uploadDrivePdfs(folderPath, [
    { name: driveSafeName(name), blob },
  ]);
  const verb = uploaded.replaced ? "Updated" : "Sent to";
  return `${verb} Google Drive → ${uploaded.folder}${uploaded.email ? ` (${uploaded.email})` : ""}.`;
}
