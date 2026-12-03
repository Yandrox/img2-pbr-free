# img2pbr

**img2pbr** es una PWA profesional, offline y bilingüe (ES/EN) para generar mapas PBR a partir de una sola imagen. Está orientada a artistas 3D que necesitan un flujo rápido, controlable y local.

**Demo / PWA:** https://yandrox.github.io/img2-pbr-free/  

**Descarga APK (Android):** https://github.com/Yandrox/img2-pbr-free/releases/latest/download/img2pbr.apk  

La APK disponible en Releases tiene el mismo contenido de este repositorio y fue compilada por mí usando WebToApp.

## Novedades implementadas

- Diseño profesional con **tema claro/oscuro**.
- Interfaz **bilingüe ES/EN**.
- **Sección de ayuda** integrada en la app (qué es cada mapa y cómo ajustar controles).
- **Vista previa ampliada** por mapa.
- **Visor 3D local** (WebGL, sin dependencias) con esfera/cubo/plano, iluminación y controles de material.
- Generación PBR más realista para **Roughness, Metallic y Height** desde una sola imagen (heurísticas mejoradas + controles manuales).

## Mapas generados

| Mapa | Uso | Controles |
|---|---|---|
| **Albedo** | Color base difuso | Tamaño de salida |
| **Normal** | Detalle de superficie en tangent space | Intensidad, pre-blur, invertir X/Y |
| **Roughness** | Difuso vs. pulido (microsuperficie) | Contraste, brillo, gamma, invertir |
| **Ambient Occlusion** | Oscurece cavidades | Intensidad, radio, contraste |
| **Height / Displacement** | Relieve para parallax/displacement | Contraste, brillo, suavizado, invertir |
| **Metallic** | Máscara dieléctrico/metálico | Umbral, suavidad, invertir |

## Cómo se estiman Roughness / Metallic / Height

Al trabajar desde una sola imagen, no existe verdad física perfecta; la app usa heurísticas controlables:

- **Height**: luminancia + preservación de detalle local (base suavizada + detalle de alta frecuencia), con normalización y ajustes tonales.
- **Roughness**: combina luminancia invertida, varianza local (microdetalle) y pistas de saturación/luminancia; luego aplica contraste/brillo/gamma.
- **Metallic**: estima probabilidad metálica usando brillo, saturación, varianza local y croma; aplica umbral/suavidad/smoothstep para una máscara editable.

Esto entrega un punto de partida realista y ajustable, sin sacrificar el control manual del artista.

## Vista 3D

El visor 3D está integrado en el propio repo (`js/viewer3d.js`), sin librerías externas:

- Primitivas: esfera, cubo, plano.
- Iluminación PBR simplificada (GGX).
- Controles: intensidad de luz, exposición, escala de normal, fuerza AO, displacement, entorno, rotación auto.
- Interacción: arrastrar para rotar, rueda/pellizco para zoom.

## Privacidad y offline

- 100% local: las imágenes no salen del dispositivo.
- Sin CDNs ni dependencias externas.
- PWA instalable con service worker.

## Uso

1. Abre https://yandrox.github.io/img2-pbr-free/
2. Carga una imagen.
3. Ajusta parámetros.
4. Genera mapas.
5. Previsualiza (2D/3D) y descarga PNG o ZIP.

## Desarrollo local

```bash
git clone https://github.com/Yandrox/img2-pbr-free.git
cd img2-pbr-free
python3 -m http.server 8080
# http://localhost:8080
```

## Estructura

```text
.
├── assets/icons/          # Iconos PWA
├── css/styles.css         # Estilos (tema claro/oscuro)
├── js/
│   ├── app.js             # UI, estado, i18n, eventos, export
│   ├── i18n.js            # Traducciones ES/EN y ayuda
│   ├── icons.js           # Iconos SVG locales
│   ├── pbr.js             # Generación de mapas PBR
│   ├── viewer3d.js        # Visor 3D WebGL local
│   └── zip.js             # ZIP local
├── index.html
├── manifest.webmanifest
├── sw.js
└── README.md
```

## Licencia

[MIT](./LICENSE)
