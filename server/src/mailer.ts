// Sends email through Resend (https://resend.com) when RESEND_API_KEY is set: sign-in codes and
// the collection export. Without a key mail is only written to the server log, which is fine for
// local development but means nobody else can sign in.

import type { Lang } from './i18n.ts';

export type Mail = {
  to: string;
  subject: string;
  text: string;
  attachments?: { filename: string; content: Buffer }[];
};
export type SendMail = (mail: Mail) => Promise<void>;
/** Sends a sign-in code. */
export type Mailer = (to: string, code: string, lang?: Lang) => Promise<void>;

export function createSendMail(env: NodeJS.ProcessEnv): SendMail {
  const apiKey = env.RESEND_API_KEY;
  const from = env.MAIL_FROM ?? 'Cardsenal <onboarding@resend.dev>';
  if (!apiKey) {
    console.warn('RESEND_API_KEY is not set: emails are printed to this log instead of sent.');
    return async ({ to, subject, attachments }) => {
      const files = attachments?.map((a) => `${a.filename} (${a.content.length} bytes)`).join(', ');
      console.log(`[mail] ${to}: ${subject}${files ? ` + ${files}` : ''}`);
    };
  }
  return async ({ to, subject, text, attachments }) => {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to,
        subject,
        text,
        ...(attachments?.length
          ? { attachments: attachments.map((a) => ({ filename: a.filename, content: a.content.toString('base64') })) }
          : {}),
      }),
    });
    if (!res.ok) {
      console.error('Resend error', res.status, await res.text().catch(() => ''));
      throw new Error('mail failed');
    }
  };
}

export const codeMailer =
  (send: SendMail): Mailer =>
  (to, code, lang = 'zh') =>
    send(
      lang === 'zh'
        ? {
            to,
            subject: `Cardsenal 驗證碼：${code}`,
            text: `你的 Cardsenal 登入驗證碼是 ${code}\n\n10 分鐘內有效。如果不是你本人要求登入，可以忽略這封信。`,
          }
        : {
            to,
            subject: `Your Cardsenal code: ${code}`,
            text: `Your Cardsenal sign-in code is ${code}\n\nIt expires in 10 minutes. If you didn't try to sign in, you can ignore this email.`,
          },
    );
