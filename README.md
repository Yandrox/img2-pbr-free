# img2pbr

PWA profesional para generar mapas PBR a partir de una sola imagen, pensada para artistas 3D. Funciona **100% offline**: todo el procesamiento ocurre en el navegador, sin subir archivos a servidores.

## Qué genera

A partir de una imagen fuente, la app produce:

- **Albedo / Base Color**: imagen base limpia.
- **Normal**: mapa de normales generado desde el campo de altura (Sobel).
- **Roughness**: rugosidad derivada de luminancia, con contraste, brillo e inversión.
- **Ambient Occlusion (AO)**: aproximación local basada en altura.
- **Height / Displacement**: mapa de altura en escala de grises.
- **Metallic**: máscara metálica heurística conservadora (ajustable por umbral).

## Uso

1. Abre la app y sube una imagen (arrastra o haz clic).
2. Ajusta los controles según el material.
3. Pulsa **Generar mapas PBR**.
4. Descarga mapas individuales en PNG o todo en un `.zip`.

## Características

- 100% offline, sin CDNs ni dependencias externas.
- PWA instalable (manifest + service worker).
- Procesamiento local con Canvas/ImageData.
- Exportación PNG por mapa y ZIP con todos los mapas.
- Interfaz oscura, responsive y orientada a flujo de trabajo.

## Desarrollo local

Es un proyecto estático. Puedes servirlo con cualquier servidor local, por ejemplo:

```bash
python3 -m http.server 8080
```

Luego abre `http://localhost:8080`.

## Deploy en GitHub Pages

El repositorio incluye un workflow en `.github/workflows/deploy-pages.yml` que publica el sitio desde la rama `main`.

1. En GitHub, ve a **Settings → Pages**.
2. En **Build and deployment**, selecciona **GitHub Actions**.
3. Haz push a `main` y el workflow desplegará automáticamente.

## Notas para artistas 3D

- **Normal Y**: activa "Invertir Y" si tu motor usa convención DirectX.
- **Roughness**: por defecto se invierte respecto a luminancia (zonas claras suelen ser menos rugosas); ajústalo según tu material.
- **Metallic**: es una heurística; para materiales dieléctricos suele quedarse negro. Ajusta el umbral si tu fuente lo requiere.
- Los mapas generados son un punto de partida; revisa y retoca en tu herramienta habitual cuando busques realismo físico preciso.

## Licencia

MIT. Ver [LICENSE](./LICENSE).
