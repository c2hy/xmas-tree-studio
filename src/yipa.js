// Yipa purchase check for paid web works.
//
// The work is bound to a public OAuth client. When Yipa App opens it, the App
// appends a one-time `?yipa=<code>` to the URL; this module consumes the code,
// exchanges it for a work-scoped token, and asks Yipa whether the current user
// owns the work. Tokens never leave this browser except to Yipa's own API.

const YIPA_API = 'https://yipa-api.willopc.com';
const CLIENT_ID = 'xmas-tree-studio';
// Must match the work's registered launch URL (and OAuth redirect URI) exactly.
const REDIRECT_URI = 'https://xmas-tree-studio.willopc.com';
const WORK_SLUG = 'xmas-tree-studio';
const STORAGE_KEY = 'xmas-yipa-session';

let pendingHandoff = null;

function readSession() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!raw || typeof raw !== 'object' || typeof raw.access_token !== 'string') return null;
    return raw;
  } catch {
    return null;
  }
}

function writeSession(session) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    /* storage may be unavailable; the handoff just won't persist */
  }
}

function clearSession() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

function mergeTokens(previous, payload) {
  return {
    access_token: payload.access_token,
    refresh_token:
      typeof payload.refresh_token === 'string' && payload.refresh_token
        ? payload.refresh_token
        : previous?.refresh_token ?? null,
  };
}

async function postToken(params) {
  let response;
  try {
    response = await fetch(`${YIPA_API}/v1/yipa/oauth/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: CLIENT_ID,
        redirect_uri: REDIRECT_URI,
        ...params,
      }),
    });
  } catch {
    const error = new Error('yipa_token_network');
    error.network = true;
    throw error;
  }
  if (!response.ok) {
    const error = new Error(`yipa_token_${response.status}`);
    error.status = response.status;
    throw error;
  }
  const payload = await response.json().catch(() => null);
  if (!payload || typeof payload.access_token !== 'string') {
    const error = new Error('yipa_token_shape');
    throw error;
  }
  return payload;
}

// Read the one-time handoff code from the URL, strip it from the address bar
// immediately (it must never end up in a shared link), and exchange it.
export function initYipa() {
  let code = null;
  try {
    const url = new URL(location.href);
    code = url.searchParams.get('yipa');
    if (!code) return Promise.resolve(false);
    url.searchParams.delete('yipa');
    history.replaceState(null, '', url.pathname + url.search + url.hash);
  } catch {
    return Promise.resolve(false);
  }
  const exchange = (async () => {
    try {
      const payload = await postToken({ grant_type: 'authorization_code', code });
      writeSession(mergeTokens(readSession(), payload));
      return true;
    } catch {
      // Expired or already-used code: the next share explains what to do.
      return false;
    }
  })();
  pendingHandoff = exchange;
  return exchange;
}

async function refreshSession() {
  const session = readSession();
  if (!session?.refresh_token) return { session: null, fatal: true };
  try {
    const payload = await postToken({
      grant_type: 'refresh_token',
      refresh_token: session.refresh_token,
    });
    const next = mergeTokens(session, payload);
    writeSession(next);
    return { session: next, fatal: false };
  } catch (error) {
    if (typeof error.status === 'number' && error.status >= 400 && error.status < 500) {
      clearSession();
      return { session: null, fatal: true };
    }
    return { session: null, fatal: false };
  }
}

async function fetchEntitlements(session) {
  return fetch(`${YIPA_API}/v1/yipa/entitlements`, {
    headers: { authorization: `Bearer ${session.access_token}` },
    cache: 'no-store',
  });
}

/**
 * Checks whether the current Yipa user owns this work.
 *
 * @returns {Promise<'owned' | 'not_purchased' | 'unauthenticated' | 'error'>}
 */
export async function checkPurchase() {
  if (pendingHandoff) await pendingHandoff;
  let session = readSession();
  if (!session?.access_token) return 'unauthenticated';

  let response;
  try {
    response = await fetchEntitlements(session);
  } catch {
    return 'error';
  }
  if (response.status === 401) {
    const refreshed = await refreshSession();
    if (refreshed.fatal) return 'unauthenticated';
    if (!refreshed.session) return 'error';
    try {
      response = await fetchEntitlements(refreshed.session);
    } catch {
      return 'error';
    }
    if (response.status === 401) {
      clearSession();
      return 'unauthenticated';
    }
  }
  if (!response.ok) return 'error';

  let payload;
  try {
    payload = await response.json();
  } catch {
    return 'error';
  }
  const items = Array.isArray(payload?.items) ? payload.items : [];
  const item = items.find((entry) => entry?.work?.slug === WORK_SLUG);
  if (!item || item.active !== true) return 'not_purchased';
  if (typeof item.expiresAt === 'string') {
    const expiresAt = Date.parse(item.expiresAt);
    if (Number.isFinite(expiresAt) && expiresAt <= Date.now()) return 'not_purchased';
  }
  return 'owned';
}
