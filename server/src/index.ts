// Server entry point. Environment:
//   DB_HOST, DB_NAME, DB_USER, DB_PASSWORD
//                    database on Cloud Run, set by the infra repo (DB_HOST is the Cloud SQL
//                    unix socket directory /cloudsql/<connection name>)
//   DATABASE_URL     PostgreSQL connection string; used instead when set (local development)
//   PORT             set by Cloud Run (8080); 3000 locally
//   APP_ENV          staging / production, set by the infra repo. The fixed test members
//                    (src/test-accounts.ts) are on for staging and local runs, never anywhere
//                    else on Cloud Run (K_SERVICE is set there).
//   CORS_ALLOWED_ORIGINS  comma-separated web origins allowed to call the API from a browser (set by
//                    the infra repo from cors_allowed_origins in products.tf; CORS_ORIGINS also works),
//                    e.g. https://cardsenal.pages.dev; unset or * = any origin
//   CLIENT_IP_HEADER header with the real client IP when a trusted proxy sits in front (e.g. cf-connecting-ip);
//                    unset = last X-Forwarded-For entry, which Cloud Run's own proxy appends
//   RESEND_API_KEY   sends sign-in codes and collection exports by email; without it mail only goes to the log
//   MAIL_FROM        sender, e.g. "Cardsenal <login@your-domain.com>" (a domain verified in Resend)
//   REVIEW_EMAIL / REVIEW_CODE   optional fixed login for App Store review
//
// Secrets the infra repo creates start out as the placeholder "unset", which counts as not set.

import { createServer } from 'node:http';

import { createApp } from './app.ts';
import { createCatalog } from './catalog.ts';
import { createPrices } from './prices.ts';
import { applySchema, createPgDb } from './db.ts';
import { codeMailer, createSendMail } from './mailer.ts';

for (const [key, value] of Object.entries(process.env)) {
  if (value === 'unset') delete process.env[key];
}

const { DATABASE_URL, DB_HOST, DB_NAME, DB_USER, DB_PASSWORD, PORT = '3000', APP_ENV = 'local' } = process.env;
const { REVIEW_EMAIL, REVIEW_CODE, CLIENT_IP_HEADER } = process.env;
const CORS_ORIGINS = process.env.CORS_ALLOWED_ORIGINS || process.env.CORS_ORIGINS;

const dbConfig = DATABASE_URL
  ? DATABASE_URL
  : DB_HOST && DB_NAME && DB_USER && DB_PASSWORD
    ? { host: DB_HOST, database: DB_NAME, user: DB_USER, password: DB_PASSWORD }
    : undefined;
if (!dbConfig) {
  console.error('Database is not configured: set DATABASE_URL, or DB_HOST/DB_NAME/DB_USER/DB_PASSWORD');
  process.exit(1);
}

const db = createPgDb(dbConfig);
await applySchema(db);

const review =
  REVIEW_EMAIL && REVIEW_CODE && /^\d{6}$/.test(REVIEW_CODE)
    ? { email: REVIEW_EMAIL.trim().toLowerCase(), code: REVIEW_CODE }
    : undefined;

const testAccounts = APP_ENV === 'staging' || (APP_ENV === 'local' && !process.env.K_SERVICE);
if (testAccounts) console.log('Test accounts are on (see src/test-accounts.ts)');

// Card data cache: sync in the background when it is a day old (checked at start and every hour;
// Cloud Run only gives an idle instance CPU during requests, so a sync may take longer there).
// TCGplayer prices: matched against the card cache, so they follow the card sync.
const catalog = createCatalog({ db });
const prices = createPrices({ db });
const syncCards = () =>
  catalog
    .syncIfStale()
    .catch((err) => console.warn('card sync failed:', err.message))
    .then(() => prices.refreshIfStale())
    .catch((err) => console.warn('price sync failed:', err.message));
void syncCards();
setInterval(syncCards, 60 * 60_000).unref();

const sendMail = createSendMail(process.env);
const corsOrigins = CORS_ORIGINS?.split(',').map((s) => s.trim()).filter(Boolean);
const server = createServer(
  createApp({
    db,
    sendCode: codeMailer(sendMail),
    sendMail,
    catalog,
    prices,
    review,
    testAccounts,
    corsOrigins,
    clientIpHeader: CLIENT_IP_HEADER || undefined,
  }),
);
server.listen(Number(PORT), () => console.log(`Cardsenal API (${APP_ENV}) listening on :${PORT}`));

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    server.close();
    db.close().finally(() => process.exit(0));
  });
}
