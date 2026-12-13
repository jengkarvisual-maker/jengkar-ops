"use client";

import { EmployeePersonalityType } from "@prisma/client";
import { useMemo, useState, useTransition } from "react";

import {
  saveEmployeeQuoteAction,
  type EmployeeQuoteState,
} from "@/app/settings/actions";
import { EMPLOYEE_PERSONALITY_LABELS } from "@/lib/human-design";

type EmployeeQuoteUser = {
  id: string;
  name: string;
  employeeQuote?: string | null;
  employeePersonalityType?: EmployeePersonalityType | null;
};

type SettingsEmployeeQuoteFormProps = {
  employees: EmployeeQuoteUser[];
};

const initialState: EmployeeQuoteState = {
  error: null,
  success: null,
};

export function SettingsEmployeeQuoteForm({ employees }: SettingsEmployeeQuoteFormProps) {
  const [state, setState] = useState<EmployeeQuoteState>(initialState);
  const [isPending, startTransition] = useTransition();
  const [selectedUserId, setSelectedUserId] = useState(employees[0]?.id ?? "");
  const selectedEmployee = useMemo(
    () => employees.find((employee) => employee.id === selectedUserId) ?? employees[0] ?? null,
    [employees, selectedUserId],
  );
  const [quote, setQuote] = useState(selectedEmployee?.employeeQuote ?? "");
  const [personalityType, setPersonalityType] = useState<EmployeePersonalityType>(
    selectedEmployee?.employeePersonalityType ?? EmployeePersonalityType.GENERATOR,
  );

  function handleEmployeeChange(userId: string) {
    const nextEmployee = employees.find((employee) => employee.id === userId) ?? null;
    setSelectedUserId(userId);
    setQuote(nextEmployee?.employeeQuote ?? "");
    setPersonalityType(nextEmployee?.employeePersonalityType ?? EmployeePersonalityType.GENERATOR);
  }

  const preview = selectedEmployee && quote.trim()
    ? `"${quote.trim()}" - ${selectedEmployee.name} / ${EMPLOYEE_PERSONALITY_LABELS[personalityType]}`
    : "Pilih karyawan, isi quote, lalu preview akan muncul di sini.";

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await saveEmployeeQuoteAction(initialState, formData);
      setState(result);
    });
  }

  return (
    <article className="ui-panel p-5 md:p-6">
      <div className="ui-pill">Quote Karyawan</div>
      <h2 className="mt-4 text-[1.7rem] font-extrabold tracking-[-0.03em] text-foreground">
        Quote Karyawan
      </h2>
      <p className="mt-3 max-w-3xl text-sm leading-7 text-muted">
        Atur quote personal yang tampil pada dashboard masing-masing karyawan.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 grid gap-4 lg:grid-cols-2">
        <label className="space-y-2">
          <span className="text-sm font-semibold text-foreground">Pilih Karyawan</span>
          <select
            className="ui-input"
            name="targetUserId"
            onChange={(event) => handleEmployeeChange(event.target.value)}
            value={selectedUserId}
            required
          >
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.name}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-2">
          <span className="text-sm font-semibold text-foreground">Personality Type</span>
          <select
            className="ui-input"
            name="personalityType"
            onChange={(event) => setPersonalityType(event.target.value as EmployeePersonalityType)}
            value={personalityType}
            required
          >
            {Object.values(EmployeePersonalityType).map((value) => (
              <option key={value} value={value}>
                {EMPLOYEE_PERSONALITY_LABELS[value]}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-2 lg:col-span-2">
          <span className="text-sm font-semibold text-foreground">Quote</span>
          <textarea
            className="ui-textarea min-h-28"
            maxLength={500}
            name="quote"
            onChange={(event) => setQuote(event.target.value)}
            placeholder="Tulis quote yang akan tampil di dashboard karyawan."
            required
            value={quote}
          />
        </label>

        <div className="rounded-[20px] border border-line bg-surface px-4 py-4 text-sm leading-7 text-muted lg:col-span-2">
          <p className="font-semibold text-foreground">Preview quote</p>
          <p className="mt-2 break-words italic">{preview}</p>
        </div>

        {state.error ? (
          <div className="rounded-[20px] border border-warning/15 bg-warning/10 px-4 py-3 text-sm text-warning lg:col-span-2">
            {state.error}
          </div>
        ) : null}

        {state.success ? (
          <div className="rounded-[20px] border border-success/15 bg-success/10 px-4 py-3 text-sm text-success lg:col-span-2">
            {state.success}
          </div>
        ) : null}

        <div className="lg:col-span-2">
          <button
            className="button-press ui-button-primary disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isPending || employees.length === 0}
            type="submit"
          >
            {isPending ? "Menyimpan..." : "Simpan Quote"}
          </button>
        </div>
      </form>
    </article>
  );
}
