import type { APIRoute } from 'astro';
import { logout, sameOrigin } from '../../../lib/auth';

export const prerender = false;

export const POST: APIRoute = async (ctx) => {
  if (!sameOrigin(ctx.request)) return new Response('Origen no permitido', { status: 403 });
  logout(ctx.cookies);
  return ctx.redirect('/admin/login', 303);
};
