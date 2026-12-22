export type Fact = [label: string, value: string | number | null | undefined];

/** Labelled values, shown as they were read. A missing value is a dash. */
export function Facts({ facts }: { facts: Fact[] }) {
  return (
    <dl class="facts">
      {facts.map(([label, value]) => (
        <div class="fact">
          <dt>{label}</dt>
          <dd class="mono">{value === null || value === undefined || value === "" ? "—" : value}</dd>
        </div>
      ))}
    </dl>
  );
}
