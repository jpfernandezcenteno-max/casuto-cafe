import type { APIRoute } from 'astro';
import { isAdmin, sameOrigin } from '../../../lib/auth';
import { saveImage, StoreError } from '../../../lib/menu-store';

export const prerender = false;

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export const POST: APIRoute = async ({ cookies, request }) => {
  if (!isAdmin(cookies)) return json({ error: 'Sesión vencida: vuelve a ingresar.' }, 401);
  if (!sameOrigin(request)) return json({ error: 'Origen no permitido.' }, 403);
  try {
    const file = (await request.formData()).get('file');
    if (!(file instanceof File)) return json({ error: 'No llegó ninguna foto.' }, 400);
    return json({ url: await saveImage(file) });
  } catch (e) {
    if (e instanceof StoreError) return json({ error: e.message }, e.status);
    console.error('[casuto] subir foto', e);
    return json({ error: 'No se pudo subir la foto.' }, 500);
  }
};
