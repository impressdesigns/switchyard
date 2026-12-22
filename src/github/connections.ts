/** A GraphQL connection as GitHub answers it: the list, and any entry of it, may be withheld. */
export interface List<T> {
  nodes?: (T | null)[] | null;
}

/** What a connection holds, without the gaps. */
export function present<T>(list: List<T> | null | undefined): T[] {
  return (list?.nodes ?? []).filter((node): node is T => node !== null);
}
