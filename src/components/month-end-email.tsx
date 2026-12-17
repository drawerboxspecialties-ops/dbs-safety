"use client";

import { useEffect, useState } from "react";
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
import {
  buildMonthEmail,
  loadEmailedMonths,
  markMonthEmailed,
  monthsDueForEmail,
  monthsWithSafetyRecords,
  savedEmailTo,
  shopMonthKey,
  downloadMonthEmail,
} from "@/lib/month-email";
import { useShopStore } from "@/lib/use-shop-store";

const LATER_KEY = "dbs-safety-month-email-later";
const REQUEST_EVENT = "dbs-email-month";

export function requestMonthEmail(month: string) {
  window.dispatchEvent(new CustomEvent(REQUEST_EVENT, { detail: month }));
}

export function MonthEndEmail() {
  const shop = useShopStore();
  const [month, setMonth] = useState("");
  const [files, setFiles] = useState<string[]>([]);
  const [topics, setTopics] = useState<string[]>([]);
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [dueMonths, setDueMonths] = useState<string[]>([]);

  function nextDue(sent = loadEmailedMonths()) {
    const later = sessionStorage.getItem(LATER_KEY) || "";
    return monthsDueForEmail(
      shopMonthKey(),
      sent,
      monthsWithSafetyRecords(shop.store),
    ).find((key) => key !== later);
  }

  function showPacket(key: string) {
    if (!key) {
      setMonth("");
      setFiles([]);
      setTopics([]);
      return;
    }
    setTo((current) => current || savedEmailTo());
    void buildMonthEmail(shop.store, key).then((packet) => {
      setMonth(key);
      setFiles(packet.attachments.map((file) => file.filename));
      setTopics(
        packet.body
          .split("\n")
          .filter((line) => line.startsWith("- "))
          .map((line) => line.slice(2)),
      );
    });
  }

  useEffect(() => {
    if (!shop.ready) return;
    const sent = loadEmailedMonths();
    const later = sessionStorage.getItem(LATER_KEY) || "";
    setDueMonths(
      monthsDueForEmail(shopMonthKey(), sent, monthsWithSafetyRecords(shop.store)).filter(
        (key) => key !== later,
      ),
    );
  }, [shop.ready, shop.store]);

  useEffect(() => {
    const onRequest = (event: Event) => {
      const key = (event as CustomEvent<string>).detail;
      if (!key) return;
      setDone(false);
      setNote("");
      setError("");
      showPacket(key);
    };
    window.addEventListener(REQUEST_EVENT, onRequest);
    return () => window.removeEventListener(REQUEST_EVENT, onRequest);
  }, [shop.store]);

  async function send() {
    const address = to.trim();
    if (!address.includes("@")) {
      setError("Enter the email address that should get the month’s packet.");
      return;
    }
    setBusy(true);
    setError("");
    setNote("");
    try {
      const packet = await downloadMonthEmail(shop.store, month, address);
      setNote(`Email draft downloaded for ${packet.label}. Open it and send.`);
      setDone(true);
      setDueMonths((current) => current.filter((key) => key !== month));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not build that email.");
    } finally {
      setBusy(false);
    }
  }

  const banner =
    !month && dueMonths.length ? (
      <div className="print:hidden fixed bottom-4 left-1/2 z-40 flex w-[min(40rem,calc(100%-2rem))] -translate-x-1/2 flex-wrap items-center gap-2 rounded-xl border bg-white px-3 py-2 shadow-lg">
        <p className="text-sm">Email a finished month. Topics and the uploaded sign-in sheet are attached.</p>
        {dueMonths.map((key) => (
          <Button key={key} type="button" size="sm" variant="outline" onClick={() => showPacket(key)}>
            {new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1).toLocaleDateString(
              "en-US",
              { month: "long", year: "numeric" },
            )}
          </Button>
        ))}
      </div>
    ) : null;

  if (!month) return banner;

  const label = /^\d{4}-\d{2}$/.test(month)
    ? new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1).toLocaleDateString(
        "en-US",
        { month: "long", year: "numeric" },
      )
    : month;

  return (
    <>
      {banner}
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) setMonth("");
      }}
    >
      <DialogContent className="print:hidden sm:max-w-lg" showCloseButton>
        <DialogHeader>
          <DialogTitle>Email {label}</DialogTitle>
          <DialogDescription>
            This email uses the topics filed on {label} and each uploaded sign-in sheet for that month. Open the downloaded email and send it.
          </DialogDescription>
        </DialogHeader>
        {topics.length ? (
          <ul className="list-disc pl-5 text-sm">
            {topics.map((topic) => (
              <li key={topic}>{topic}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No topic name was filed.</p>
        )}
        {files.length ? (
          <ul className="text-sm text-muted-foreground">
            {files.map((file) => (
              <li key={file}>{file}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-red-700">
            No topic file or scanned sign-in is available to attach yet.
          </p>
        )}
        <div className="grid gap-1">
          <Label htmlFor="month-email-to">To</Label>
          <Input
            id="month-email-to"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
        </div>
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
        {note ? <p className="text-sm text-muted-foreground">{note}</p> : null}
        <DialogFooter>
          {done ? (
            <Button
              type="button"
              onClick={() => {
                setMonth("");
                setDone(false);
                setNote("");
              }}
            >
              Close
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  sessionStorage.setItem(LATER_KEY, month);
                  setMonth("");
                }}
              >
                Later
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  markMonthEmailed(month);
                  setNote("");
                  setError("");
                  const following = nextDue(loadEmailedMonths());
                  if (!following) setMonth("");
                  else showPacket(following);
                }}
              >
                Already emailed
              </Button>
              <Button type="button" disabled={busy || files.length === 0} onClick={() => void send()}>
                {busy ? "Preparing…" : `Email ${label}`}
              </Button>
            </>
          )}
        </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
