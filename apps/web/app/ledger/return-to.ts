const KEY = 'citisphere-return-to';

/** Remembers an /app address so sign-in can send the user back to it. */
export function rememberReturnTo(path: string) {
  try {
    window.sessionStorage.setItem(KEY, path);
  } catch {
    // Storage can be blocked; the user then lands on the default view after signing in.
  }
}

/** Returns the remembered address once. Only paths inside /app are accepted, so it cannot redirect off-site. */
export function takeReturnTo() {
  try {
    const path = window.sessionStorage.getItem(KEY);
    window.sessionStorage.removeItem(KEY);
    return path && /^\/app(\/|$|\?)/.test(path) ? path : null;
  } catch {
    return null;
  }
}
