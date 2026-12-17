"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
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

/** Letter height minus the 0.35in page margins, with a little slack so a row never spills. */
const PAGE_IN = 10.2;
const HEADER_IN = 0.78;
const THEAD_IN = 0.24;
const CERT_IN = 1.02;
const SLACK_IN = 0.12;
const MIN_ROW_IN = 0.22;
const MAX_ROW_IN = 0.34;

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
  return PAGE_IN - HEADER_IN - THEAD_IN - SLACK_IN - (withCert ? CERT_IN : 0);
}

export function paginateRoster(count: number): PageSlice[] {
  const fullBody = bodyInches(false);
  const lastBody = bodyInches(true);
  const perFull = Math.max(1, Math.floor(fullBody / MIN_ROW_IN));
  const perLast = Math.max(1, Math.floor(lastBody / MIN_ROW_IN));
  const safeCount = Math.max(0, count);

  let pages = 1;
  while ((pages - 1) * perFull + perLast < safeCount && pages < 12) pages += 1;

  const capacities = Array.from({ length: pages }, (_, index) =>
    index === pages - 1 ? perLast : perFull,
  );
  const capacitySum = capacities.reduce((sum, cap) => sum + cap, 0);
  const counts = capacities.map((cap) =>
    Math.min(cap, Math.round((safeCount * cap) / Math.max(capacitySum, 1))),
  );
  let assigned = counts.reduce((sum, n) => sum + n, 0);
  let guard = 0;
  while (assigned < safeCount && guard < 200) {
    const index = counts.findIndex((n, i) => n < capacities[i]);
    if (index < 0) break;
    counts[index] += 1;
    assigned += 1;
    guard += 1;
  }
  while (assigned > safeCount && guard < 400) {
    const index = counts.findIndex((n) => n > 0);
    if (index < 0) break;
    counts[index] -= 1;
    assigned -= 1;
    guard += 1;
  }

  let start = 0;
  return counts
    .map((n, index) => {
      const cert = index === counts.length - 1;
      const available = cert ? lastBody : fullBody;
      const rowIn = n > 0 ? Math.min(MAX_ROW_IN, available / n) : MAX_ROW_IN;
      const page = { start, count: n, rowIn, cert };
      start += n;
      return page;
    })
    .filter((page, index, all) => page.count > 0 || (page.cert && all.length === 1));
}

function loadPrefs(): RosterPrefs {
  const fallback = { blankRows: BLANK_ROWS, trainer: "", trainerTitle: "" };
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
      <div className="print:hidden mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">Employee roster</p>
          <p className="text-xs text-muted-foreground">
            {employees.length} employees, {blankRows} blank {blankRows === 1 ? "row" : "rows"}.{" "}
            {pages.length} {pages.length === 1 ? "page" : "pages"} when printed.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={onBack}>
            Back
          </Button>
          <Button type="button" variant="outline" onClick={() => setAdding(true)}>
            Add employee
          </Button>
          <Button type="button" variant="outline" onClick={() => changeBlanks(blankRows + 1)}>
            Add a blank row
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={blankRows === 0}
            onClick={() => changeBlanks(blankRows - 1)}
          >
            Remove a blank row
          </Button>
          <Button type="button" variant="outline" onClick={saveRoster}>
            Save roster
          </Button>
          <Button type="button" onClick={() => window.print()}>
            Print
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
  onDate,
  onTopic,
  onTrainer,
  onTrainerTitle,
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
  onDate: (value: string) => void;
  onTopic: (value: string) => void;
  onTrainer: (value: string) => void;
  onTrainerTitle: (value: string) => void;
  onRemove: (id: string) => void;
  onRemoveBlank: () => void;
}) {
  const printedDate = formatMeetingDate(date) || date;

  return (
    <article
      className="roster-page osha-sheet box-border rounded-2xl border bg-white p-3 print:rounded-none print:border-0 print:p-0 print:shadow-none"
    >
      <header className="roster-head flex flex-col justify-between gap-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[11pt] font-bold leading-none">{EMPLOYER}</p>
          <p className="text-[9pt] leading-none">
            Training sign-in · page {pageNumber} of {pageCount}
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2">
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

      <table className="w-full border-collapse border border-black text-left">
        <thead>
          <tr style={{ height: `${THEAD_IN}in` }}>
            <th className="w-8 border border-black px-1 text-center text-[8pt] font-bold">No.</th>
            <th className="border border-black px-1 text-center text-[8pt] font-bold">
              Employee name
            </th>
            <th className="w-28 border border-black px-1 text-center text-[8pt] font-bold">
              Department
            </th>
            <th className="w-36 border border-black px-1 text-center text-[8pt] font-bold">
              Employee signature
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} style={{ height: `${page.rowIn}in` }}>
              <td className="border border-black px-1 text-center text-[8pt]">{row.n}</td>
              <td className="relative border border-black px-1 text-[8pt] leading-none">
                {row.extra ? (
                  <span className="text-muted-foreground print:text-transparent">Write in</span>
                ) : (
                  row.name
                )}
                {row.extra ? (
                  <button
                    type="button"
                    className="print:hidden absolute top-0 right-1 text-[8pt] text-red-700 underline"
                    onClick={onRemoveBlank}
                  >
                    Remove
                  </button>
                ) : (
                  <button
                    type="button"
                    className="print:hidden absolute top-0 right-1 text-[8pt] text-red-700 underline"
                    onClick={() => onRemove(row.id)}
                  >
                    Remove
                  </button>
                )}
              </td>
              <td className="border border-black px-1 text-center text-[8pt] leading-none">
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
          style={{ height: `${CERT_IN}in`, marginTop: "0.06in" }}
        >
          <h3 className="text-[9pt] font-bold uppercase leading-none">Trainer certification</h3>
          <p className="mt-1 text-[8pt] leading-tight">{TRAINER_CERT}</p>
          <div className="mt-1 grid grid-cols-2 gap-3">
            <div>
              <p className="text-[8pt] font-bold leading-none">Trainer signature</p>
              <div className="mt-3 border-b border-black" />
            </div>
            <Field label="Title" printValue={trainerTitle || " "}>
              <Input
                value={trainerTitle}
                onChange={(event) => onTrainerTitle(event.target.value)}
                className="h-7 text-xs"
              />
            </Field>
          </div>
        </section>
      ) : null}
    </article>
  );
}

function Field({
  label,
  printValue,
  children,
}: {
  label: string;
  printValue: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <p className="text-[8pt] font-bold leading-none">{label}</p>
      <div className="print:hidden mt-0.5">{children}</div>
      <p className="mt-1 hidden truncate text-[9pt] leading-none print:block">{printValue}</p>
    </div>
  );
}
