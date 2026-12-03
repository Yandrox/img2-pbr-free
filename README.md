# img2pbr

**img2pbr** es una PWA profesional y offline para generar mapas PBR a partir de una sola imagen. Está diseñada para artistas 3D que necesitan un punto de partida rápido y controlable para texturas.

**Demo / PWA:** https://yandrox.github.io/img2-pbr-free/

---

## Características

- **100% offline**: procesamiento local en el navegador, sin subir imágenes a servidores.
- **Sin dependencias externas**: sin CDNs, sin librerías remotas, sin servicios de terceros.
- **PWA instalable**: manifest + service worker, funciona como app.
- **Control granular** por mapa: intensidad, contraste, brillo, gamma, suavizado, inversión y umbrales.
- **Vista previa por mapa**: inspección ampliada de cada salida antes de descargar.
- **Vista previa 3D local**: motor WebGL integrado en el repositorio para previsualizar el material sobre esfera, cubo o plano.
- **Exportación**: PNG individual por mapa o ZIP con todos los mapas.
- **Redimensionado de salida**: conserva original o limita a 4096/2048/1024/512 px.

## Mapas generados

| Mapa | Descripción | Controles principales |
|---|---|---|
| **Albedo / Base Color** | Copia base de la imagen fuente, alpha opaco. | Tamaño de salida |
| **Normal** | Normal map en tangent space generado desde height (Sobel). | Intensidad, suavizado previo, invertir X/Y |
| **Roughness** | Rugosidad derivada de luminancia con ajuste tonal. | Contraste, brillo, gamma, invertir |
| **Ambient Occlusion** | Aproximación AO basada en muestreo del height field. | Intensidad, radio, contraste |
| **Height / Displacement** | Mapa de altura en escala de grises. | Contraste, brillo, suavizado, invertir |
| **Metallic** | Máscara metálica heurística conservadora. | Umbral, suavidad, invertir |

> **Nota**: los mapas son una aproximación generada desde una sola imagen. Para materiales físicamente precisos, úsalos como base y retócalos en tu pipeline habitual (Substance, Blender, Photoshop, Krita, etc.).

## Vista previa 3D

La vista 3D usa un motor WebGL propio incluido en `js/viewer3d.js` (sin dependencias). Carga los mapas generados como texturas y permite ajustar:

- Modelo: esfera / cubo / plano
- Intensidad de luz
- Exposición
- Escala de normal
- Fuerza de AO
- Displacement (en plano)
- Rotación automática
- Nivel de entorno

Controles: arrastrar para rotar, rueda/pellizco para zoom.

## Uso

1. Abre la PWA: https://yandrox.github.io/img2-pbr-free/
2. Carga una imagen (arrastrar o seleccionar).
3. Ajusta los parámetros de generación.
4. Pulsa **Generar mapas**.
5. Inspecciona cada mapa con la vista previa o abre la **Vista 3D**.
6. Descarga PNGs individuales o el ZIP completo.

## Desarrollo local

Proyecto estático, sin build step.

```bash
# Clonar
git clone https://github.com/Yandrox/img2-pbr-free.git
cd img2-pbr-free

# Servir localmente
python3 -m http.server 8080
# Abrir http://localhost:8080
```

También funciona con cualquier servidor estático (`npx serve`, VS Code Live Server, etc.).

## Estructura del proyecto

```text
img2-pbr-free/
├── .github/workflows/
│   └── deploy-pages.yml      # Deploy automático a GitHub Pages
├── assets/
│   └── icons/                # Iconos PWA (SVG, PNG 192/512)
├── css/
│   └── styles.css            # UI profesional oscura
├── js/
│   ├── app.js                # Estado, UI, eventos, exportación
│   ├── icons.js              # Librería de iconos SVG local
│   ├── pbr.js                # Generación de mapas PBR (Canvas/ImageData)
│   ├── viewer3d.js           # Motor WebGL PBR local (sin deps)
│   └── zip.js                # Empaquetado ZIP store (sin deps)
├── index.html                # Aplicación principal
├── manifest.webmanifest      # Manifest PWA
├── sw.js                     # Service Worker (cache offline)
├── LICENSE                   # MIT
└── README.md
```

## Detalles técnicos

- **Normal map**: gradiente Sobel sobre el height field, con control de intensidad e inversión de ejes X/Y.
- **AO**: muestreo multi-anillo alrededor de cada píxel comparando diferencias de altura; aproximación rápida, no ray tracing.
- **Metallic**: heurística basada en luminancia y saturación (conservadora por defecto). Requiere ajuste manual para casos reales.
- **ZIP**: implementación store (sin compresión) para máxima compatibilidad y cero dependencias.
- **3D**: WebGL 1.0, PBR simplificado (GGX + Schlick Fresnel + Smith geometry), normal mapping por derivadas, environment approximation.

## Compatibilidad

- Navegadores modernos con Canvas, Blob, ES Modules y WebGL 1.0.
- Funciona en escritorio y móvil.
- La vista 3D requiere WebGL; el resto de la app funciona sin él.

## Despliegue en GitHub Pages

El repositorio incluye workflow de GitHub Actions (`.github/workflows/deploy-pages.yml`).

1. En **Settings → Pages**, selecciona **Source: GitHub Actions**.
2. Cada push a `main` despliega automáticamente.

## Licencia

[MIT](./LICENSE)
