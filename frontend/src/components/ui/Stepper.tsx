export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="flex items-start justify-between gap-2" aria-label="Шаги">
      {steps.map((label, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li
            key={label}
            aria-current={active ? "step" : undefined}
            className="flex flex-1 flex-col items-center gap-1 text-center"
          >
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold ${
                done || active ? "bg-primary text-white" : "bg-slate-200 text-slate-500"
              }`}
            >
              {done ? "✓" : index + 1}
            </span>
            <span className={`text-xs ${active ? "font-semibold text-slate-900" : "text-slate-500"}`}>
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}