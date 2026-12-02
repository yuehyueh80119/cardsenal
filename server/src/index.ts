// Server entry point. Environment:
//   DATABASE_URL     PostgreSQL connection string (Railway: reference ${{Postgres.DATABASE_URL}})
//   PORT             set by Railway; 3000 locally
//   RESEND_API_KEY   sends sign-in codes by email; without it codes only go to the log
//   MAIL_FROM        sender, e.g. "Cardsenal <login@your-domain.com>" (a domain verified in Resend)
//   REVIEW_EMAIL / REVIEW_CODE   optional fixed login for App Store review

import { createServer } from 'node:http';

import { createApp } from './app.ts';
import { applySchema, createPgDb } from './db.ts';
import { createMailer } from './mailer.ts';

const { DATABASE_URL, PORT = '3000', REVIEW_EMAIL, REVIEW_CODE } = process.env;
if (!DATABASE_URL) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}

const db = createPgDb(DATABASE_URL);
await applySchema(db);

const review =
  REVIEW_EMAIL && REVIEW_CODE && /^\d{6}$/.test(REVIEW_CODE)
    ? { email: REVIEW_EMAIL.trim().toLowerCase(), code: REVIEW_CODE }
    : undefined;

const server = createServer(createApp({ db, sendCode: createMailer(process.env), review }));
server.listen(Number(PORT), () => console.log(`Cardsenal API listening on :${PORT}`));

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    server.close();
    db.close().finally(() => process.exit(0));
  });
}
