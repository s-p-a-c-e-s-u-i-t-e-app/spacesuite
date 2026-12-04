import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';

let cachedConfig = null;
let cachedAuth = null;

async function getFirebaseAuth() {
  if (cachedAuth) return cachedAuth;
  if (!cachedConfig) {
    const res = await fetch('/api/auth/firebase');
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json.config?.apiKey) {
      throw new Error('No se pudo cargar la configuración de acceso.');
    }
    cachedConfig = json.config;
  }
  const app = initializeApp(cachedConfig);
  cachedAuth = getAuth(app);
  return cachedAuth;
}

export async function signInWithGooglePopup() {
  const auth = await getFirebaseAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  let result;
  try {
    result = await signInWithPopup(auth, provider);
  } catch (error) {
    const code = error && typeof error === 'object' ? String(error.code || '') : '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Se cerró la ventana de acceso.');
    }
    if (code === 'auth/popup-blocked') {
      throw new Error('Tu navegador bloqueó la ventana emergente.');
    }
    throw new Error('No se pudo completar el acceso con Google.');
  }

  const idToken = await result.user.getIdToken();
  const res = await fetch('/api/auth/firebase', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok || !json.user) {
    throw new Error(json?.error || 'No se pudo iniciar sesión con Google.');
  }
  return json.user;
}

export async function signOutFirebase() {
  if (!cachedAuth) return;
  try {
    await signOut(cachedAuth);
  } catch {
    // ignore sign-out errors
  }
}
