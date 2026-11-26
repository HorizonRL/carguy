/**
 * "Sign in with Google" + cloud save.
 * Uses Google Identity Services (token model) and stores one JSON snapshot of all app data
 * in the user's own Google Drive *app data folder* (hidden, private to this app).
 * No backend — only an OAuth Client ID is needed (see Settings → Account for the guide).
 */
import { useSyncExternalStore } from 'react';
import { actions, getState, normalize, onDataChange, toast } from './store';
import type { AppState } from './types';

declare global {
  interface Window {
    google?: any;
  }
}

const SCOPE = 'openid email profile https://www.googleapis.com/auth/drive.appdata';
const FILE = 'carguy-state.json';

export function clientId(): string {
  return (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || getState().cloud.clientId || '';
}

let token: { value: string; exp: number } | null = null;
let status: 'idle' | 'busy' | 'saving' = 'idle';
const subs = new Set<() => void>();
const emit = () => subs.forEach((s) => s());
export function useCloudStatus() {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => (token && token.exp > Date.now() ? status : status === 'idle' ? 'disconnected' : status),
  );
}

function loadGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => res();
    s.onerror = () => rej(new Error('Could not load Google sign-in'));
    document.head.appendChild(s);
  });
}

function requestToken(prompt: '' | 'consent' | 'select_account'): Promise<string> {
  return new Promise((res, rej) => {
    const tc = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId(),
      scope: SCOPE,
      hint: getState().cloud.user?.email,
      callback: (r: any) => {
        if (r.error) return rej(new Error(r.error_description || r.error));
        token = { value: r.access_token, exp: Date.now() + (Number(r.expires_in) - 60) * 1000 };
        emit();
        res(r.access_token);
      },
      error_callback: (e: any) => rej(new Error(e?.message || e?.type || 'Sign-in was cancelled')),
    });
    tc.requestAccessToken({ prompt });
  });
}

async function api(url: string, init: RequestInit = {}) {
  if (!token || token.exp < Date.now()) throw new Error('Session expired — sign in again');
  const r = await fetch(url, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${token.value}` } });
  if (r.status === 401) {
    token = null;
    emit();
    throw new Error('Session expired — sign in again');
  }
  if (!r.ok) throw new Error(`Google API error ${r.status}`);
  return r;
}

async function findFile(): Promise<string | null> {
  const q = encodeURIComponent(`name='${FILE}'`);
  const r = await api(`https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,modifiedTime)`);
  const j = await r.json();
  return j.files?.[0]?.id ?? null;
}

function snapshot(): string {
  const { cloud: _c, ...rest } = getState();
  return JSON.stringify(rest);
}

export async function saveToCloud(silent = false) {
  if (!token || token.exp < Date.now()) return;
  status = 'saving';
  emit();
  try {
    let id = getState().cloud.fileId || (await findFile());
    const body = snapshot();
    if (id) {
      await api(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
    } else {
      const boundary = 'cg' + Math.random().toString(36).slice(2);
      const meta = JSON.stringify({ name: FILE, parents: ['appDataFolder'], mimeType: 'application/json' });
      const r = await api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body: `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`,
      });
      id = (await r.json()).id;
    }
    actions.updateCloud({ fileId: id ?? undefined, lastSave: Date.now(), lastError: undefined });
    if (!silent) toast('Saved to your Google account');
  } catch (e: any) {
    actions.updateCloud({ lastError: e.message });
    if (!silent) toast(e.message, 'bad');
  } finally {
    status = 'idle';
    emit();
  }
}

async function loadFromCloud(): Promise<AppState | null> {
  const id = await findFile();
  if (!id) return null;
  actions.updateCloud({ fileId: id });
  const r = await api(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`);
  return normalize(await r.json());
}

export async function signIn(switchAccount = false) {
  if (!clientId()) throw new Error('Add a Google OAuth Client ID first (Settings → Account)');
  status = 'busy';
  emit();
  try {
    await loadGis();
    await requestToken(switchAccount ? 'select_account' : getState().cloud.user ? '' : 'consent');
    const u = await (await api('https://www.googleapis.com/oauth2/v3/userinfo')).json();
    const prev = getState().cloud.user;
    if (prev && prev.sub !== u.sub) actions.updateCloud({ fileId: undefined });
    actions.updateCloud({ user: { email: u.email, name: u.name, picture: u.picture, sub: u.sub } });

    const remote = await loadFromCloud();
    const local = getState();
    if (remote && remote.cars.length) {
      const localEmpty = !local.cars.length;
      if (localEmpty || remote.modifiedAt > local.modifiedAt) {
        if (localEmpty || confirm(`Your Google account has newer CarGuy data (${remote.cars.length} car(s), ${remote.fills.length} fill-ups). Load it on this device?`)) {
          actions.replaceData(remote);
          toast(`Welcome back, ${u.given_name ?? u.name} — data restored`);
          return;
        }
      }
    }
    await saveToCloud(true);
    toast(`Signed in as ${u.email} — your data is saved to your Google account`);
  } finally {
    status = 'idle';
    emit();
  }
}

export function signOut() {
  if (token && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(token.value, () => {});
  token = null;
  actions.updateCloud({ user: undefined, fileId: undefined, lastSave: undefined });
  emit();
}

/** Debounced autosave whenever user data changes while signed in. */
let timer: number | undefined;
onDataChange(() => {
  if (!getState().cloud.user || !getState().cloud.autoSave || !token) return;
  clearTimeout(timer);
  timer = window.setTimeout(() => saveToCloud(true), 2500);
});
