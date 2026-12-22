import { html, raw } from "hono/html";
import { BASE_STYLE, GITHUB_MARK } from "./layout";

const STYLE = `
body { align-items: center; justify-content: center; padding: 24px; }
.card { width: 100%; max-width: 340px; padding: 32px; text-align: center; background: var(--panel); border: 1px solid var(--line); border-radius: 12px; box-shadow: 0 8px 24px rgba(0, 0, 0, .12); }
.logo { width: 48px; height: 48px; margin: 0 auto 16px; border-radius: 12px; display: grid; place-items: center; background: var(--text); color: var(--panel); }
.card h1 { font-size: 22px; margin: 0 0 6px; }
.card h1::before { content: none; }
.card p { margin: 0 0 24px; color: var(--muted); }
.button { display: flex; align-items: center; justify-content: center; gap: 10px; padding: 10px 16px; border-radius: 6px; font-weight: 600; text-decoration: none; background: #1f2328; color: #fff; border: 1px solid rgba(240, 246, 252, .1); }
.button:hover { background: #32383f; }
@media (prefers-color-scheme: dark) { .button { background: #f0f6fc; color: #1f2328; } .button:hover { background: #d1d9e0; } }
.card .note { margin: 16px 0 0; font-size: 12px; color: var(--muted); }
`;

/** The whole page a visitor sees until they have signed in. */
export function loginPage(returnTo: string) {
  const href = returnTo === "/" ? "/auth/github/login" : `/auth/github/login?return_to=${encodeURIComponent(returnTo)}`;
  return html`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Sign in · Switchyard</title>
    <style>${raw(BASE_STYLE)}${raw(STYLE)}</style>
  </head>
  <body>
    <main class="card">
      <div class="logo">
        <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <path d="M4 6h5c4 0 4 12 8 12h3M4 18h5c1.500 0 2.400-1.700 3.200-3.700M20 6h-3c-1.200 0-2.100 1.100-2.800 2.600" />
        </svg>
      </div>
      <h1>Switchyard</h1>
      <p>Sign in to see your organizations' work.</p>
      <a class="button" href="${href}">${GITHUB_MARK} Sign in with GitHub</a>
      <p class="note">You see and change only what your GitHub account allows.</p>
    </main>
  </body>
</html>`;
}
