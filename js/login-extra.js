// Otras formas de entrar: el servidor dice cuáles están activas
export async function loadMethods() {
  try {
    const res = await fetch('/api/auth/methods');
    return res.ok ? await res.json() : {};
  } catch {
    return {};
  }
}

export async function postAuth(path, body) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok) throw new Error(json?.error || 'No se pudo iniciar sesión.');
  return json;
}

// Al volver de Telegram
export async function telegramReturn() {
  const url = new URL(location.href);
  const result = url.searchParams.get('entrar');
  if (!result) return null;
  url.searchParams.delete('entrar');
  history.replaceState(history.state, '', url);
  if (result !== 'telegram') return { error: 'No se pudo entrar con Telegram.' };
  try {
    return await postAuth('/api/auth/telegram/session');
  } catch (err) {
    return { error: err.message };
  }
}

export function extraLoginHtml(m, form, sent, busy, esc) {
  const off = busy ? 'disabled' : '';
  const button = (key, label) =>
    m[key] ? `<button type="button" class="tr-g" data-act="${key}-signin" ${off}>Continuar con ${label}</button>` : '';
  const mail = !m.code
    ? ''
    : `<form id="lobby-mail-form" style="display:flex;flex-direction:column;gap:8px;margin-top:10px">
        <input type="email" maxlength="120" placeholder="Tu correo" data-field="mail" value="${esc(form.mail || '')}" autocomplete="email" ${sent ? 'readonly' : ''} />
        ${sent ? `<input type="text" maxlength="6" placeholder="Código de 6 números" data-field="code" value="${esc(form.code || '')}" inputmode="numeric" autocomplete="one-time-code" />` : ''}
        <button type="submit" class="tr-g" ${off}>${sent ? 'Entrar' : 'Mandarme un código'}</button>
        ${sent ? '<button type="button" class="tr-g" data-act="mail-reset">Usar otro correo</button>' : ''}
      </form>`;
  const buttons = button('telegram', 'Telegram') + button('facebook', 'Facebook') + button('microsoft', 'Microsoft');
  return `${buttons ? `<div style="display:flex;flex-direction:column;gap:8px">${buttons}</div>` : ''}${mail}`;
}
