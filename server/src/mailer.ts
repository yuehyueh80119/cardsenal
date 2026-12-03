// Sends the sign-in code email through Resend (https://resend.com) when RESEND_API_KEY is set.
// Without a key the code is only written to the server log, which is fine for local
// development but means nobody else can sign in.

export type Mailer = (to: string, code: string) => Promise<void>;

export function createMailer(env: NodeJS.ProcessEnv): Mailer {
  const apiKey = env.RESEND_API_KEY;
  const from = env.MAIL_FROM ?? 'Cardsenal <onboarding@resend.dev>';
  if (!apiKey) {
    console.warn('RESEND_API_KEY is not set: sign-in codes are printed to this log instead of emailed.');
    return async (to, code) => console.log(`[sign-in code] ${to}: ${code}`);
  }
  return async (to, code) => {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to,
        subject: `Cardsenal 驗證碼：${code}`,
        text: `你的 Cardsenal 登入驗證碼是 ${code}\n\n10 分鐘內有效。如果不是你本人要求登入，可以忽略這封信。`,
      }),
    });
    if (!res.ok) {
      console.error('Resend error', res.status, await res.text().catch(() => ''));
      throw new Error('mail failed');
    }
  };
}
