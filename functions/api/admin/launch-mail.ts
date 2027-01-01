import { requireAuth } from '../../_shared/auth.ts';
import { jsonResponse, parseJsonBody, type PagesContext } from '../../_shared/cf.ts';
import { addAuditEvent } from '../../_shared/store.ts';
import { LAUNCH_BATCH_MAX, launchRecipients, sendLaunchEmail } from '../../_shared/launch-mail.ts';

// Invitación de lanzamiento a cuentas sin plan. Solo administradores.
// "test": un correo a la cuenta del administrador.
// "batch": hasta 20 correos por llamada; el servidor solo envía a cuentas que de verdad
// están en la lista (así esta ruta no sirve para mandar correos a cualquiera).
export async function onRequestPost(context: PagesContext): Promise<Response> {
  const auth = await requireAuth(context);
  if ('errorResponse' in auth) return auth.errorResponse;
  if (auth.user.role !== 'admin') return jsonResponse({ error: 'Acceso restringido a cuentas principales.' }, 403);

  const env = context.env as any;
  if (!env.DB || !env.BREVO_API_KEY || !env.MAIL_FROM) return jsonResponse({ error: 'El correo no está configurado.' }, 503);

  const body = await parseJsonBody<{ action?: string; emails?: unknown }>(context.request);
  const origin = new URL(context.request.url).origin;

  if (body.action === 'test') {
    try {
      await sendLaunchEmail(env, { email: auth.user.email, name: auth.user.name || '' }, origin);
      return jsonResponse({ ok: true, sent: 1, failed: [] });
    } catch {
      return jsonResponse({ error: 'No se pudo enviar la prueba.' }, 502);
    }
  }

  if (body.action === 'batch') {
    if (!Array.isArray(body.emails) || body.emails.length === 0 || body.emails.length > LAUNCH_BATCH_MAX) {
      return jsonResponse({ error: `Envía entre 1 y ${LAUNCH_BATCH_MAX} correos por lote.` }, 400);
    }
    const wanted = body.emails.map((e) => String(e).trim().toLowerCase());
    const allowed = new Map((await launchRecipients(env, auth.user.email)).map((r) => [r.email, r]));

    let sent = 0;
    const failed: Array<{ email: string; error: string }> = [];
    for (const email of wanted) {
      const to = allowed.get(email);
      if (!to) {
        failed.push({ email, error: 'Ya no está en la lista (tiene plan o está bloqueada)' });
        continue;
      }
      try {
        await sendLaunchEmail(env, { email: to.email, name: to.name }, origin);
        sent += 1;
      } catch {
        failed.push({ email, error: 'El proveedor de correo no aceptó el envío' });
      }
    }
    if (sent > 0) await addAuditEvent(env, 'admin', auth.user.email, `Invitación de lanzamiento enviada a ${sent} cuenta(s)`);
    return jsonResponse({ ok: true, sent, failed });
  }

  return jsonResponse({ error: 'Acción no válida.' }, 400);
}
