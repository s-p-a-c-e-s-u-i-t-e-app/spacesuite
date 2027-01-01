// Google (Firebase) se descarga aparte para que la app abra sin esperarlo
const FIREBASE = 'https://www.gstatic.com/firebasejs/13.4.0';
let sdk = null;
let sdkPromise = null;

function loadSdk() {
  sdkPromise ||= Promise.all([import(`${FIREBASE}/firebase-app.js`), import(`${FIREBASE}/firebase-auth.js`)])
    .then(([app, auth]) => (sdk = { ...app, ...auth }))
    .catch(() => {
      sdkPromise = null;
      throw new Error('No se pudo cargar el acceso con Google. Cierra y abre la app.');
    });
  return sdkPromise;
}

let cachedConfig = null;
let cachedAuth = null;

async function getFirebaseAuth() {
  if (cachedAuth) return cachedAuth;
  await loadSdk();
  if (!cachedConfig) {
    const res = await fetch('/api/auth/firebase');
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json.config?.apiKey) {
      throw new Error('No se pudo cargar la configuración de acceso.');
    }
    cachedConfig = json.config;
  }
  cachedAuth ||= sdk.getAuth(sdk.initializeApp(cachedConfig));
  return cachedAuth;
}

// Se adelanta en la pantalla de acceso para que el toque en el botón responda al momento
export function preloadGoogle() {
  getFirebaseAuth().catch(() => {});
}

export function signInWithGooglePopup() {
  return signInWithProviderPopup('google');
}

function buildProvider(name) {
  if (name === 'facebook') return new sdk.FacebookAuthProvider();
  const provider = name === 'microsoft' ? new sdk.OAuthProvider('microsoft.com') : new sdk.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

export async function signInWithProviderPopup(name) {
  const auth = await getFirebaseAuth();
  const provider = buildProvider(name);

  let result;
  try {
    result = await sdk.signInWithPopup(auth, provider);
  } catch (error) {
    const code = error && typeof error === 'object' ? String(error.code || '') : '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Se cerró la ventana de acceso.');
    }
    if (code === 'auth/popup-blocked') {
      throw new Error('Tu navegador bloqueó la ventana emergente.');
    }
    if (code === 'auth/account-exists-with-different-credential') {
      throw new Error('Ese correo ya entra de otra forma. Usa Google.');
    }
    throw new Error('No se pudo completar el acceso.');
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
    throw new Error(json?.error || 'No se pudo iniciar sesión.');
  }
  return json.user;
}

export async function signOutFirebase() {
  // Tras recargar la app aún no está cargado: se carga para cerrar de verdad la cuenta
  try {
    const auth = await getFirebaseAuth();
    await sdk.signOut(auth);
  } catch {
    // ignore sign-out errors
  }
}

// MEN•SUITE usa una sesión de Google aparte, que no toca la de SpaceSuite
let menAuth = null;

export async function preloadMenGoogle() {
  if (menAuth) return;
  await getFirebaseAuth();
  if (menAuth) return;
  const auth = sdk.getAuth(sdk.initializeApp(cachedConfig, 'men'));
  await sdk.setPersistence(auth, sdk.inMemoryPersistence);
  menAuth = auth;
}

export async function menGoogleToken() {
  await preloadMenGoogle();
  const provider = new sdk.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const result = await sdk.signInWithPopup(menAuth, provider);
    const token = await result.user.getIdToken();
    await sdk.signOut(menAuth);
    return token;
  } catch (error) {
    if (String(error?.code || '') === 'auth/popup-blocked') throw new Error('Tu navegador bloqueó la ventana de Google.');
    throw new Error('No se completó el acceso con Google.');
  }
}
