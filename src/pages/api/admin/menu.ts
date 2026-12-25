import type { APIRoute } from 'astro';
import { isAdmin, sameOrigin } from '../../../lib/auth';
import { getMenu, saveMenu, StoreError } from '../../../lib/menu-store';

export const prerender = false;

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export const GET: APIRoute = async ({ cookies }) => {
  if (!isAdmin(cookies)) return json({ error: 'Sesión vencida: vuelve a ingresar.' }, 401);
  return json({ menu: await getMenu({ fresh: true }) });
};

// Guarda la carta completa (es pequeña: así el orden y los cambios quedan siempre consistentes)
export const PUT: APIRoute = async ({ cookies, request }) => {
  if (!isAdmin(cookies)) return json({ error: 'Sesión vencida: vuelve a ingresar.' }, 401);
  if (!sameOrigin(request)) return json({ error: 'Origen no permitido.' }, 403);
  try {
    const body = await request.json();
    return json({ menu: await saveMenu(body?.menu) });
  } catch (e) {
    if (e instanceof StoreError) return json({ error: e.message }, e.status);
    console.error('[casuto] guardar carta', e);
    return json({ error: 'No se pudo guardar. Intenta de nuevo en un momento.' }, 500);
  }
};
