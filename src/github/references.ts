/** Reading what someone typed to name an issue or a pull request. */

const NAME = "[A-Za-z0-9._-]+";
const URL_FORM = new RegExp(`^https://github\\.com/(${NAME})/(${NAME})/(?:issues|pull)/([0-9]+)`);
const SHORT_FORM = new RegExp(`^(?:(?:(${NAME})/)?(${NAME}))?#([0-9]+)$`);

export interface Reference {
  /** Left out of a short form, which then means the place the person is looking at. */
  owner?: string;
  name?: string;
  number: number;
}

/** An address on GitHub, `owner/repo#12`, `repo#12` or `#12`, or nothing when the text is none of these. */
export function reference(text: string): Reference | undefined {
  const match = URL_FORM.exec(text.trim()) ?? SHORT_FORM.exec(text.trim());
  return match ? { owner: match[1], name: match[2], number: Number(match[3]) } : undefined;
}
