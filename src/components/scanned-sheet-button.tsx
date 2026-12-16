"use client";

import { useRef, useState } from "react";
import { PdfFrame } from "@/components/pdf-frame";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useScannedSheet } from "@/lib/scanned-sheets";
import { archivePdfNames } from "@/lib/sheet-pdf";
import {
  DRIVE_MEETINGS_FOLDER,
  sendPdfToDrive,
} from "@/lib/send-to-drive";
import { preloadGoogleSignIn } from "@/lib/drive-archive";
import { getTopic } from "@/lib/topics";
import { useShopStore } from "@/lib/use-shop-store";
import { cn } from "@/lib/utils";

export function ScannedSheetButton({
  month,
  topicId,
  monthLabel,
}: {
  month: string;
  topicId: string;
  monthLabel?: string;
}) {
  const { sheet, savePages, remove } = useScannedSheet(month, topicId);
  const shop = useShopStore();
  const [open, setOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [driveNote, setDriveNote] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  async function takeFiles(list: FileList | File[] | null | undefined) {
    const incoming = Array.from(list || []);
    if (!incoming.length) return;
    setBusy(true);
    setError("");
    setDriveNote("");
    try {
      const saved = await savePages(incoming);
      const topic = getTopic(topicId, shop.store.topics);
      try {
        setDriveNote(
          await sendPdfToDrive(
            [DRIVE_MEETINGS_FOLDER],
            archivePdfNames(topic, month).scanned,
            saved.pdf,
          ),
        );
      } catch (err) {
        setDriveNote(
          err instanceof Error
            ? err.message
            : "Saved here. Google Drive did not take the file.",
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that scan.");
    } finally {
      setBusy(false);
    }
  }

  if (!month || !topicId) return null;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          setError("");
          setOpen(true);
          void preloadGoogleSignIn();
        }}
      >
        {sheet ? "Scanned sheet" : "Upload scanned sheet"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-3xl" showCloseButton>
          <DialogHeader>
            <DialogTitle>
              {sheet ? "Paper sign-in on file" : "Upload a scanned sign-in sheet"}
            </DialogTitle>
            <DialogDescription>
              {monthLabel ? `${monthLabel}. ` : ""}
              Use this when the crew signed on paper instead of on screen. The employee list stays the same. The scan is sent to Google Drive as soon as it is saved here.
            </DialogDescription>
          </DialogHeader>
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf,.pdf,image/png,image/jpeg,image/jpg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif"
            multiple
            className="hidden"
            onChange={(e) => {
              void takeFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            onDragEnter={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              void takeFiles(e.dataTransfer.files);
            }}
            className={cn(
              "rounded-xl border-2 border-dashed px-3 py-3 text-left",
              dragOver
                ? "border-cyan-400 bg-cyan-50/80"
                : "border-cyan-200/70 bg-white hover:border-cyan-300",
            )}
          >
            <p className="font-medium">
              {busy
                ? "Saving…"
                : sheet
                  ? "Replace with another scan"
                  : "Drop the scanned sheet here"}
            </p>
            <p className="text-sm text-muted-foreground">
              One PDF, or a photo of each page.
            </p>
          </button>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          {driveNote ? (
            <p className="text-sm text-muted-foreground">{driveNote}</p>
          ) : null}
          {sheet ? (
            <>
              <PdfFrame
                pdf={sheet.pdf}
                title="Scanned sign-in sheet"
                className="h-[50vh] min-h-64 w-full rounded-xl border bg-white"
              />
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="destructive"
                  disabled={busy}
                  onClick={() => {
                    setError("");
                    void remove().catch(() =>
                      setError("Could not remove that scan."),
                    );
                  }}
                >
                  Remove scanned sheet
                </Button>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
