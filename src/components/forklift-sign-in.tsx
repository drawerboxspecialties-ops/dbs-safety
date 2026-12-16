"use client";

import { useEffect, useMemo, useState } from "react";
import { DatePicker } from "@/components/date-picker";
import { ForkliftManualUpload } from "@/components/forklift-manual-upload";
import { SignatureImage, SignaturePad } from "@/components/signature-pad";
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
  FORKLIFT_EMPTY_ROWS,
  blankForkliftRow,
  buildForkliftSignPdf,
  forkliftDepartments,
  forkliftEmployees,
  loadForkliftSheet,
  loadSavedForkliftList,
  saveForkliftSheet,
  saveSavedForkliftList,
  type ForkliftSignSheet,
} from "@/lib/forklift-sheet";
import { isSigned } from "@/lib/meeting-record";
import { cn } from "@/lib/utils";

const selectClass =
  "h-9 w-full rounded-md border border-black/20 bg-white px-2 text-sm print:hidden";

export function ForkliftSignIn({
  onBack,
  onSavePdf,
  onSaveManual,
}: {
  onBack: () => void;
  onSavePdf: (file: File) => Promise<string>;
  onSaveManual: (
    file: File,
    date?: string,
  ) => Promise<{ message: string; pdf: string }>;
}) {
  const [sheet, setSheet] = useState<ForkliftSignSheet | null>(null);
  const [signing, setSigning] = useState<
    { kind: "row"; id: string } | { kind: "trainer" } | null
  >(null);
  const [draftSig, setDraftSig] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [savedCount, setSavedCount] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const people = useMemo(() => forkliftEmployees(), []);
  const departments = useMemo(() => forkliftDepartments(), []);

  useEffect(() => {
    setSheet(loadForkliftSheet());
    setSavedCount(loadSavedForkliftList().length);
  }, []);

  useEffect(() => {
    if (!sheet) return;
    saveForkliftSheet(sheet);
  }, [sheet]);

  if (!sheet) {
    return <p className="text-muted-foreground">Loading sign-in…</p>;
  }

  const form = sheet;
  const named = form.rows.filter((row) => row.name.trim()).length;
  const taken = new Set(
    form.rows.map((row) => row.employeeId).filter(Boolean),
  );

  function patch(next: Partial<ForkliftSignSheet>) {
    setSheet((current) => (current ? { ...current, ...next } : current));
  }

  function patchRow(
    id: string,
    rowPatch: Partial<ForkliftSignSheet["rows"][number]>,
  ) {
    setSheet((current) =>
      current
        ? {
            ...current,
            rows: current.rows.map((row) =>
              row.id === id ? { ...row, ...rowPatch } : row,
            ),
          }
        : current,
    );
  }

  function chooseEmployee(id: string, employeeId: string) {
    const person = people.find((item) => item.id === employeeId);
    const current = form.rows.find((row) => row.id === id);
    patchRow(id, {
      employeeId,
      name: person?.name || "",
      dept: person?.department || current?.dept || "",
      sig: current?.employeeId === employeeId ? current.sig : "",
    });
  }

  function openSign(target: { kind: "row"; id: string } | { kind: "trainer" }) {
    const sig =
      target.kind === "trainer"
        ? form.trainerSig
        : form.rows.find((row) => row.id === target.id)?.sig || "";
    setDraftSig(sig);
    setSigning(target);
  }

  function applySign() {
    if (!signing) return;
    if (signing.kind === "trainer") patch({ trainerSig: draftSig });
    else patchRow(signing.id, { sig: draftSig });
    setSigning(null);
  }

  const dialogName =
    signing?.kind === "row"
      ? form.rows.find((row) => row.id === signing.id)?.name || "Employee"
      : form.trainer || "Trainer";

  function freshRows() {
    return Array.from({ length: FORKLIFT_EMPTY_ROWS }, () => blankForkliftRow());
  }

  function saveList() {
    const count = saveSavedForkliftList(form.rows);
    if (!count) {
      setError("Pick at least one name before saving the list.");
      setNote("");
      return;
    }
    setSavedCount(count);
    setError("");
    setNote(
      `Saved ${count} name${count === 1 ? "" : "s"}. Use saved list puts them on the next sheet.`,
    );
  }

  function useSavedList() {
    const saved = loadSavedForkliftList();
    if (!saved.length) {
      setError("No saved list yet.");
      setNote("");
      return;
    }
    const rows = saved.map((person) => ({
      ...blankForkliftRow(),
      employeeId: person.employeeId,
      name: person.name,
      dept: person.dept,
    }));
    while (rows.length < FORKLIFT_EMPTY_ROWS) rows.push(blankForkliftRow());
    patch({ rows });
    setError("");
    setNote(
      `Loaded ${saved.length} saved name${saved.length === 1 ? "" : "s"}. Signatures start blank.`,
    );
  }

  function clearList() {
    patch({ rows: freshRows() });
    setConfirmClear(false);
    setError("");
    setNote(
      savedCount
        ? "List cleared. The saved list is still there."
        : "List cleared.",
    );
  }

  async function saveSheet() {
    setBusy(true);
    setError("");
    setNote("");
    try {
      const blob = await buildForkliftSignPdf(form);
      const file = new File(
        [blob],
        `${form.date} Forklift sign-in.pdf`,
        { type: "application/pdf" },
      );
      setNote(await onSavePdf(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the sheet.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2 print:hidden">
        <div>
          <h2 className="text-lg font-semibold">Forklift sign-in</h2>
          <p className="text-sm text-muted-foreground">
            Starts empty. Pick a name and a department on each line. Save list keeps those names for next time. Clear list removes them from this sheet. This does not change the monthly safety list.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={onBack}>
            Files
          </Button>
          <ForkliftManualUpload date={form.date} onUpload={onSaveManual} />
          <Button type="button" variant="outline" onClick={() => window.print()}>
            Print
          </Button>
          <Button type="button" variant="outline" onClick={saveList}>
            Save list
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={savedCount === 0}
            onClick={useSavedList}
          >
            Use saved list{savedCount ? ` (${savedCount})` : ""}
          </Button>
          <Button type="button" variant="outline" onClick={() => setConfirmClear(true)}>
            Clear list
          </Button>
          <Button type="button" disabled={busy} onClick={() => void saveSheet()}>
            {busy ? "Saving…" : "Save sheet"}
          </Button>
        </div>
      </div>

      <article className="osha-sheet min-h-0 flex-1 overflow-auto rounded-2xl border bg-white p-4 print:overflow-visible print:rounded-none print:border-0 print:p-0">
        <div className="mb-3 hidden print:block">
          <p className="text-[12pt] font-bold">Drawer Box Specialties</p>
          <p className="text-[12pt]">Forklift training sign-in</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="grid gap-1">
            <Label className="text-[10pt] font-bold">Date</Label>
            <DatePicker value={sheet.date} onChange={(date) => patch({ date })} />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="forklift-subject" className="text-[10pt] font-bold">
              Topic
            </Label>
            <Input
              id="forklift-subject"
              value={sheet.subject}
              onChange={(e) => patch({ subject: e.target.value })}
              className="h-9 text-sm"
            />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="forklift-trainer" className="text-[10pt] font-bold">
              Trainer
            </Label>
            <Input
              id="forklift-trainer"
              value={sheet.trainer}
              onChange={(e) => patch({ trainer: e.target.value })}
              className="h-9 text-sm"
            />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="forklift-title" className="text-[10pt] font-bold">
              Title
            </Label>
            <Input
              id="forklift-title"
              value={sheet.trainerTitle}
              onChange={(e) => patch({ trainerTitle: e.target.value })}
              className="h-9 text-sm"
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <p className="text-sm font-medium">
            {named} name{named === 1 ? "" : "s"} on this sheet
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => patch({ rows: [...sheet.rows, blankForkliftRow()] })}
            >
              Add a line
            </Button>
          </div>
        </div>
        {note ? (
          <p className="print:hidden mt-2 text-sm text-muted-foreground">{note}</p>
        ) : null}
        {error ? <p className="print:hidden mt-2 text-sm text-red-700">{error}</p> : null}

        <div className="mt-3 overflow-x-auto print:overflow-visible">
          <table className="w-full border-collapse border border-black text-left text-[12pt]">
            <thead>
              <tr className="bg-black text-[10pt] text-white">
                <th className="w-10 border border-black px-2 py-1 text-center">No.</th>
                <th className="border border-black px-2 py-1 text-center">Employee name</th>
                <th className="w-48 border border-black px-2 py-1 text-center">Department</th>
                <th className="w-40 border border-black px-2 py-1 text-center">
                  Employee signature
                </th>
                <th className="print:hidden w-16 border border-black px-2 py-1" />
              </tr>
            </thead>
            <tbody>
              {sheet.rows.map((row, index) => (
                <tr key={row.id} className={index % 2 ? "bg-neutral-100" : "bg-white"}>
                  <td className="border border-black px-2 py-2 text-center text-[10pt]">
                    {index + 1}
                  </td>
                  <td className="border border-black px-2 py-2">
                    <select
                      aria-label={`Employee on line ${index + 1}`}
                      className={selectClass}
                      value={row.employeeId}
                      onChange={(e) => chooseEmployee(row.id, e.target.value)}
                    >
                      <option value="">Choose an employee</option>
                      {people.map((person) => (
                        <option
                          key={person.id}
                          value={person.id}
                          disabled={
                            taken.has(person.id) && person.id !== row.employeeId
                          }
                        >
                          {person.name}
                        </option>
                      ))}
                    </select>
                    <span className="hidden print:inline">{row.name}</span>
                  </td>
                  <td className="border border-black px-2 py-2">
                    <select
                      aria-label={`Department on line ${index + 1}`}
                      className={selectClass}
                      value={row.dept}
                      onChange={(e) => patchRow(row.id, { dept: e.target.value })}
                    >
                      <option value="">Department</option>
                      {departments.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                    <span className="hidden print:inline">{row.dept}</span>
                  </td>
                  <td className="border border-black px-1 py-2">
                    <button
                      type="button"
                      className="flex h-9 w-full items-center print:hidden"
                      onClick={() => openSign({ kind: "row", id: row.id })}
                    >
                      {isSigned(row.sig) ? (
                        <SignatureImage
                          src={row.sig}
                          alt="Signature"
                          className="h-8 w-full object-contain object-left"
                        />
                      ) : (
                        <span className="text-xs text-muted-foreground">Tap to sign</span>
                      )}
                    </button>
                    {isSigned(row.sig) ? (
                      <SignatureImage
                        src={row.sig}
                        className="hidden h-6 w-full object-contain object-left print:block"
                      />
                    ) : null}
                  </td>
                  <td className="print:hidden border border-black px-1 py-2 text-center">
                    <button
                      type="button"
                      className="text-xs font-medium text-red-800 underline"
                      onClick={() =>
                        patch({
                          rows:
                            sheet.rows.length === 1
                              ? [blankForkliftRow()]
                              : sheet.rows.filter((item) => item.id !== row.id),
                        })
                      }
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <section className="mt-4 border-2 border-black p-3">
          <h3 className="text-[12pt] font-bold uppercase">Trainer certification</h3>
          <p className="mt-2 text-sm leading-snug">
            I certify that each employee who signed has received and understood the forklift training listed above.
          </p>
          <button
            type="button"
            className={cn(
              "print:hidden mt-3 min-h-9 w-full max-w-sm rounded-md border border-black px-2 text-left",
            )}
            onClick={() => openSign({ kind: "trainer" })}
          >
            {isSigned(sheet.trainerSig) ? (
              <SignatureImage
                src={sheet.trainerSig}
                alt="Trainer signature"
                className="h-8 w-full object-contain object-left"
              />
            ) : (
              <span className="text-sm text-muted-foreground">Tap to sign</span>
            )}
          </button>
        </section>
      </article>

      <Dialog open={confirmClear} onOpenChange={setConfirmClear}>
        <DialogContent className="sm:max-w-md" showCloseButton>
          <DialogHeader>
            <DialogTitle>Clear this list?</DialogTitle>
            <DialogDescription>
              Names and signatures come off this sheet. Date, topic, and trainer stay. A list you already saved can be put back with Use saved list.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmClear(false)}>
              Keep it
            </Button>
            <Button type="button" variant="destructive" onClick={clearList}>
              Clear list
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={signing !== null}
        onOpenChange={(open) => {
          if (!open) applySign();
        }}
      >
        <DialogContent className="sm:max-w-2xl" showCloseButton>
          <DialogHeader>
            <DialogTitle>Sign here</DialogTitle>
            <DialogDescription>{dialogName}</DialogDescription>
          </DialogHeader>
          {signing ? (
            <SignaturePad
              key={signing.kind === "row" ? signing.id : "trainer"}
              size="dialog"
              value={draftSig}
              onChange={setDraftSig}
            />
          ) : null}
          <DialogFooter>
            <Button type="button" onClick={applySign}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
