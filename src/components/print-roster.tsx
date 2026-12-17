"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCrew } from "@/lib/crew-store";
import { departmentOptions } from "@/lib/employees";
import {
  EMPLOYER,
  TRAINER_CERT,
  buildRoster,
} from "@/lib/meeting-record";

function shopDateISO() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function PrintRoster({
  title,
  onBack,
}: {
  title: string;
  onBack: () => void;
}) {
  const { employees, ready } = useCrew();
  const [date, setDate] = useState(shopDateISO);
  const [topic, setTopic] = useState(title);
  const [trainer, setTrainer] = useState("");
  const [trainerTitle, setTrainerTitle] = useState("");
  const roster = useMemo(() => buildRoster(employees), [employees]);
  const groups = useMemo(() => {
    return departmentOptions(employees)
      .map((department) => ({
        department,
        people: roster.filter((row) => !row.extra && row.dept === department),
      }))
      .filter((group) => group.people.length > 0);
  }, [employees, roster]);

  useEffect(() => {
    setTopic(title);
  }, [title]);

  if (!ready) {
    return <p className="text-muted-foreground">Loading the employee roster…</p>;
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto print:h-auto print:overflow-visible">
      <div className="print:hidden mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">Employee roster</p>
          <p className="text-xs text-muted-foreground">
            Print this list and have the crew sign on paper. {employees.length} employees.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={onBack}>
            Back
          </Button>
          <Button type="button" onClick={() => window.print()}>
            Print
          </Button>
        </div>
      </div>

      <article className="osha-sheet rounded-2xl border bg-white p-4 print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <div className="mb-3">
          <p className="text-[12pt] font-bold">{EMPLOYER}</p>
          <p className="text-[12pt]">Training sign-in</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="grid gap-1">
            <Label className="text-[10pt] font-bold">Date</Label>
            <Input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="h-9 text-sm"
            />
          </div>
          <div className="grid gap-1">
            <Label className="text-[10pt] font-bold">Safety topic</Label>
            <Input
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              className="h-9 text-sm"
            />
          </div>
          <div className="grid gap-1">
            <Label className="text-[10pt] font-bold">Trainer</Label>
            <Input
              value={trainer}
              onChange={(event) => setTrainer(event.target.value)}
              className="h-9 text-sm"
            />
          </div>
        </div>

        <div className="mt-3 overflow-x-auto print:overflow-visible">
          <table className="w-full border-collapse border border-black text-left text-[12pt] print:[contain:none]">
            <thead>
              <tr className="bg-black text-[10pt] text-white">
                <th className="w-10 border border-black px-2 py-1 text-center font-bold">
                  No.
                </th>
                <th className="border border-black px-2 py-1 text-center font-bold">
                  Employee name
                </th>
                <th className="w-40 border border-black px-2 py-1 text-center font-bold">
                  Department
                </th>
                <th className="w-56 border border-black px-2 py-1 text-center font-bold">
                  Employee signature
                </th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <Group key={group.department} department={group.department} rows={group.people} />
              ))}
              {roster
                .filter((row) => row.extra)
                .map((row, index) => (
                  <tr key={row.id} className={index % 2 ? "bg-neutral-100" : "bg-white"}>
                    <td className="border border-black px-2 py-2 text-center text-[10pt]">
                      {row.n}
                    </td>
                    <td className="border border-black px-2 py-2 text-[12pt] text-muted-foreground print:text-transparent">
                      Write in
                    </td>
                    <td className="border border-black px-2 py-2" />
                    <td className="h-8 border border-black px-2 py-2" />
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        <section className="trainer-cert mt-4 border-2 border-black p-3">
          <h3 className="text-[12pt] font-bold uppercase">Trainer certification</h3>
          <p className="mt-2 text-[12pt] leading-snug">{TRAINER_CERT}</p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-[10pt] font-bold">Trainer signature</p>
              <div className="mt-1 h-8 border-b border-black" />
            </div>
            <div className="grid gap-1">
              <Label className="text-[10pt] font-bold">Title</Label>
              <Input
                value={trainerTitle}
                onChange={(event) => setTrainerTitle(event.target.value)}
                className="h-9 text-sm"
              />
            </div>
          </div>
        </section>
      </article>
    </div>
  );
}

function Group({
  department,
  rows,
}: {
  department: string;
  rows: { id: string; n: number; name: string; dept: string }[];
}) {
  return (
    <>
      <tr className="bg-neutral-200 print:hidden">
        <td colSpan={4} className="border border-black px-2 py-0.5 text-[11pt] font-bold">
          {department} — {rows.length}
        </td>
      </tr>
      {rows.map((row, index) => (
        <tr key={row.id} className={index % 2 ? "bg-neutral-100" : "bg-white"}>
          <td className="border border-black px-2 py-2 text-center text-[10pt]">{row.n}</td>
          <td className="border border-black px-2 py-2 text-[12pt] leading-tight">{row.name}</td>
          <td className="border border-black px-2 py-2 text-center text-[12pt]">{row.dept}</td>
          <td className="h-8 border border-black px-2 py-2" />
        </tr>
      ))}
    </>
  );
}
