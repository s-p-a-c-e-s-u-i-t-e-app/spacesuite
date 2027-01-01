// Invitación de lanzamiento: a quién va, cómo se ve y cómo se envía (Brevo, igual que el código de acceso).
import { activePasses } from './suites.ts';

export const LAUNCH_SUBJECT = 'Tu invitación a SpaceSuite ya está abierta';
export const LAUNCH_BATCH_MAX = 20;

const escHtml = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Cuentas sin plan vigente: sin admin, sin bloqueadas, sin la cuenta que envía
export async function launchRecipients(env: any, adminEmail: string): Promise<Array<{ id: string; name: string; email: string }>> {
  const db = env.DB;
  const [usersRes, passes] = await Promise.all([
    db.prepare('SELECT id, name, email, role FROM users').all(),
    activePasses(env),
  ]);
  let blocked = new Set<string>();
  try {
    const res = await db.prepare("SELECT key FROM bans WHERE key LIKE 'u:%'").all();
    blocked = new Set(res.results.map((r: any) => String(r.key).slice(2)));
  } catch {
    // todavía no hay bloqueos
  }
  const me = adminEmail.trim().toLowerCase();
  return (usersRes.results as any[])
    .filter((u) => u.role !== 'admin')
    .filter((u) => !blocked.has(u.id))
    .filter((u) => !passes.get(u.id) || passes.get(u.id)!.until <= Date.now())
    .filter((u) => String(u.email).toLowerCase() !== me)
    .map((u) => ({ id: u.id, name: String(u.name || '').trim(), email: String(u.email).trim().toLowerCase() }));
}

export function launchEmail(params: { name: string; origin: string }) {
  const { origin } = params;
  const greeting = params.name ? `Hola, ${escHtml(params.name.slice(0, 24))}` : 'Hola';
  const greetingText = params.name ? `Hola, ${params.name.slice(0, 24)}` : 'Hola';
  const logo = `${origin}/assets/logo-icon.png`;
  const hero = `${origin}/assets/og-spacesuite-v2.png`;

  const html = `<!doctype html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${LAUNCH_SUBJECT}</title></head>
<body style="margin:0;padding:0;background:#000000;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">Las puertas de SpaceSuite ya están abiertas.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#000000;">
<tr><td align="center" style="padding:28px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#0a0a0a;border:1px solid #2a2418;border-radius:16px;overflow:hidden;font-family:Helvetica,Arial,sans-serif;color:#ffffff;">
  <tr><td><img src="${hero}" width="560" alt="SpaceSuite" style="display:block;width:100%;height:auto;border:0;"></td></tr>
  <tr><td style="padding:32px 32px 8px;">
    <p style="margin:0 0 18px;font-size:18px;color:#ffffff;">${greeting}:</p>
    <h1 style="margin:0 0 16px;font-size:26px;font-weight:300;letter-spacing:.3px;color:#ffffff;">Tu invitación de lanzamiento</h1>
    <p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:#ffffff;">Las puertas de SpaceSuite ya están abiertas. Entra, inicia con Google y abre tu primera sala en segundos.</p>
    <p style="margin:0 0 26px;font-size:16px;line-height:1.6;color:#ffffff;">Tu <span style="color:#d4b26a;">Suite One</span> es gratis: hasta 4 personas, 20 minutos por sala.</p>
  </td></tr>
  <tr><td align="center" style="padding:0 32px 28px;">
    <a href="${origin}" style="display:inline-block;background:#d4b26a;color:#000000;text-decoration:none;font-weight:bold;font-size:16px;padding:14px 30px;border-radius:999px;">Entrar a SpaceSuite</a>
  </td></tr>
  <tr><td style="padding:24px 32px 30px;border-top:1px solid #2a2418;">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td style="padding-right:14px;"><img src="${logo}" width="44" height="44" alt="SpaceSuite" style="display:block;border:0;border-radius:10px;"></td>
      <td style="font-size:14px;line-height:1.5;color:#ffffff;"><b style="color:#d4b26a;">El equipo de SpaceSuite</b><br>Recibes este correo porque tienes una cuenta en SpaceSuite.</td>
    </tr></table>
  </td></tr>
</table>
</td></tr></table>
</body>
</html>`;

  const text = [
    `${greetingText}:`,
    '',
    'Tu invitación de lanzamiento',
    '',
    'Las puertas de SpaceSuite ya están abiertas. Entra, inicia con Google y abre tu primera sala en segundos.',
    `Tu Suite One es gratis: hasta 4 personas, 20 minutos por sala.`,
    '',
    `Entrar a SpaceSuite: ${origin}`,
    '',
    'El equipo de SpaceSuite',
    'Recibes este correo porque tienes una cuenta en SpaceSuite.',
  ].join('\n');

  return { subject: LAUNCH_SUBJECT, html, text };
}

export async function sendLaunchEmail(env: any, to: { email: string; name: string }, origin: string) {
  const { BREVO_API_KEY, MAIL_FROM } = env as Record<string, any>;
  const msg = launchEmail({ name: to.name, origin });
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': BREVO_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sender: { name: 'spaceSUITE', email: MAIL_FROM },
      to: [{ email: to.email }],
      subject: msg.subject,
      htmlContent: msg.html,
      textContent: msg.text,
    }),
  });
  if (!res.ok) throw new Error(`Brevo ${res.status}`);
}
