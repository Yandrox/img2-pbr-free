export const I18N = {
  es: {
    brandSub: 'Generador de texturas PBR',
    statusReady: 'Listo', statusBusy: 'Generando mapas…', statusLoaded: 'Imagen cargada',
    statusPacked: 'ZIP descargado', statusError: 'Error', statusInvalid: 'Archivo no válido',
    install: 'Instalar', source: 'Fuente', noImage: 'Sin imagen', loadImage: 'Cargar imagen',
    dropDesc: 'Arrastra un archivo o haz clic para seleccionar. PNG, JPG, WebP.',
    change: 'Cambiar', settings: 'Ajustes de generación', reset: 'Restablecer',
    normal: 'Normal', roughness: 'Roughness', ao: 'Ambient Occlusion', height: 'Height / Displacement', metallic: 'Metallic', output: 'Salida',
    strength: 'Intensidad', preBlur: 'Suavizado previo', invertY: 'Invertir eje Y (DirectX)', invertX: 'Invertir eje X',
    contrast: 'Contraste', brightness: 'Brillo', gamma: 'Gamma', invert: 'Invertir',
    radius: 'Radio', blur: 'Suavizado', threshold: 'Umbral', softness: 'Suavidad', maxSize: 'Tamaño máximo',
    generate: 'Generar mapas', downloadZip: 'Descargar ZIP', generatedMaps: 'Mapas generados',
    outputHint: 'Carga una imagen y genera los mapas PBR.', view3d: 'Vista 3D', downloadPng: 'Descargar PNG',
    view3dTitle: 'Vista previa 3D', view3dSub: 'Motor PBR local. Arrastra para rotar, rueda/pellizco para zoom.',
    model: 'Modelo', sphere: 'Esfera', cube: 'Cubo', plane: 'Plano', lightIntensity: 'Intensidad luz',
    exposure: 'Exposición', normalScale: 'Escala normal', aoStrength: 'Fuerza AO', displacement: 'Displacement',
    environment: 'Entorno', autoRotate: 'Rotación auto', helpTitle: 'Ayuda', helpSub: 'Guía rápida de mapas PBR y controles.',
    themeToLight: 'Cambiar a tema claro', themeToDark: 'Cambiar a tema oscuro', help: 'Ayuda',
    preview: 'Vista previa', download: 'Descargar PNG', notGenerated: 'Sin generar', close: 'Cerrar',
    generatedIn: 'Generado en', mapsGenerated: 'mapas generados', packing: 'Empaquetando ZIP…',
    loadError: 'No se pudo cargar la imagen', generateError: 'Error al generar', zipError: 'Error al crear ZIP',
    original: 'Original',
    mapDesc: {
      albedo: 'Color base difuso', normal: 'Tangent space normal map', roughness: 'Microsuperficie',
      ao: 'Oclusión ambiental', height: 'Relieve / desplazamiento', metallic: 'Máscara metálica'
    },
    mapNames: {
      albedo: 'Albedo / Base Color', normal: 'Normal', roughness: 'Roughness',
      ao: 'Ambient Occlusion', height: 'Height / Displacement', metallic: 'Metallic'
    },
    helpHtml: `
      <div class="help-section"><h4>Qué hace img2pbr</h4><p>Convierte una imagen en un conjunto de mapas PBR para usar en motores 3D (Blender, Unreal, Unity, Godot, etc.). Todo el procesamiento ocurre localmente en tu navegador.</p></div>
      <div class="help-section"><h4>Mapas</h4>
        <ul>
          <li><strong>Albedo</strong>: color base sin iluminación. Evita sombras fuertes incrustadas cuando sea posible.</li>
          <li><strong>Normal</strong>: simula detalle de superficie por dirección de normales; se genera desde el mapa de altura.</li>
          <li><strong>Roughness</strong>: controla qué tan difusa o pulida es la superficie. Más blanco = más rugoso.</li>
          <li><strong>Ambient Occlusion (AO)</strong>: oscurece cavidades y zonas ocluidas.</li>
          <li><strong>Height / Displacement</strong>: relieve; útil para parallax/displacement.</li>
          <li><strong>Metallic</strong>: define si el material es dieléctrico (0) o metálico (1). Se estima por heurística desde la imagen; ajústalo con umbral/suavidad.</li>
        </ul>
      </div>
      <div class="help-section"><h4>Controles importantes</h4>
        <ul>
          <li><strong>Normal: Intensidad/Suavizado</strong>: más intensidad = relieve más marcado; suavizado reduce ruido.</li>
          <li><strong>Invertir Y</strong>: activa si tu motor usa normales DirectX.</li>
          <li><strong>Roughness/Height: Contraste, Brillo, Gamma</strong>: ajustan la respuesta tonal del mapa.</li>
          <li><strong>Metallic: Umbral/Suavidad</strong>: sube el umbral si todo sale metálico; bájalo si no detecta metal. La detección desde una sola foto es aproximada.</li>
          <li><strong>Tamaño máximo</strong>: reduce resolución para acelerar o limitar memoria.</li>
        </ul>
      </div>
      <div class="help-section"><h4>Vista 3D</h4><p>Previsualiza los mapas en una esfera, cubo o plano con iluminación PBR local. Usa rotación, luz, exposición, escala de normales y displacement para validar el material.</p></div>
      <div class="help-section"><h4>Privacidad</h4><p>Las imágenes no se suben a ningún servidor. La app funciona offline tras la primera carga.</p></div>
    `
  },
  en: {
    brandSub: 'PBR Texture Generator',
    statusReady: 'Ready', statusBusy: 'Generating maps…', statusLoaded: 'Image loaded',
    statusPacked: 'ZIP downloaded', statusError: 'Error', statusInvalid: 'Invalid file',
    install: 'Install', source: 'Source', noImage: 'No image', loadImage: 'Load image',
    dropDesc: 'Drag a file here or click to select. PNG, JPG, WebP.',
    change: 'Change', settings: 'Generation settings', reset: 'Reset',
    normal: 'Normal', roughness: 'Roughness', ao: 'Ambient Occlusion', height: 'Height / Displacement', metallic: 'Metallic', output: 'Output',
    strength: 'Strength', preBlur: 'Pre-blur', invertY: 'Invert Y axis (DirectX)', invertX: 'Invert X axis',
    contrast: 'Contrast', brightness: 'Brightness', gamma: 'Gamma', invert: 'Invert',
    radius: 'Radius', blur: 'Blur', threshold: 'Threshold', softness: 'Softness', maxSize: 'Max size',
    generate: 'Generate maps', downloadZip: 'Download ZIP', generatedMaps: 'Generated maps',
    outputHint: 'Load an image and generate PBR maps.', view3d: '3D Preview', downloadPng: 'Download PNG',
    view3dTitle: '3D Preview', view3dSub: 'Local PBR engine. Drag to rotate, wheel/pinch to zoom.',
    model: 'Model', sphere: 'Sphere', cube: 'Cube', plane: 'Plane', lightIntensity: 'Light intensity',
    exposure: 'Exposure', normalScale: 'Normal scale', aoStrength: 'AO strength', displacement: 'Displacement',
    environment: 'Environment', autoRotate: 'Auto rotate', helpTitle: 'Help', helpSub: 'Quick guide to PBR maps and controls.',
    themeToLight: 'Switch to light theme', themeToDark: 'Switch to dark theme', help: 'Help',
    preview: 'Preview', download: 'Download PNG', notGenerated: 'Not generated', close: 'Close',
    generatedIn: 'Generated in', mapsGenerated: 'maps generated', packing: 'Packing ZIP…',
    loadError: 'Could not load image', generateError: 'Generation error', zipError: 'ZIP creation error',
    original: 'Original',
    mapDesc: {
      albedo: 'Diffuse base color', normal: 'Tangent space normal map', roughness: 'Microsurface',
      ao: 'Ambient occlusion', height: 'Relief / displacement', metallic: 'Metallic mask'
    },
    mapNames: {
      albedo: 'Albedo / Base Color', normal: 'Normal', roughness: 'Roughness',
      ao: 'Ambient Occlusion', height: 'Height / Displacement', metallic: 'Metallic'
    },
    helpHtml: `
      <div class="help-section"><h4>What img2pbr does</h4><p>Converts an image into a set of PBR maps for 3D engines (Blender, Unreal, Unity, Godot, etc.). All processing happens locally in your browser.</p></div>
      <div class="help-section"><h4>Maps</h4>
        <ul>
          <li><strong>Albedo</strong>: base color without lighting. Avoid baked strong shadows when possible.</li>
          <li><strong>Normal</strong>: simulates surface detail through normal directions; generated from the height map.</li>
          <li><strong>Roughness</strong>: controls how diffuse or glossy a surface is. Whiter = rougher.</li>
          <li><strong>Ambient Occlusion (AO)</strong>: darkens cavities and occluded areas.</li>
          <li><strong>Height / Displacement</strong>: relief; useful for parallax/displacement.</li>
          <li><strong>Metallic</strong>: defines whether material is dielectric (0) or metallic (1). Estimated heuristically from the image; adjust with threshold/softness.</li>
        </ul>
      </div>
      <div class="help-section"><h4>Important controls</h4>
        <ul>
          <li><strong>Normal: Strength/Pre-blur</strong>: higher strength = stronger relief; blur reduces noise.</li>
          <li><strong>Invert Y</strong>: enable if your engine uses DirectX normals.</li>
          <li><strong>Roughness/Height: Contrast, Brightness, Gamma</strong>: adjust tonal response.</li>
          <li><strong>Metallic: Threshold/Softness</strong>: raise threshold if everything becomes metallic; lower it if metal is missed. Single-image detection is approximate.</li>
          <li><strong>Max size</strong>: downscale to speed up processing or reduce memory.</li>
        </ul>
      </div>
      <div class="help-section"><h4>3D Preview</h4><p>Preview maps on a sphere, cube, or plane with local PBR lighting. Use rotation, light, exposure, normal scale, and displacement to validate the material.</p></div>
      <div class="help-section"><h4>Privacy</h4><p>Images are never uploaded to any server. The app works offline after first load.</p></div>
    `
  }
};

export function getLang() {
  const saved = localStorage.getItem('img2pbr_lang');
  if (saved && I18N[saved]) return saved;
  return navigator.language?.startsWith('en') ? 'en' : 'es';
}
export function setLang(lang) { localStorage.setItem('img2pbr_lang', lang); }
export function t(lang, key) { return I18N[lang]?.[key] ?? I18N.es[key] ?? key; }
