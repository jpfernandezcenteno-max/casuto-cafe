# Casuto · Smart Cafeteria · Carta digital

Astro + Tailwind CSS v4 + GSAP (ScrollTrigger, SplitText) + Three.js (vaso 3D del hero, cargado en diferido).

Marca (brandbook): Flat Dark Blue `#2D5A7B`, Iris Brown `#E8A87C`, English Cream `#FFF8F0`.
Tipografías: Space Grotesk (títulos) y Jost (textos).

## Comandos
- `npm run dev`: desarrollo en http://localhost:4321
- `npm run build`: genera `dist/` (Netlify, Vercel, GitHub Pages…)
- `npm run preview`: previsualiza el build

## Dónde editar
- `src/config.ts`: WhatsApp, distritos y delivery, medios de pago, dirección, horario
- `src/data/menu.ts`: carta. Cada producto tiene `price` base y `groups` opcionales
  (caliente/frío, tamaño, sabor…). Cada opción puede sumar `delta` y tener su propia `img`
- `src/scripts/logo.ts`: monograma (reemplazar por los paths del SVG oficial)
- `src/scripts/cup3d.ts`: vaso 3D (colores del café, espuma, granos, gotas, logo)
- `src/scripts/cart-ui.ts`: carrito y mensaje de WhatsApp
- `src/scripts/motion.ts`: animaciones GSAP (respeta `prefers-reduced-motion`)
