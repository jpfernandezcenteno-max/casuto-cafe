# Admin de la carta · Casuto

Panel en **`/admin`** (por ejemplo `https://casutocafe.com/admin`) para:

- buscar productos y marcarlos **Agotado** o **Disponible** según el stock;
- marcar o quitar **★ Favorito**;
- **crear, editar y eliminar** productos: foto, nombre, descripción, precio, tamaño, categoría,
  opciones (caliente/helado, leche, endulzante) y opciones extra (sabores, rellenos, bebida del combo…).

Los cambios se ven en la carta en unos **10 segundos**. Un solo usuario administrador.

---

## Activarlo (una sola vez)

Mientras no se haga esto, la carta se ve normal (la que está en `src/data/menu.ts`) y el admin no deja ingresar.

### 1. Base de datos (Supabase, plan gratuito)

1. Crear una cuenta en <https://supabase.com> y un proyecto nuevo (región: *South America (São Paulo)*).
2. Ir a **SQL Editor**, pegar el contenido de [`supabase/schema.sql`](supabase/schema.sql) y darle **Run**.
3. Ir a **Project Settings → API Keys** y copiar:
   - la **URL del proyecto** (`https://xxxx.supabase.co`) → `SUPABASE_URL`
   - la **clave secreta** (`sb_secret_…`, o la antigua `service_role`) → `SUPABASE_SERVICE_KEY`

> La clave secreta da acceso total a la base: solo va en el hosting, nunca en el código ni por chat.

### 2. Usuario y contraseña del admin

En esta carpeta, con una contraseña de al menos 10 caracteres:

```bash
npm run clave -- "la-contraseña-que-elijan"
```

Imprime `ADMIN_PASSWORD_HASH` y `SESSION_SECRET`. La contraseña en sí no se guarda en ningún lado.

### 3. Variables en el hosting (Vercel → Project → Settings → Environment Variables)

| Variable | Valor |
| --- | --- |
| `SUPABASE_URL` | URL del paso 1 |
| `SUPABASE_SERVICE_KEY` | clave secreta del paso 1 |
| `ADMIN_USER` | el usuario (por ejemplo `casuto`) |
| `ADMIN_PASSWORD_HASH` | lo que imprimió `npm run clave` |
| `SESSION_SECRET` | lo que imprimió `npm run clave` |

Guardar y hacer **Redeploy**. La primera vez que se guarde algo desde el admin, la carta actual queda copiada en la base.

### 4. Dominio `casutocafe.com`

En Vercel → Project → Settings → **Domains** → agregar `casutocafe.com` y `www.casutocafe.com`,
y copiar en el panel del registrador del dominio los registros DNS que indique Vercel.

---

## Cambiar la contraseña

Repetir el paso 2, reemplazar `ADMIN_PASSWORD_HASH` y `SESSION_SECRET` en el hosting y hacer Redeploy
(cambiar `SESSION_SECRET` cierra todas las sesiones abiertas).

## Seguridad

- Contraseña guardada solo como hash (scrypt); sesión en cookie firmada, `HttpOnly`, válida 7 días.
- Tras 5 intentos fallidos, 10 minutos de espera.
- Solo se aceptan cambios enviados desde el propio sitio; la carta se valida en el servidor antes de guardarse.
- La tabla de Supabase no es accesible desde el navegador (RLS sin políticas): solo el servidor la lee y escribe.

## En local

`npm run dev` funciona sin Supabase: guarda la carta en `.data/menu.json` y las fotos en `public/uploads/`
(ambos ignorados por git). Para entrar, crear un `.env` con `ADMIN_USER`, `ADMIN_PASSWORD_HASH` y `SESSION_SECRET`.

> En Windows, `npm run build` falla si la ruta de la carpeta tiene tildes (por ejemplo "Cafetería"):
> es un problema del empaquetado local, no del sitio. Vercel compila en su propio servidor y no le afecta.
