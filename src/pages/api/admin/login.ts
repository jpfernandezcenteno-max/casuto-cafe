import type { APIRoute } from 'astro';
import { lockedFor, login, sameOrigin } from '../../../lib/auth';

export const prerender = false;

export const POST: APIRoute = async (ctx) => {
  if (!sameOrigin(ctx.request)) return new Response('Origen no permitido', { status: 403 });
  const form = await ctx.request.formData();
  const ok = await login(ctx, String(form.get('user') ?? ''), String(form.get('password') ?? ''));
  if (ok) return ctx.redirect('/admin', 303);
  const wait = lockedFor(ctx.clientAddress ?? 'desconocida');
  return ctx.redirect(`/admin/login?error=${wait ? 'bloqueado' : 'datos'}`, 303);
};
