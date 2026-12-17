"use client";

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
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
import { REMOVE_PASSWORD, useCrew } from "@/lib/crew-store";
import { BLANK_ROWS, departmentOptions, type Employee } from "@/lib/employees";
import { EMPLOYER, TRAINER_CERT, formatMeetingDate } from "@/lib/meeting-record";

const PREFS_KEY = "dbs-safety-print-roster";
const OTHER = "Other…";

/** Letter height minus the 0.28in page margins, with slack so a row never spills. */
const PAGE_IN = 10.36;
const HEADER_IN = 0.94;
const THEAD_IN = 0.22;
const FOOTER_IN = 0.18;
const CERT_IN = 0.78;
const SLACK_IN = 0.08;
/** Tallest signature line when the list is short. Two full sheets use a shorter line. */
const MAX_ROW_IN = 0.42;
const MIN_ROW_IN = 0.26;

type RosterRow = {
  id: string;
  n: number;
  name: string;
  dept: string;
  extra: boolean;
};

type PageSlice = {
  start: number;
  count: number;
  rowIn: number;
  cert: boolean;
};

type RosterPrefs = {
  blankRows: number;
  trainer: string;
  trainerTitle: string;
  certDate: string;
};

function shopDateISO() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function bodyInches(withCert: boolean) {
  return (
    PAGE_IN - HEADER_IN - THEAD_IN - FOOTER_IN - SLACK_IN - (withCert ? CERT_IN : 0)
  );
}

function capacity(row: number, pages: number) {
  const perFull = Math.floor(bodyInches(false) / row);
  const perLast = Math.floor(bodyInches(true) / row);
  if (pages <= 1) return Math.max(0, perLast);
  return Math.max(0, perFull) * (pages - 1) + Math.max(0, perLast);
}

function tallestRow(count: number, pages: number) {
  if (capacity(MIN_ROW_IN, pages) < count) return null;
  let low = MIN_ROW_IN;
  let high = MAX_ROW_IN;
  for (let step = 0; step < 28; step += 1) {
    const mid = (low + high) / 2;
    if (capacity(mid, pages) >= count) low = mid;
    else high = mid;
  }
  return low;
}

function slicesFor(count: number, row: number, pageCount: number): PageSlice[] {
  const perFull = Math.max(1, Math.floor(bodyInches(false) / row));
  const perLast = Math.max(1, Math.floor(bodyInches(true) / row));
  const capacities = Array.from({ length: pageCount }, (_, index) =>
    index === pageCount - 1 ? perLast : perFull,
  );
  const counts: number[] = [];
  let left = count;
  for (const cap of capacities) {
    const take = Math.min(cap, left);
    counts.push(take);
    left -= take;
  }
  let start = 0;
  return counts
    .map((n, index) => {
      const page = { start, count: n, rowIn: row, cert: index === counts.length - 1 };
      start += n;
      return page;
    })
    .filter((page, _index, all) => page.count > 0 || all.length === 1);
}

export function paginateRoster(count: number): PageSlice[] {
  const safeCount = Math.max(0, count);
  if (safeCount === 0) {
    return [{ start: 0, count: 0, rowIn: MAX_ROW_IN, cert: true }];
  }

  const onePage = tallestRow(safeCount, 1);
  if (onePage) return slicesFor(safeCount, onePage, 1);

  const twoPages = tallestRow(safeCount, 2);
  if (twoPages) return slicesFor(safeCount, twoPages, 2);

  const perFull = Math.max(1, Math.floor(bodyInches(false) / MIN_ROW_IN));
  const perLast = Math.max(1, Math.floor(bodyInches(true) / MIN_ROW_IN));
  let pageCount = 3;
  while ((pageCount - 1) * perFull + perLast < safeCount && pageCount < 12) pageCount += 1;
  return slicesFor(safeCount, MIN_ROW_IN, pageCount);
}

function loadPrefs(): RosterPrefs {
  const fallback = { blankRows: BLANK_ROWS, trainer: "", trainerTitle: "", certDate: "" };
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<RosterPrefs>;
    const blankRows = Number(parsed.blankRows);
    return {
      blankRows: Number.isFinite(blankRows)
        ? Math.max(0, Math.min(40, Math.round(blankRows)))
        : BLANK_ROWS,
      trainer: String(parsed.trainer ?? ""),
      trainerTitle: String(parsed.trainerTitle ?? ""),
      certDate: String(parsed.certDate ?? ""),
    };
  } catch {
    return fallback;
  }
}

function savePrefs(prefs: RosterPrefs) {
  localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
}

export function PrintRoster({
  title,
  onBack,
}: {
  title: string;
  onBack: () => void;
}) {
  const { employees, ready, add, remove, saveAsDefault } = useCrew();
  const [date, setDate] = useState(shopDateISO);
  const [topic, setTopic] = useState(title);
  const [trainer, setTrainer] = useState("");
  const [trainerTitle, setTrainerTitle] = useState("");
  const [certDate, setCertDate] = useState("");
  const [blankRows, setBlankRows] = useState(BLANK_ROWS);
  const [note, setNote] = useState("");
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDept, setNewDept] = useState("");
  const [customDept, setCustomDept] = useState("");
  const [addError, setAddError] = useState("");
  const [pendingRemove, setPendingRemove] = useState<Employee | null>(null);
  const [removePassword, setRemovePassword] = useState("");
  const [removeError, setRemoveError] = useState("");

  useEffect(() => {
    const prefs = loadPrefs();
    setBlankRows(prefs.blankRows);
    setTrainer(prefs.trainer);
    setTrainerTitle(prefs.trainerTitle);
    setCertDate(prefs.certDate);
  }, []);

  useEffect(() => {
    setTopic(title);
  }, [title]);

  const departments = useMemo(() => {
    return departmentOptions(employees).filter((department) =>
      employees.some((person) => person.department === department),
    );
  }, [employees]);

  useEffect(() => {
    if (!newDept && departments[0]) setNewDept(departments[0]);
  }, [departments, newDept]);

  const rows = useMemo(() => {
    const named: RosterRow[] = [];
    const order = departmentOptions(employees);
    for (const department of order) {
      for (const person of employees.filter((item) => item.department === department)) {
        named.push({
          id: person.id,
          n: named.length + 1,
          name: person.name,
          dept: person.department,
          extra: false,
        });
      }
    }
    const blanks: RosterRow[] = Array.from({ length: blankRows }, (_, index) => ({
      id: `blank-${index + 1}`,
      n: named.length + index + 1,
      name: "",
      dept: "",
      extra: true,
    }));
    return [...named, ...blanks];
  }, [employees, blankRows]);

  const pages = useMemo(() => paginateRoster(rows.length), [rows.length]);

  function remember(next: Partial<RosterPrefs> = {}) {
    savePrefs({
      blankRows: next.blankRows ?? blankRows,
      trainer: next.trainer ?? trainer,
      trainerTitle: next.trainerTitle ?? trainerTitle,
      certDate: next.certDate ?? certDate,
    });
  }

  function changeBlanks(next: number) {
    const blankCount = Math.max(0, Math.min(40, next));
    setBlankRows(blankCount);
    remember({ blankRows: blankCount });
    setNote("");
  }

  function chosenDept() {
    return newDept === OTHER ? customDept.trim() : newDept.trim();
  }

  function addEmployee() {
    const name = newName.trim();
    const department = chosenDept();
    if (!name || !department) {
      setAddError("Enter a name and a department.");
      return;
    }
    if (
      employees.some(
        (item) =>
          item.name.toLowerCase() === name.toLowerCase() &&
          item.department.toLowerCase() === department.toLowerCase(),
      )
    ) {
      setAddError(`${name} is already on the roster.`);
      return;
    }
    const person = add(name, department);
    if (!person) {
      setAddError("Enter a name and a department.");
      return;
    }
    setAdding(false);
    setNewName("");
    setCustomDept("");
    setAddError("");
    setNote(`${person.name} was added and saved on this roster.`);
  }

  function confirmRemove() {
    if (!pendingRemove) return;
    if (removePassword !== REMOVE_PASSWORD) {
      setRemoveError("That password is not right.");
      return;
    }
    remove(pendingRemove.id);
    setNote(`${pendingRemove.name} was removed and the roster was saved.`);
    setPendingRemove(null);
    setRemovePassword("");
    setRemoveError("");
  }

  function saveRoster() {
    saveAsDefault(employees);
    remember();
    setNote("Roster saved. The next time you print, this list is used.");
  }

  if (!ready) {
    return <p className="text-muted-foreground">Loading the employee roster…</p>;
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto print:h-auto print:overflow-visible">
      <div className="print:hidden mb-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-sm font-semibold tracking-tight">Employee roster</p>
            <p className="text-xs text-muted-foreground">
              {employees.length} employees · {blankRows} blank {blankRows === 1 ? "row" : "rows"} ·{" "}
              {pages.length} {pages.length === 1 ? "page" : "pages"}
            </p>
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onBack}>
              Back
            </Button>
            <Button type="button" size="sm" onClick={() => window.print()}>
              Print
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setAdding(true)}>
            Add employee
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => changeBlanks(blankRows + 1)}>
            Add a blank row
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={blankRows === 0}
            onClick={() => changeBlanks(blankRows - 1)}
          >
            Remove a blank row
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={saveRoster}>
            Save roster
          </Button>
        </div>
      </div>
      {note ? <p className="print:hidden mb-3 text-sm text-muted-foreground">{note}</p> : null}

      <div className="roster-pages flex flex-col gap-4 print:gap-0">
        {pages.map((page, pageIndex) => (
          <RosterPage
            key={`${page.start}-${page.cert}`}
            page={page}
            pageNumber={pageIndex + 1}
            pageCount={pages.length}
            rows={rows.slice(page.start, page.start + page.count)}
            date={date}
            topic={topic}
            trainer={trainer}
            trainerTitle={trainerTitle}
            certDate={certDate}
            onDate={setDate}
            onTopic={setTopic}
            onTrainer={(value) => {
              setTrainer(value);
              remember({ trainer: value });
            }}
            onTrainerTitle={(value) => {
              setTrainerTitle(value);
              remember({ trainerTitle: value });
            }}
            onCertDate={(value) => {
              setCertDate(value);
              remember({ certDate: value });
            }}
            onRemove={(id) => {
              const person = employees.find((item) => item.id === id);
              if (!person) return;
              setRemovePassword("");
              setRemoveError("");
              setPendingRemove(person);
            }}
            onRemoveBlank={() => changeBlanks(blankRows - 1)}
          />
        ))}
      </div>

      <Dialog
        open={adding}
        onOpenChange={(open) => {
          setAdding(open);
          if (!open) setAddError("");
        }}
      >
        <DialogContent className="print:hidden sm:max-w-md" showCloseButton>
          <DialogHeader>
            <DialogTitle>Add employee</DialogTitle>
            <DialogDescription>
              They stay on this roster the next time you print.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1">
              <Label htmlFor="roster-name">Employee name</Label>
              <Input
                id="roster-name"
                value={newName}
                onChange={(event) => {
                  setNewName(event.target.value);
                  setAddError("");
                }}
                placeholder="LAST, FIRST"
                className="h-11 text-base"
                autoFocus
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="roster-dept">Department</Label>
              <select
                id="roster-dept"
                value={newDept}
                onChange={(event) => setNewDept(event.target.value)}
                className="h-11 rounded-lg border border-border bg-background px-3 text-base"
              >
                {departments.map((department) => (
                  <option key={department} value={department}>
                    {department}
                  </option>
                ))}
                <option value={OTHER}>Other…</option>
              </select>
            </div>
            {newDept === OTHER ? (
              <div className="grid gap-1">
                <Label htmlFor="roster-custom-dept">New department</Label>
                <Input
                  id="roster-custom-dept"
                  value={customDept}
                  onChange={(event) => setCustomDept(event.target.value)}
                  className="h-11 text-base"
                />
              </div>
            ) : null}
            {addError ? <p className="text-sm text-red-700">{addError}</p> : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={addEmployee}>
              Add to roster
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={pendingRemove !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPendingRemove(null);
            setRemovePassword("");
            setRemoveError("");
          }
        }}
      >
        <DialogContent className="print:hidden sm:max-w-md" showCloseButton>
          <DialogHeader>
            <DialogTitle>Remove employee</DialogTitle>
            <DialogDescription>
              Enter the password to remove {pendingRemove?.name ?? "this employee"} from the
              saved roster.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-1">
            <Label htmlFor="roster-remove-password">Password</Label>
            <Input
              id="roster-remove-password"
              type="password"
              value={removePassword}
              onChange={(event) => {
                setRemovePassword(event.target.value);
                setRemoveError("");
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") confirmRemove();
              }}
              className="h-11 text-base"
              autoFocus
            />
            {removeError ? <p className="text-sm text-red-700">{removeError}</p> : null}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setPendingRemove(null);
                setRemovePassword("");
                setRemoveError("");
              }}
            >
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={confirmRemove}>
              Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RosterPage({
  page,
  pageNumber,
  pageCount,
  rows,
  date,
  topic,
  trainer,
  trainerTitle,
  certDate,
  onDate,
  onTopic,
  onTrainer,
  onTrainerTitle,
  onCertDate,
  onRemove,
  onRemoveBlank,
}: {
  page: PageSlice;
  pageNumber: number;
  pageCount: number;
  rows: RosterRow[];
  date: string;
  topic: string;
  trainer: string;
  trainerTitle: string;
  certDate: string;
  onDate: (value: string) => void;
  onTopic: (value: string) => void;
  onTrainer: (value: string) => void;
  onTrainerTitle: (value: string) => void;
  onCertDate: (value: string) => void;
  onRemove: (id: string) => void;
  onRemoveBlank: () => void;
}) {
  const printedDate = formatMeetingDate(date) || date;

  return (
    <article
      className="roster-page osha-sheet box-border flex flex-col rounded-2xl border bg-white p-3 print:rounded-none print:border-0 print:p-0 print:shadow-none"
      style={
        {
          minHeight: `${PAGE_IN}in`,
          "--roster-page": `${PAGE_IN}in`,
          "--roster-head": `${HEADER_IN}in`,
          "--roster-cert": `${CERT_IN}in`,
          "--roster-row": `${page.rowIn}in`,
        } as CSSProperties
      }
    >
      <header className="roster-head">
        <div className="text-center">
          <p className="roster-title">{EMPLOYER}</p>
          <p className="roster-subtitle mt-0.5">Safety Meeting/Training sign-in</p>
        </div>
        <div className="mt-1 grid grid-cols-3 gap-2 border-t border-black pt-1">
          <Field label="Date" printValue={printedDate}>
            <Input
              type="date"
              value={date}
              onChange={(event) => onDate(event.target.value)}
              className="h-7 text-xs"
            />
          </Field>
          <Field label="Safety topic" printValue={topic}>
            <Input
              value={topic}
              onChange={(event) => onTopic(event.target.value)}
              className="h-7 text-xs"
            />
          </Field>
          <Field label="Trainer" printValue={trainer || " "}>
            <Input
              value={trainer}
              onChange={(event) => onTrainer(event.target.value)}
              className="h-7 text-xs"
            />
          </Field>
        </div>
      </header>

      <table className="w-full table-fixed border-collapse border border-black text-left">
        <colgroup>
          <col style={{ width: "0.42in" }} />
          <col style={{ width: "2.45in" }} />
          <col style={{ width: "1.65in" }} />
          <col />
        </colgroup>
        <thead>
          <tr style={{ height: `${THEAD_IN}in` }}>
            <th className="border border-black px-1 text-center">No.</th>
            <th className="border border-black px-1 text-left">Employee name</th>
            <th className="border border-black px-1 text-center">Department</th>
            <th className="border border-black px-1 text-left">Employee signature</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} style={{ height: `${page.rowIn}in` }}>
              <td className="border border-black px-1 text-center tabular-nums">{row.n}</td>
              <td className="relative border border-black px-1">
                {row.extra ? (
                  <span className="text-muted-foreground print:text-transparent">Write in</span>
                ) : (
                  row.name
                )}
                {row.extra ? (
                  <button
                    type="button"
                    className="print:hidden absolute top-1/2 right-1 -translate-y-1/2 text-[8pt] text-red-700"
                    onClick={onRemoveBlank}
                  >
                    Remove
                  </button>
                ) : (
                  <button
                    type="button"
                    className="print:hidden absolute top-1/2 right-1 -translate-y-1/2 text-[8pt] text-red-700"
                    onClick={() => onRemove(row.id)}
                  >
                    Remove
                  </button>
                )}
              </td>
              <td className="border border-black px-1 text-center">
                {row.dept}
              </td>
              <td className="border border-black" />
            </tr>
          ))}
        </tbody>
      </table>

      {page.cert ? (
        <section
          className="trainer-cert box-border border-2 border-black px-2 py-1"
        >
          <h3 className="roster-label">Trainer certification</h3>
          <p className="mt-1 text-[8pt] leading-snug">{TRAINER_CERT}</p>
          <div className="mt-1 grid grid-cols-3 gap-3">
            <p className="roster-label">Trainer signature</p>
            <Field label="Date" printValue={certDate} write>
              <Input
                value={certDate}
                onChange={(event) => onCertDate(event.target.value)}
                placeholder="Write the date"
                className="h-7 text-xs"
              />
            </Field>
            <Field label="Title" printValue={trainerTitle}>
              <Input
                value={trainerTitle}
                onChange={(event) => onTrainerTitle(event.target.value)}
                className="h-7 text-xs"
              />
            </Field>
          </div>
        </section>
      ) : null}
      <p className="roster-foot mt-auto pt-1 text-center text-[9pt] leading-none">
        Page {pageNumber} of {pageCount}
      </p>
    </article>
  );
}

function Field({
  label,
  printValue,
  write = false,
  children,
}: {
  label: string;
  printValue: string;
  write?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <p className="roster-label">{label}</p>
      <div className="print:hidden mt-0.5">{children}</div>
      <p
        className={
          write
            ? "roster-value mt-1 hidden border-b border-black leading-none print:block"
            : "roster-value mt-0.5 hidden truncate leading-none print:block"
        }
      >
        {printValue || "\u00a0"}
      </p>
    </div>
  );
}
