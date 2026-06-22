#!/usr/bin/env node
// @ts-check
/**
 * publish-digest.mjs — CI helper that renders a digest Markdown file and
 * deploys it to Cloudflare Pages via the cf-pages-publisher workspace.
 *
 * Usage:
 *   node scripts/publish-digest.mjs <path/to/digest.md>
 *
 * Required environment variables:
 *   CLOUDFLARE_API_TOKEN   Cloudflare API token (Pages:Edit)
 *   CLOUDFLARE_ACCOUNT_ID  Cloudflare account ID
 *   CF_PAGES_PROJECT       Cloudflare Pages project name
 *
 * The script is idempotent: it (re)creates a local workspace from templates/,
 * installs dependencies, renders the Markdown into a content-hash directory,
 * sets it as the site index, and deploys the whole public/ folder.
 */
import { execSync } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, copyFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..");
const TEMPLATES = resolve(REPO_ROOT, "templates");
const WORKSPACE = resolve(REPO_ROOT, ".workspace");

function log(msg) {
  // eslint-disable-next-line no-console
  console.log(msg);
}

function fail(msg) {
  // eslint-disable-next-line no-console
  console.error(`✗ ${msg}`);
  process.exit(1);
}

function run(cmd, opts = {}) {
  return execSync(cmd, { encoding: "utf8", stdio: "pipe", ...opts });
}

const inputArg = process.argv[2];
if (!inputArg) fail("Missing digest path. Usage: node scripts/publish-digest.mjs <digest.md>");

const inputPath = resolve(process.cwd(), inputArg);
if (!existsSync(inputPath)) fail(`Digest file not found: ${inputPath}`);

const token = process.env.CLOUDFLARE_API_TOKEN;
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const project = process.env.CF_PAGES_PROJECT;
if (!token || !accountId || !project) {
  fail(
    "Missing credentials. Set CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID and CF_PAGES_PROJECT.",
  );
}

const baseUrl = `https://${project}.pages.dev`;
const cfEnv = {
  ...process.env,
  CLOUDFLARE_API_TOKEN: token,
  CLOUDFLARE_ACCOUNT_ID: accountId,
};

// 1. Prepare workspace from templates
log("[1/4] Preparing workspace...");
if (!existsSync(WORKSPACE)) {
  mkdirSync(WORKSPACE, { recursive: true });
  cpSync(TEMPLATES, WORKSPACE, { recursive: true });
}
// Always copy the latest input into the workspace so paths are predictable.
copyFileSync(inputPath, resolve(WORKSPACE, "digest.md"));

// 2. Install deps
log("[2/4] Installing dependencies...");
run("npm install --no-audit --no-fund", { cwd: WORKSPACE, stdio: "inherit" });

// 3. Render to public/<hash>/index.html and set as index
log("[3/4] Rendering digest...");
const out = run(`node scripts/publish-doc.mjs digest.md --base ${baseUrl}`, {
  cwd: WORKSPACE,
});
log(out.trim());
const hashMatch = out.match(/Wrote:\s.*public\/([a-f0-9]+)\/index\.html/);
if (hashMatch?.[1]) {
  copyFileSync(
    resolve(WORKSPACE, "public", hashMatch[1], "index.html"),
    resolve(WORKSPACE, "public", "index.html"),
  );
  log(`Latest digest set as site index (hash ${hashMatch[1]}).`);
}

// 4. Deploy
log("[4/4] Deploying to Cloudflare Pages...");
run(
  `npx wrangler pages deploy public --project-name=${project} --commit-dirty=true`,
  { cwd: WORKSPACE, env: cfEnv, stdio: "inherit" },
);

const permalink = hashMatch?.[1] ? `${baseUrl}/${hashMatch[1]}/` : baseUrl;
log(`\n✓ Published: ${permalink}`);
// Surface the permalink to the GitHub Actions summary if available.
if (process.env.GITHUB_STEP_SUMMARY) {
  try {
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `### Daily digest published\n\n- Permalink: ${permalink}\n- Source: \`${inputArg}\`\n`,
    );
  } catch {
    /* non-fatal */
  }
}
