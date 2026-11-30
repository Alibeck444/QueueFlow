interface Props {
  active: boolean;
  labels?: [string, string];
}

export function ActiveBadge({ active, labels = ["Активна", "Отключена"] }: Props) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${
        active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
      }`}
    >
      {active ? labels[0] : labels[1]}
    </span>
  );
}