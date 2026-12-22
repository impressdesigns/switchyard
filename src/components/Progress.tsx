interface ProgressProps {
  completed: number;
  total: number;
  percent: number;
  field?: string;
}

export function Progress({ completed, total, percent, field }: ProgressProps) {
  return (
    <div class="progress" data-f={field}>
      {completed} / {total}
      <div class="progress-bar">
        <span style={`width: ${percent}%`} />
      </div>
      {percent}%
    </div>
  );
}
