// Acceso al admin: un solo usuario. La contraseña nunca se guarda en claro: en el hosting va
// ADMIN_PASSWORD_HASH (se genera con `npm run clave`). La sesión es una cookie firmada.
import { createHmac, scrypt, timingSafeEqual } from 'node:crypto';
import type { APIContext, AstroCookies } from 'astro';
import { ADMIN_PASSWORD_HASH, ADMIN_USER, SESSION_SECRET } from 'astro:env/server';

const COOKIE = 'casuto_admin';
const DAYS = 7;

export const authReady = () => !!(ADMIN_USER && ADMIN_PASSWORD_HASH && SESSION_SECRET);

const scryptAsync = (pw: string, salt: Buffer, len: number, N: number) =>
  new Promise<Buffer>((ok, ko) => scrypt(pw, salt, len, { N, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? ko(e) : ok(k))));

/** Formato del hash: scrypt:N:sal:hash (base64url), lo genera scripts/clave.mjs */
async function checkPassword(pw: string, stored: string) {
  const [alg, n, salt, hash] = stored.trim().split(':');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64url');
  const key = await scryptAsync(pw, Buffer.from(salt, 'base64url'), expected.length, Number(n));
  return timingSafeEqual(key, expected);
}

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

const sign = (payload: string) => createHmac('sha256', SESSION_SECRET!).update(payload).digest('base64url');

/* ---------- Intentos fallidos: tras 5 seguidos, 10 minutos de espera ---------- */
const fails = new Map<string, { n: number; until: number }>();
export const lockedFor = (ip: string) => Math.max(0, (fails.get(ip)?.until ?? 0) - Date.now());

export async function login(ctx: APIContext, user: string, pw: string) {
  if (!authReady()) return false;
  const ip = ctx.clientAddress ?? 'desconocida';
  if (lockedFor(ip)) return false;
  // Siempre se calcula el hash, aunque el usuario no coincida: no delata cuál de los dos falló
  const okPw = await checkPassword(pw, ADMIN_PASSWORD_HASH!);
  const ok = okPw && same(user.trim().toLowerCase(), ADMIN_USER!.trim().toLowerCase());
  if (!ok) {
    const f = fails.get(ip) ?? { n: 0, until: 0 };
    f.n++;
    if (f.n >= 5) Object.assign(f, { n: 0, until: Date.now() + 10 * 60_000 });
    fails.set(ip, f);
    await new Promise((r) => setTimeout(r, 400));
    return false;
  }
  fails.delete(ip);
  const exp = Date.now() + DAYS * 86_400_000;
  ctx.cookies.set(COOKIE, `${exp}.${sign(`admin.${exp}`)}`, {
    httpOnly: true,
    secure: !import.meta.env.DEV,
    sameSite: 'strict',
    path: '/',
    maxAge: DAYS * 86_400,
  });
  return true;
}

export const logout = (cookies: AstroCookies) => cookies.delete(COOKIE, { path: '/' });

export function isAdmin(cookies: AstroCookies) {
  if (!authReady()) return false;
  const [exp, sig] = (cookies.get(COOKIE)?.value ?? '').split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return same(sig, sign(`admin.${exp}`));
}

/** Cambios solo desde el propio sitio (evita que otra página envíe órdenes con la cookie) */
export const sameOrigin = (req: Request) => {
  const origin = req.headers.get('origin');
  return !!origin && origin === new URL(req.url).origin;
};
