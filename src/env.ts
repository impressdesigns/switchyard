/** Variables from wrangler.jsonc, telemetry settings included, plus the secrets wrangler cannot see. */
export interface AppEnv extends Env {
  GITHUB_APP_ID: string;
  GITHUB_APP_INSTALLATION_ID: string;
  GITHUB_APP_PRIVATE_KEY: string;
}
