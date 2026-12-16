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
import { preloadGoogleSignIn } from "@/lib/drive-archive";
import { pagesToPdf } from "@/lib/packet";
import { cn } from "@/lib/utils";

export function ForkliftManualUpload({
  date,
  onUpload,
}: {
  date?: string;
  onUpload: (
    file: File,
    date?: string,
  ) => Promise<{ message: string; pdf: string }>;
}) {
  const [open, setOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [pdf, setPdf] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  async function takeFiles(list: FileList | File[] | null | undefined) {
    const incoming = Array.from(list || []);
    if (!incoming.length) return;
    setBusy(true);
    setError("");
    setNote("");
    try {
      const file = await pagesToPdf(incoming);
      const saved = await onUpload(file, date);
      setPdf(saved.pdf);
      setNote(saved.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that scan.");
    } finally {
      setBusy(false);
    }
  }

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
        Upload paper sign-in
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-3xl" showCloseButton>
          <DialogHeader>
            <DialogTitle>Upload a paper forklift sign-in</DialogTitle>
            <DialogDescription>
              Use this when operators signed on paper instead of on screen. One PDF, or a photo of each page. The employee list stays the same. The scan is filed with forklift sign-in sheets and sent to Google Drive.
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
              {busy ? "Saving…" : "Drop the paper sign-in here"}
            </p>
            <p className="text-sm text-muted-foreground">
              One PDF, or a photo of each page.
            </p>
          </button>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          {note ? <p className="text-sm text-muted-foreground">{note}</p> : null}
          {pdf ? (
            <PdfFrame
              pdf={pdf}
              title="Paper forklift sign-in"
              className="h-[50vh] min-h-64 w-full rounded-xl border bg-white"
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
