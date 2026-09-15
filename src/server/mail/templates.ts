/**
 * Transactional email templates (R02.2, R02.4, R10.3). HTML + plain-text variants.
 * Copy is intentionally simple; the client supplies final wording and branding (SRS §client
 * responsibilities) and it will become editable from the admin panel in M5.
 */

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

function layout(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(title)}</title></head>
<body style="margin:0;background:#0f1216;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#e8e6df;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0f1216;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#161b22;border:1px solid #262d37;border-radius:8px;">
        <tr><td style="padding:24px 28px 8px;font-weight:700;letter-spacing:.14em;font-size:13px;color:#e8a33c;">A — Z CLUB LEAGUE</td></tr>
        <tr><td style="padding:8px 28px 28px;font-size:15px;line-height:1.55;">${bodyHtml}</td></tr>
        <tr><td style="padding:16px 28px;border-top:1px solid #262d37;font-size:12px;color:#8b93a1;">You received this email because an account on Club League uses this address. If this wasn't you, you can ignore it.</td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

function button(href: string, label: string): string {
  return `<p style="margin:24px 0;"><a href="${escape(href)}" style="display:inline-block;background:#e8a33c;color:#14110a;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:6px;">${escape(label)}</a></p>
<p style="font-size:12px;color:#8b93a1;">Or paste this link into your browser:<br><span style="word-break:break-all;">${escape(href)}</span></p>`;
}

export const mailTemplates = {
  verifyEmail(params: { displayName: string; link: string; hours: number }): RenderedEmail {
    const subject = 'Verify your Club League email';
    const html = layout(
      subject,
      `<h1 style="font-size:22px;margin:0 0 12px;">Welcome, ${escape(params.displayName)}.</h1>
<p>Confirm your email address to unlock competitions and club membership. This link expires in ${params.hours} hours.</p>
${button(params.link, 'Verify email')}`,
    );
    const text = `Welcome, ${params.displayName}.\n\nConfirm your email address to unlock competitions and club membership. This link expires in ${params.hours} hours.\n\n${params.link}\n`;
    return { subject, html, text };
  },

  resetPassword(params: { displayName: string; link: string; minutes: number }): RenderedEmail {
    const subject = 'Reset your Club League password';
    const html = layout(
      subject,
      `<h1 style="font-size:22px;margin:0 0 12px;">Password reset</h1>
<p>Hi ${escape(params.displayName)}, we received a request to reset your password. This link expires in ${params.minutes} minutes. All other sessions will be signed out once you set a new password.</p>
${button(params.link, 'Choose a new password')}
<p>If you didn't request this, no action is needed.</p>`,
    );
    const text = `Hi ${params.displayName},\n\nWe received a request to reset your password. This link expires in ${params.minutes} minutes.\n\n${params.link}\n\nIf you didn't request this, no action is needed.\n`;
    return { subject, html, text };
  },

  passwordChanged(params: { displayName: string }): RenderedEmail {
    const subject = 'Your Club League password was changed';
    const html = layout(
      subject,
      `<h1 style="font-size:22px;margin:0 0 12px;">Password changed</h1>
<p>Hi ${escape(params.displayName)}, your password was just changed and every other device has been signed out. If this wasn't you, reset your password immediately.</p>`,
    );
    const text = `Hi ${params.displayName},\n\nYour password was just changed and every other device has been signed out. If this wasn't you, reset your password immediately.\n`;
    return { subject, html, text };
  },

  welcomeVerified(params: { displayName: string; link: string }): RenderedEmail {
    const subject = 'You are verified — pick a club';
    const html = layout(
      subject,
      `<h1 style="font-size:22px;margin:0 0 12px;">You're in, ${escape(params.displayName)}.</h1>
<p>Your email is verified. Practice for free, then choose one of the 26 clubs (A–Z) and play for it.</p>
${button(params.link, 'Open Club League')}`,
    );
    const text = `You're in, ${params.displayName}.\n\nYour email is verified. Practice for free, then choose one of the 26 clubs (A–Z) and play for it.\n\n${params.link}\n`;
    return { subject, html, text };
  },
};
