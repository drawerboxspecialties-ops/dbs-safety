"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { ForkliftManualUpload } from "@/components/forklift-manual-upload";
import { ForkliftSignIn } from "@/components/forklift-sign-in";
import { DatePicker } from "@/components/date-picker";
import { PageFrame } from "@/components/page-frame";
import { PdfFrame } from "@/components/pdf-frame";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { preloadGoogleSignIn } from "@/lib/drive-archive";
import {
  FORKLIFT_KINDS,
  useForklift,
  type ForkliftKind,
} from "@/lib/forklift-store";
import {
  DRIVE_FORKLIFT_FOLDER,
  driveSafeName,
  safetyMeetingsPath,
  sendPdfToDrive,
} from "@/lib/send-to-drive";
import { formatMeetingDate } from "@/lib/meeting-record";
import { resolveTopicFileUrl } from "@/lib/topic-files";
import { cn } from "@/lib/utils";

export default function ForkliftPage() {
  const { files, ready, addFiles, updateFile, removeFile } = useForklift();
  const [kind, setKind] = useState<ForkliftKind>("documentation");
  const [selectedId, setSelectedId] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [driveNote, setDriveNote] = useState("");

  useEffect(() => {
    void preloadGoogleSignIn();
  }, []);
  const [pendingRemove, setPendingRemove] = useState("");
  const [showSignIn, setShowSignIn] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const visible = useMemo(
    () =>
      files
        .filter((file) => file.kind === kind)
        .sort((a, b) => b.date.localeCompare(a.date) || b.addedAt.localeCompare(a.addedAt)),
    [files, kind],
  );
  const selected =
    visible.find((file) => file.id === selectedId) || visible[0] || null;
  const active = FORKLIFT_KINDS.find((item) => item.id === kind)!;

  async function takeFiles(list: FileList | File[] | null | undefined) {
    const incoming = Array.from(list || []);
    if (!incoming.length) return;
    setBusy(true);
    setError("");
    setDriveNote("");
    try {
      const added = await addFiles(kind, incoming);
      if (added[0]) setSelectedId(added[0].id);
      const notes: string[] = [];
      for (const file of added) {
        try {
          notes.push(
            await sendPdfToDrive(
              [
                ...safetyMeetingsPath(file.date.slice(0, 7)),
                DRIVE_FORKLIFT_FOLDER,
                active.label,
              ],
              `${file.date} ${driveSafeName(file.title)}.pdf`,
              file.pdf,
            ),
          );
        } catch (err) {
          notes.push(
            err instanceof Error
              ? err.message
              : "Saved here. Google Drive did not take the file.",
          );
        }
      }
      if (notes.length) setDriveNote(notes[notes.length - 1]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add that file.");
    } finally {
      setBusy(false);
    }
  }

  async function saveSignInPdf(file: File) {
    const added = await addFiles("sign-in", [file]);
    const label =
      FORKLIFT_KINDS.find((item) => item.id === "sign-in")?.label ||
      "Sign-in sheets";
    let message = "Saved on this browser.";
    for (const item of added) {
      try {
        message = await sendPdfToDrive(
          [
            ...safetyMeetingsPath(item.date.slice(0, 7)),
            DRIVE_FORKLIFT_FOLDER,
            label,
          ],
          `${item.date} ${driveSafeName(item.title)}.pdf`,
          item.pdf,
        );
      } catch (err) {
        message =
          err instanceof Error
            ? err.message
            : "Saved here. Google Drive did not take the file.";
      }
    }
    return message;
  }

  function shopDateISO() {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Los_Angeles",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  }

  function paperSignInTitle() {
    const time = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date());
    return `Forklift scanned sign-in ${time}`;
  }

  async function saveManualScan(file: File, date?: string) {
    const added = await addFiles("sign-in", [file], {
      title: paperSignInTitle(),
      date: date || shopDateISO(),
    });
    setKind("sign-in");
    if (added[0]) setSelectedId(added[0].id);
    const label =
      FORKLIFT_KINDS.find((item) => item.id === "sign-in")?.label ||
      "Sign-in sheets";
    let message = "Saved on this browser.";
    const item = added[0];
    if (item) {
      try {
        message = await sendPdfToDrive(
          [
            ...safetyMeetingsPath(item.date.slice(0, 7)),
            DRIVE_FORKLIFT_FOLDER,
            label,
          ],
          `${item.date} ${driveSafeName(item.title)}.pdf`,
          item.pdf,
        );
      } catch (err) {
        message =
          err instanceof Error
            ? err.message
            : "Saved here. Google Drive did not take the file.";
      }
    }
    return { message, pdf: item?.pdf || "" };
  }

  async function downloadSelected() {
    if (!selected) return;
    const url = await resolveTopicFileUrl(selected.pdf);
    if (!url) {
      setError("Could not open that file.");
      return;
    }
    const link = document.createElement("a");
    link.href = url;
    link.download = selected.fileName || `${selected.title}.pdf`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  if (!ready) {
    return (
      <PageFrame>
        <p className="text-muted-foreground">Loading…</p>
      </PageFrame>
    );
  }

  return (
    <PageFrame fill>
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

      <div className="mb-3 flex shrink-0 flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Forklift</h1>
          <p className="text-sm text-muted-foreground">
            Documentation, training, and sign-in. Use the on-screen sheet, or upload a paper sign-in when operators signed by hand. Separate from the monthly safety topic. Uploads go to Google Drive and stay on this browser.
          </p>
        </div>
        {showSignIn ? null : (
          <div className="flex flex-wrap gap-2">
            <ForkliftManualUpload onUpload={saveManualScan} />
            <Button type="button" onClick={() => setShowSignIn(true)}>
              Sign-in sheet
            </Button>
          </div>
        )}
      </div>

      {showSignIn ? (
        <ForkliftSignIn
          onBack={() => setShowSignIn(false)}
          onSavePdf={saveSignInPdf}
          onSaveManual={saveManualScan}
        />
      ) : null}

      {showSignIn ? null : (
      <>

      <div className="mb-3 flex shrink-0 flex-wrap gap-2">
        {FORKLIFT_KINDS.map((item) => {
          const count = files.filter((file) => file.kind === item.id).length;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setKind(item.id);
                setSelectedId("");
                setError("");
              }}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm",
                kind === item.id
                  ? "border-cyan-400 bg-cyan-50 text-cyan-950"
                  : "border-transparent bg-white text-foreground",
              )}
            >
              {item.label}
              <span className="ml-1.5 text-xs text-muted-foreground">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)]">
        <div className="flex min-h-0 flex-col gap-3">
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
              "shrink-0 rounded-xl border-2 border-dashed px-3 py-4 text-left transition",
              dragOver
                ? "border-cyan-400 bg-cyan-50/80"
                : "border-cyan-200/70 bg-white/70 hover:border-cyan-300",
            )}
          >
            <p className="font-medium">
              {busy ? "Saving…" : `Drop ${active.label.toLowerCase()} here`}
            </p>
            <p className="text-sm text-muted-foreground">
              PDF or a photo of the page. You can add more than one.
            </p>
          </button>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          {driveNote ? (
            <p className="text-sm text-muted-foreground">{driveNote}</p>
          ) : null}

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5">
            {visible.length === 0 ? (
              <p className="rounded-xl border bg-white/70 px-3 py-4 text-sm text-muted-foreground">
                {active.hint} Nothing is filed here yet.
              </p>
            ) : (
              visible.map((file) => (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => setSelectedId(file.id)}
                  className={cn(
                    "w-full rounded-xl border px-3 py-2.5 text-left",
                    selected?.id === file.id
                      ? "border-cyan-400/80 bg-cyan-50/80 ring-1 ring-cyan-300/70"
                      : "border-transparent bg-white/80 hover:bg-white",
                  )}
                >
                  <p className="truncate font-medium">{file.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatMeetingDate(file.date)}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="flex min-h-[24rem] flex-col rounded-xl border bg-white p-3 lg:min-h-0">
          {selected ? (
            <>
              <div className="mb-3 flex shrink-0 flex-wrap items-end justify-between gap-3">
                <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
                  <div className="grid gap-1">
                    <Label htmlFor="forklift-title">Title</Label>
                    <Input
                      id="forklift-title"
                      value={selected.title}
                      onChange={(e) =>
                        updateFile(selected.id, { title: e.target.value })
                      }
                      className="h-9 text-sm"
                    />
                  </div>
                  <div className="grid gap-1">
                    <Label>Date on the document</Label>
                    <DatePicker
                      value={selected.date}
                      onChange={(date) => updateFile(selected.id, { date })}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" onClick={() => void downloadSelected()}>
                    Download
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => setPendingRemove(selected.id)}
                  >
                    <Trash2 />
                    Remove
                  </Button>
                </div>
              </div>
              <PdfFrame
                pdf={selected.pdf}
                title={selected.title}
                className="min-h-0 w-full flex-1 rounded-xl border bg-white"
              />
            </>
          ) : (
            <div className="m-auto max-w-md text-center">
              <p className="font-medium">{active.label}</p>
              <p className="mt-1 text-sm text-muted-foreground">{active.hint}</p>
            </div>
          )}
        </div>
      </div>

      <Dialog
        open={pendingRemove !== ""}
        onOpenChange={(open) => {
          if (!open) setPendingRemove("");
        }}
      >
        <DialogContent className="sm:max-w-md" showCloseButton>
          <DialogHeader>
            <DialogTitle>Remove this file?</DialogTitle>
            <DialogDescription>
              {pendingRemove
                ? `${files.find((file) => file.id === pendingRemove)?.title || "This file"} will be deleted from this browser.`
                : "This file will be deleted from this browser."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingRemove("")}>
              Keep it
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                const id = pendingRemove;
                setPendingRemove("");
                if (selectedId === id) setSelectedId("");
                void removeFile(id);
              }}
            >
              Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </>
      )}
    </PageFrame>
  );
}
