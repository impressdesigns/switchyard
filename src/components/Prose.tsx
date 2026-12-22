/**
 * Text that GitHub rendered from Markdown. GitHub sanitizes this HTML before
 * it sends it, which is the only reason it is put on the page as it comes:
 * nothing else on the site may be.
 */
export function Prose({ html }: { html: string }) {
  if (!html.trim()) return <div class="prose prose-empty">No description.</div>;
  return <div class="prose" dangerouslySetInnerHTML={{ __html: html }} />;
}
