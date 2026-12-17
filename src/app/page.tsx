"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { MonthCalendar } from "@/components/month-calendar";
import { PageFrame } from "@/components/page-frame";
import { requestMonthEmail } from "@/components/month-end-email";
import { ScannedSheetButton } from "@/components/scanned-sheet-button";
import { SignInSheet } from "@/components/sign-in-sheet";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { preloadGoogleSignIn } from "@/lib/drive-archive";
import { progressForMonth, useMeeting } from "@/lib/meeting-store";
import { PdfFrame } from "@/components/pdf-frame";
import { ingestPdf, packetUrl } from "@/lib/packet";
import {
  formatMonthName,
  formatMonthShort,
  addTopicToMonth,
  monthTopic,
  monthTopics,
  removeTopicFromMonth as dropTopicFromMonth,
  removeTopicEverywhere,
  yearMonths,
} from "@/lib/shop-data";
import { archivePdfNames } from "@/lib/sheet-pdf";
import { safetyMeetingsPath, sendPdfToDrive } from "@/lib/send-to-drive";
import { getTopic, type Topic } from "@/lib/topics";
import { useShopStore } from "@/lib/use-shop-store";
import { cn } from "@/lib/utils";

export default function HomePage() {
  const { meeting, update, ready } = useMeeting();
  const shop = useShopStore();
  const catalog = shop.store.topics;
  const [year, setYear] = useState(() =>
    Number((meeting.month || shop.monthKey).slice(0, 4)),
  );
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [driveNote, setDriveNote] = useState("");
  const [expanded, setExpanded] = useState("");
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [pickedTopic, setPickedTopic] = useState("");
  const [assignYear, setAssignYear] = useState(() =>
    new Date().getFullYear(),
  );
  const [clearMonth, setClearMonth] = useState("");
  const [deleteTopicId, setDeleteTopicId] = useState("");
  const [showSheet, setShowSheet] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!ready) return;
    const nextMonth = meeting.month || shop.monthKey;
    setYear(Number(nextMonth.slice(0, 4)));
  }, [ready, meeting.month, shop.monthKey]);

  useEffect(() => {
    void preloadGoogleSignIn();
  }, []);

  async function publishTalk(topic: Topic, monthKey: string) {
    if (!topic.pdf || topic.source !== "upload") return;
    try {
      setDriveNote(
        await sendPdfToDrive(
          safetyMeetingsPath(monthKey),
          archivePdfNames(topic, monthKey).talk,
          topic.pdf,
        ),
      );
    } catch (err) {
      setDriveNote(
        err instanceof Error
          ? err.message
          : "Saved here. Google Drive did not take the file.",
      );
    }
  }

  function showMonth(topicId: string, monthKey: string) {
    if (topicId) update({ topic: topicId, month: monthKey });
    else update({ month: monthKey });
    setPickedTopic(topicId);
    setYear(Number(monthKey.slice(0, 4)));
    setExpanded(monthKey);
  }

  function expandMonth(topicId: string, monthKey: string) {
    if (expanded === monthKey && !showSheet) {
      setExpanded("");
      return;
    }
    setShowSheet(false);
    showMonth(topicId, monthKey);
  }

  async function assignTopicToMonth(topicId: string, monthKey: string) {
    const already = monthTopics(
      shop.store.schedule,
      shop.store.moreTopics,
      monthKey,
    );
    if (already.includes(topicId)) {
      setError("That talk is already on this month.");
      showMonth(topicId, monthKey);
      return;
    }
    const next = addTopicToMonth(
      shop.store.schedule,
      shop.store.moreTopics,
      monthKey,
      topicId,
    );
    setError("");
    await shop.save(next);
    showMonth(topicId, monthKey);
    const item = getTopic(topicId, catalog);
    if (item.source === "upload") void publishTalk(item, monthKey);
  }

  async function removeTopicFromMonth(monthKey: string, topicId: string) {
    const next = dropTopicFromMonth(
      shop.store.schedule,
      shop.store.moreTopics,
      monthKey,
      topicId,
    );
    await shop.save(next);
    setClearMonth("");
    setError("");
    const left = monthTopics(next.schedule, next.moreTopics, monthKey);
    showMonth(left[0] || "", monthKey);
  }

  async function removeTopicPermanently(topicId: string) {
    const next = removeTopicEverywhere(
      catalog,
      shop.store.schedule,
      topicId,
      shop.store.moreTopics,
    );
    await shop.save(next);
    setDeleteTopicId("");
    setError("");
    if (expanded) {
      const left = monthTopics(next.schedule, next.moreTopics, expanded);
      showMonth(left[0] || "", expanded);
    }
  }

  function queueFiles(list: FileList | File[] | null | undefined) {
    const files = Array.from(list || []).filter((file) => file.size > 0);
    if (!files.length) return;
    setError("");
    if (expanded) {
      void assignFilesToMonth(expanded, files);
      return;
    }
    setPendingFiles(files);
    setAssignYear(year);
  }

  async function assignFilesToMonth(monthKey: string, files = pendingFiles) {
    if (!files.length) return;
    setBusy(true);
    setError("");
    try {
      let current = shop.store;
      let lastId = "";
      for (const file of files) {
        const created = await ingestPdf(file, current.topics);
        const next = addTopicToMonth(
          current.schedule,
          current.moreTopics,
          monthKey,
          created.id,
        );
        current = await shop.save({
          topics: [...current.topics, created],
          schedule: next.schedule,
          moreTopics: next.moreTopics,
        });
        lastId = created.id;
        void publishTalk(created, monthKey);
      }
      setPendingFiles([]);
      if (lastId) showMonth(lastId, monthKey);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add PDF.");
    } finally {
      setBusy(false);
    }
  }

  const monthIds = expanded
    ? monthTopics(shop.store.schedule, shop.store.moreTopics, expanded)
    : [];
  const expandedTopicId = monthIds.includes(pickedTopic)
    ? pickedTopic
    : monthIds[0] || "";
  const expandedTopic = expandedTopicId
    ? getTopic(expandedTopicId, catalog)
    : null;
  const caught =
    expanded && expandedTopicId
      ? progressForMonth(expanded, expandedTopicId)
      : null;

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
        className="hidden"
        multiple
        onChange={(e) => {
          queueFiles(e.target.files);
          e.target.value = "";
        }}
      />

      <div className="min-h-0 flex-1">
        <MonthCalendar
          title="Safety Topic"
          year={year}
          now={shop.monthKey}
          selected={expanded}
          schedule={shop.store.schedule}
          moreTopics={shop.store.moreTopics}
          topics={catalog}
          ready={ready}
          disabled={busy}
          onYearChange={(nextYear) => {
            setYear(nextYear);
            if (expanded && !expanded.startsWith(`${nextYear}-`)) {
              setExpanded("");
              setShowSheet(false);
            }
          }}
          printFocus={showSheet}
          onSelect={(key, topicId) => expandMonth(topicId, key)}
          onDelete={(key) => {
            setExpanded(key);
            setPickedTopic(monthTopic(shop.store.schedule, key));
            setClearMonth(key);
          }}
          preview={
            expanded ? (
              <div className="flex h-full min-h-0 flex-col rounded-xl border bg-white p-3 print:h-auto print:overflow-visible print:border-0 print:p-0">
                {expandedTopic && showSheet ? (
                  <SignInSheet
                    key={expandedTopicId}
                    embedded
                    topicId={expandedTopicId}
                    month={expanded}
                    onBack={() => setShowSheet(false)}
                  />
                ) : expandedTopic ? (
                  <>
                    <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
                          {shop.formatMonthLabel(expanded)}
                          {monthIds.length > 1 ? ` · ${monthIds.length} talks` : ""}
                        </p>
                        <h3 className="truncate text-base font-semibold leading-tight">
                          {expandedTopic.title}
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          On this month until you remove it
                          {caught && caught.signed > 0
                            ? ` · ${caught.signed} signed`
                            : ""}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          disabled={busy}
                          onClick={() => fileRef.current?.click()}
                        >
                          Add a file
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          disabled={busy}
                          onClick={() => setClearMonth(expanded)}
                        >
                          <Trash2 />
                          Remove this talk
                        </Button>
                        <Button
                          type="button"
                          onClick={() => {
                            showMonth(expandedTopicId, expanded);
                            setShowSheet(true);
                          }}
                        >
                          Sign this sheet
                        </Button>
                        <ScannedSheetButton
                          month={expanded}
                          topicId={expandedTopicId}
                          monthLabel={shop.formatMonthLabel(expanded)}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => requestMonthEmail(expanded)}
                        >
                          Email this month
                        </Button>
                      </div>
                    </div>
                    {monthIds.length > 1 ? (
                      <div className="mb-2 flex shrink-0 flex-wrap gap-2">
                        {monthIds.map((id) => {
                          const item = getTopic(id, catalog);
                          const active = id === expandedTopicId;
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => showMonth(id, expanded)}
                              className={cn(
                                "max-w-full truncate rounded-full border px-3 py-1 text-sm",
                                active
                                  ? "border-cyan-400 bg-cyan-50 text-cyan-950"
                                  : "border-transparent bg-muted/60",
                              )}
                            >
                              {item.shortTitle || item.title}
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                    {packetUrl(expandedTopic.pdf) ? (
                      <PdfFrame
                        pdf={expandedTopic.pdf}
                        title={`${expandedTopic.title} PDF`}
                        className="min-h-0 w-full flex-1 rounded-xl border bg-white"
                      />
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        No PDF on this talk. Drop a PDF or image above to add one.
                      </p>
                    )}
                  </>
                ) : (
                  <div className="min-h-0 overflow-y-auto">
                    <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
                      {shop.formatMonthLabel(expanded)}
                    </p>
                    <h3 className="text-base font-semibold leading-tight">
                      Choose a talk
                    </h3>
                    {catalog.length === 0 ? (
                      <p className="mt-3 text-sm text-muted-foreground">
                        No talks yet. Drop a PDF to add one.
                      </p>
                    ) : (
                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        {catalog.map((item) => (
                          <div key={item.id} className="relative">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void assignTopicToMonth(item.id, expanded)
                              }
                              className="w-full rounded-xl border bg-muted/50 px-3 py-2.5 pr-9 text-left hover:bg-muted"
                            >
                              <p className="font-medium">{item.title}</p>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={`Remove ${item.title} permanently`}
                              onClick={() => setDeleteTopicId(item.id)}
                              className="absolute top-1.5 right-1.5 rounded-md p-1 text-red-800 hover:bg-red-50 disabled:opacity-50"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      className="mt-3 text-sm font-medium text-cyan-800 underline"
                      onClick={() => fileRef.current?.click()}
                    >
                      Or drop a new PDF or image
                    </button>
                  </div>
                )}
              </div>
            ) : null
          }
          lead={
            <div>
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
                  queueFiles(e.dataTransfer.files);
                }}
                className={cn(
                  "flex h-9 w-full items-center justify-center rounded-xl border-2 border-dashed px-3 text-center transition",
                  dragOver
                    ? "border-cyan-400 bg-cyan-50/80"
                    : "border-cyan-200/70 bg-white/50 hover:border-cyan-300",
                )}
              >
                <p>
                  <span className="font-medium">
                    {busy ? "Saving…" : "Drop PDFs or images here"}
                  </span>
                  {busy ? null : (
                    <span className="text-muted-foreground">
                      {" "}
                      one or more. An open month gets them. Otherwise pick the month.
                    </span>
                  )}
                </p>
              </button>
              {error ? (
                <p className="mt-2 text-sm text-red-700">{error}</p>
              ) : null}
              {driveNote ? (
                <p className="mt-2 text-sm text-muted-foreground">{driveNote}</p>
              ) : null}
            </div>
          }
        />
      </div>

      <Dialog
        open={pendingFiles.length > 0}
        onOpenChange={(open) => {
          if (!open && !busy) setPendingFiles([]);
        }}
      >
        <DialogContent className="sm:max-w-lg" showCloseButton>
          <DialogHeader>
            <DialogTitle>Which month is this for?</DialogTitle>
            <DialogDescription>
              {pendingFiles.length
                ? `${pendingFiles.length === 1 ? pendingFiles[0].name : `${pendingFiles.length} files`} — tap a month. A month can hold more than one talk.`
                : "Tap a month. A month can hold more than one talk."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => setAssignYear((n) => n - 1)}
            >
              {assignYear - 1}
            </Button>
            <p className="font-medium">{assignYear}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => setAssignYear((n) => n + 1)}
            >
              {assignYear + 1}
            </Button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {yearMonths(assignYear).map((key) => {
              const ids = monthTopics(
                shop.store.schedule,
                shop.store.moreTopics,
                key,
              );
              const first = ids[0] ? getTopic(ids[0], catalog) : null;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={busy}
                  onClick={() => void assignFilesToMonth(key)}
                  className={cn(
                    "rounded-xl border px-3 py-2.5 text-left text-sm transition",
                    key === shop.monthKey
                      ? "border-cyan-400/80 bg-cyan-50/80"
                      : "border-transparent bg-muted/60 hover:bg-muted",
                  )}
                >
                  <p className="font-medium">{formatMonthShort(key)}</p>
                  <p className="text-xs text-muted-foreground">
                    {first
                      ? ids.length > 1
                        ? `${first.shortTitle} +${ids.length - 1}`
                        : first.shortTitle
                      : key === shop.monthKey
                        ? "Now"
                        : formatMonthName(key)}
                  </p>
                </button>
              );
            })}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setPendingFiles([])}
            >
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={deleteTopicId !== ""}
        onOpenChange={(open) => {
          if (!open) setDeleteTopicId("");
        }}
      >
        <DialogContent className="sm:max-w-md" showCloseButton>
          <DialogHeader>
            <DialogTitle>Remove this talk permanently?</DialogTitle>
            <DialogDescription>
              {deleteTopicId
                ? `${getTopic(deleteTopicId, catalog).title} will be deleted from the list. Months using it go empty. Signatures stay saved if you add the same talk later.`
                : "This talk will be deleted from the list."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTopicId("")}
            >
              Keep it
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={() => void removeTopicPermanently(deleteTopicId)}
            >
              Remove permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={clearMonth !== ""}
        onOpenChange={(open) => {
          if (!open) setClearMonth("");
        }}
      >
        <DialogContent className="sm:max-w-md" showCloseButton>
          <DialogHeader>
            <DialogTitle>Remove this talk from the month?</DialogTitle>
            <DialogDescription>
              {clearMonth
                ? `${getTopic(expandedTopicId, catalog).title} comes off ${shop.formatMonthLabel(clearMonth)}. Other talks on that month stay. Signatures stay saved if you add the same talk later.`
                : "This talk comes off the month."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setClearMonth("")}
            >
              Keep it
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={() =>
                void removeTopicFromMonth(clearMonth, expandedTopicId)
              }
            >
              Remove this talk
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageFrame>
  );
}
