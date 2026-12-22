/** The day of an instant, as GitHub gives instants. */
export function day(instant: string): string {
  return instant.slice(0, 10);
}

/** One of GitHub's upper-case names as plain words. */
export function words(value: string): string {
  return value.toLowerCase().replaceAll("_", " ");
}
