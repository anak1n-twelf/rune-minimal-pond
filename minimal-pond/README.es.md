# Minimal Pond para OpenCode Rune

Un fondo de foto detrás de la ventana de OpenCode Rune, visto a través de cristal esmerilado. El
fondo se ve nítido en los huecos entre paneles. Bajo el chat, el panel lateral y el compositor se ve
desenfocado y atenuado. La barra lateral y la barra de título llevan un tinte más oscuro con la
imagen tenue. El texto y los iconos siguen nítidos.

Minimal Pond es un plugin nativo en JavaScript para OpenCode Rune.

![Fondo detrás de la ventana con el panel rápido abierto](docs/images/panel.jpg)

![Página de Ajustes de Minimal Pond](docs/images/settings.jpg)

## Qué es

Minimal Pond pone tu propia foto detrás de la ventana de Rune. Incluye el tema oscuro **Minimal
Pond**, un shader de ventana que pinta el fondo a través de las superficies de la app, un panel
rápido, una página de Ajustes y comandos que lo cambian todo en vivo.

Funciona por sí solo. Signal es opcional y ningún plugin necesita al otro.

## Inicio rápido

1. Instala el plugin (ver [Instalar](#instalar)) y aprueba la capacidad `shaders` cuando Rune la
   pida. Es una capacidad de alto impacto: Rune permite ejecutar shaders GPU propios con ella.
2. Abre **Ajustes › Apariencia**, elige el tema **Minimal Pond** y usa el esquema de color oscuro.
   Otros temas no se modifican nunca; el shader se queda apagado mientras haya otro tema o el
   esquema claro activo.
3. Pulsa el icono de foto de la parte superior derecha de la barra de título (o `Ctrl+Alt+Shift+M`), elige
   una imagen de la carpeta del proyecto activo y prueba los preajustes.
4. Recarga el plugin o la ventana si hace falta.

## Funciones

- **Selector de fondo.** Elige una imagen de la carpeta del proyecto activo (PNG, JPG, WEBP, GIF,
  hasta 32 MB). La ruta, el nombre y el tamaño se guardan en el store del plugin. La imagen llena la
  ventana, recortada para cubrir.
- **Fondos por proyecto.** Con un proyecto abierto, **Todos los proyectos / Este proyecto** sobre la
  vista previa le da su propia imagen o enlace. Ajustes lista los proyectos con fondo propio.
- **Enlace de imagen https.** Pega un enlace `https://` en la sección Fondo y pulsa Aplicar. Solo se
  aceptan enlaces `https://`. El host aplica un límite de 8 MB. Un archivo elegido tiene
  prioridad, y el enlace no se guarda como bytes.
- **Controles de transparencia, 0-100** («cuánto fondo se ve»):
  - **Barra lateral** — barra lateral, barra de título y huecos entre paneles. 0 los deja sólidos;
    100 muestra la foto nítida. Sus zonas claras se moderan aquí para que el texto se lea.
  - **Chat** — página del chat, sus tarjetas y el panel inferior. 0 sólido; 100 la foto esmerilada
    completa.
  - **Panel derecho** — el panel lateral de la sesión, aparte del chat.
  - **Páginas web** — fondo visible a través de las páginas web abiertas en el panel derecho. 0
    (por defecto) las deja sólidas, como las dibuja su sitio.
  - **Mensaje** — el cuadro de mensaje y sus propios desplegables, en modo oscuro.
- **Esmerilado** (0-100): lo esmerilado que se ve el cristal. Difumina la foto y le da un acabado
  satinado (velo, grano fino y un borde de luz). En 0, cristal transparente.
- **Oscurecer** (0-100): oscurece el fondo solo bajo los paneles, no en los huecos.
- **Luz en movimiento** (0-100, 60 por defecto): la luz del tema de Signal, pintada junto con el
  fondo, detrás del texto y las tarjetas de la página. Solo aparece con Signal en marcha.
- **Sección Logo**: recolorea el logo grande de bloques «opencode» de la pantalla de sesión nueva
  (cinco estilos de un clic, o diez colores rápidos con la paleta completa y el código tras «Más
  colores»; opacidad; fondo visto a través) y añade texto centrado encima (texto, tamaño, altura,
  color, opacidad, fondo a través, mayúsculas, grosor y espaciado). El estilo Original deja el logo
  igual.
- **Atenuar el fondo** (0-100 cada uno, 50 por defecto): cuánto se atenúa el fondo mientras hay una
  página de Ajustes abierta (esta página nunca se atenúa, para que veas los cambios) y detrás de
  un diálogo abierto. 0 no cambia nada; 100 deja la ventana sólida. Los menús, desplegables y
  diálogos se dibujan sobre el shader y son sólidos.
- **Preajustes:** Sutil, Equilibrado (por defecto), Cristal y Sólido (tabla abajo).
- **Interruptor**, y un aviso solo cuando algo impide ver el efecto (falta el tema, esquema claro,
  compilando, error, sin fondo).
- **Página de Ajustes** (Ajustes › Minimal Pond), **panel rápido** con pestañas Fondo, Cristal
  y Logo (`Ctrl+Alt+Shift+M` o la paleta de comandos) y **comandos**: mostrar panel
  `Ctrl+Alt+Shift+M`, activar efecto `Ctrl+Alt+Shift+E`, abrir ajustes.
- **Ayuda de tema y esquema.** Si el tema Minimal Pond está activo con esquema claro, un botón pasa
  el esquema a oscuro.
- **Interfaz en inglés y español.**

## Botón de la barra de título

Un icono pequeño de foto, sin color, en la parte superior derecha de la barra de título abre el panel
rápido. Tiene el mismo estilo neutro que los iconos propios de la barra de título de la app. Está
activado por defecto.

Para ocultarlo o mostrarlo, abre **Ajustes › Minimal Pond** y activa o desactiva **Mostrar botón en
la barra de título**. El atajo `Ctrl+Alt+Shift+M` funciona siempre, también con el botón oculto. La
paleta de comandos también puede abrir el panel rápido.

## Uso con Signal (opcional)

Signal es otro plugin para OpenCode Rune. Minimal Pond funciona sin él, y Signal no necesita
Minimal Pond.

Con **Signal 0.7.0 o posterior**, Minimal Pond añade un control, visible solo con Signal en marcha:

- **Luz en movimiento** pinta la luz de Signal junto con el fondo, detrás del texto y las tarjetas
  de la página. Sigue el interruptor **Página completa** de Signal.

Las tarjetas de Signal tienen además algo más de desenfoque que el cristal que las rodea, para que su texto se lea bien.

Signal describe cómo se dibuja su luz y entrega su imagen y sus colores; Pond los pinta. Pond no
sabe nada de los temas de Signal.

Las versiones antiguas de Signal como
0.6.0 no son compatibles: no hay enlace entre ellas.

## Instalar

```sh
opencode plugin add github:anak1n-twelf/rune-minimal-pond#main
```

Requiere OpenCode Rune con contrato de plugins **1.22**. Con `#main`, OpenCode Desktop busca actualizaciones al
arrancar y cada 24 horas, las instala y recarga el plugin. En el primer arranque, aprueba la capacidad `shaders`
cuando Rune la pida. El paquete lleva `minimal-pond/plugin.toml`, los módulos (el shader WGSL está en
`minimal-pond/shader.js`), los dos idiomas y las imágenes del manual.

Antes quita cualquier copia del zip o manual: `%APPDATA%\rune-opencode\plugins\minimal-pond` (o la carpeta que pasas
a `--plugin-dir`). Si están las dos, OpenCode carga la copia local sin dar ningún error, y el
paquete y sus actualizaciones no se usan hasta que quites esa copia. Quita el paquete con
`opencode plugin remove github:anak1n-twelf/rune-minimal-pond#main`.

### Instalación manual (zip)

1. Descarga `minimal-pond-*.zip` y su archivo `minimal-pond-*.zip.sha256` de la
   [última versión](https://github.com/anak1n-twelf/rune-minimal-pond/releases/latest), y comprueba el SHA-256 con el
   resumen del archivo `.sha256`. Extrae el zip en la carpeta de plugins de Rune (Windows:
   `%APPDATA%\rune-opencode\plugins`). El zip ya contiene la carpeta `minimal-pond`, así que te queda
   `plugins\minimal-pond\plugin.toml`.
2. Reinicia Rune. Al primer arranque pide permiso para las capacidades declaradas en `plugin.toml`. Minimal Pond solo
   pide `shaders`. Apruébala.
3. Sigue el [Inicio rápido](#inicio-rápido).

También puedes arrancar Rune con `--plugin-dir` apuntando a la carpeta que contiene `minimal-pond`. No uses las dos
formas a la vez: el plugin se cargaría dos veces.

Para desactivar el plugin sin desinstalarlo, usa el interruptor de **Ajustes › Extensiones › Plugins**. **Recargar**,
en la misma página, lo vuelve a cargar tras un fallo.

## Actualizar

Con `#main`, OpenCode busca actualizaciones al arrancar y cada 24 horas, instala un commit más nuevo y recarga el
plugin. Sin `#main`, ejecuta `opencode plugin update`. Quita el paquete con
`opencode plugin remove github:anak1n-twelf/rune-minimal-pond#main`. Tus preferencias, las rutas de los fondos por
proyecto y las copias guardadas de tus fondos viven en los stores del plugin de Rune, fuera de la carpeta del paquete,
así que las actualizaciones las conservan.

`dev/update.ps1` es el actualizador solo para instalaciones por zip: rechaza un paquete instalado y un cruce
(junction). Para una instalación por zip, sustituye la carpeta `minimal-pond` por la de la versión nueva y reinicia
Rune, o ejecútalo desde una copia del [repositorio](https://github.com/anak1n-twelf/rune-minimal-pond):

```powershell
powershell -ExecutionPolicy Bypass -File dev/update.ps1 -Check
powershell -ExecutionPolicy Bypass -File dev/update.ps1
```

Descarga el zip de la última versión, hace una copia de seguridad de la carpeta instalada y la sustituye.

## Desinstalar

Cierra Rune y borra la carpeta `minimal-pond`. El store del plugin no se toca; para borrar también
los datos guardados, consulta [Privacidad](#privacidad).

## Compatibilidad

| Versión | Qué carga | Notas |
| --- | --- | --- |
| OpenCode Rune (contrato 1.22) y posterior | `init.js` y los módulos `.js` | Contrato de plugin 1.22; el runtime es JavaScript (Psychoscript, CommonJS) |

Probado en Windows. Nada en él es exclusivo de un sistema, pero macOS y Linux están sin probar. El efecto esmerilado necesita una versión de Rune que
ofrezca el servicio `Shaders` y la capacidad `shaders`. Sin ello el plugin carga igualmente el tema
y sus controles, y muestra el mensaje de la cadena de idioma `status.unsupported`: "Esta versión de
Rune no ofrece el servicio Shaders (hace falta el contrato 1.22 o posterior)".

## Cómo funciona

Rune no tiene un hueco de «fondo detrás de la app»: la ventana es opaca. Por eso Minimal Pond usa el
shader de ventana del host (`Shaders.SetWindowShader("window")`, WGSL) más un tema de color propio
(`AddTheme`):

1. **Tokens casi negros únicos.** El tema oscuro del plugin, **Minimal Pond**, sustituye seis tokens
   de fondo por colores casi negros únicos:

   | Token | Color | Superficies que lo usan en Rune |
   | --- | --- | --- |
   | `background-bg-deep` | `#07080b` | barra lateral, barra de título (con botones de ventana), suelo de la ventana y huecos entre paneles |
   | `background-bg-base` | `#0e1014` | marco de la página del chat, tarjetas del panel lateral / panel inferior, página de Ajustes |
   | `background-bg-layer-01` | `#17191f` | compositor (modo oscuro) y desplegables del compositor |
   | `background-bg-layer-02` | `#20232b` | tarjetas elevadas, burbuja del usuario |
   | `background-bg-layer-03` | `#2a2e38` | tarjetas anidadas |
   | `background-bg-layer-04` | `#343946` | tarjetas anidadas más profundas |

   Todo lo demás (texto, bordes, acentos, iconos) se hereda del tema por defecto de OpenCode. El
   esquema claro no se toca y el shader se queda apagado ahí.

2. **Shader de ventana.** El shader lee la ventana dibujada con `rune_sample_srgb` y el fondo de
   `t_tex0` (cargado del proyecto y ajustado con `fill` = cubrir). Clasifica cada píxel: los
   pintados con uno de los seis tokens pertenecen a una superficie; el resto (texto, iconos, tintes
   de hover, tarjetas de colores propios) es contenido, y hasta 32 muestras de sonda por píxel
   fuera de las zonas planas votan la superficie que hay debajo. El contenido conserva su color y
   el fondo se suma con una **mezcla screen**
   (`salida = contenido + (1 - contenido) * fondo * fuerza`), así la imagen se ve a través de las
   superficies oscuras mientras el texto y los iconos claros siguen legibles.

   - Barra lateral, barra de título y huecos (`bg-deep`): fondo nítido, tinte casi negro.
   - Chat, panel lateral, panel inferior y tarjetas (`bg-base`, capas 02-04): el fondo desenfocado
     (gaussiano de 16 tomas sobre una copia pequeña de la foto, con velo, grano y borde de cristal,
     control `Esmerilado`, 0-100 para un radio de 0-40 pt) atenuado por el control `Oscurecer`.
   - Compositor y sus desplegables (`layer-01`): el mismo fondo desenfocado y atenuado con la
     fuerza del compositor.

3. **Actualización en vivo.** Al arrastrar un control se llama a `Shaders.SetUniforms` sobre el
   bloque de 64 floats vivo: fuerzas, esmerilado, atenuado y el interruptor cambian sin reconstruir
   vistas. El shader se compila de forma asíncrona (`Shaders.Status`): un shader sustituto pequeño
   pinta el fondo, el logo y las tarjetas esmeriladas mientras el completo se compila detrás. El
   texto dentro de la capa del shader se dibuja en una textura fuera de pantalla a resolución
   completa y se muestrea 1:1 en el centro de cada téxel, así que sigue nítido.

La textura del fondo se reduce como mucho a 1600 px en el lado mayor y nunca sale de la máquina. Se
elige dentro de un proyecto. La primera vez que ese proyecto está abierto, el plugin guarda una
copia (hasta 12 MB) en su propio almacén, así que el fondo se ve al arrancar, en una sesión nueva
sin proyecto y en cualquier otro proyecto.

## Límites

- **Hace falta `Shaders`.** En una versión de Rune sin el servicio `Shaders`, el plugin carga pero
  muestra el mensaje de `status.unsupported`.
- **Solo imágenes del proyecto.** Rune no da a los plugins acceso a archivos locales arbitrarios,
  así que el fondo se elige de la carpeta del proyecto activo. El plugin no pide `process`.
- **Copias de hasta 12 MB cada una.** El plugin guarda una copia de cada fondo de archivo (el
  predeterminado y el de cada proyecto) cuando su proyecto ha estado abierto, y la usa en todos los
  proyectos. Las imágenes de más de 12 MB no se copian: solo se ven con su proyecto abierto.
- **Enlaces https.** El host aplica un límite de 8 MB. Un enlace se vuelve a cargar en cada inicio,
  no se guarda como bytes, necesita conexión de red y no se contacta mientras el efecto está
  apagado.
- **Algunas superficies no pueden tener controles separados.** Rune pinta varias superficies con el
  mismo token de tema y el shader distingue superficies por color, no por máscaras de rectángulos.
  El panel derecho comparte `bg-base` con el chat y se distingue por su ancho. Las tarjetas
  anidadas siguen el control Chat.
  Los menús, desplegables, diálogos y avisos se dibujan sobre el shader y quedan sólidos.

- **Coste GPU.** Mientras la ventana se repinta, cada píxel muestrea la ventana entre 18 y 34 veces, y las
  zonas desenfocadas hacen 16 tomas del fondo (52 con un Esmerilado bajo, como en Sutil, donde se
  mezclan dos copias de la foto). Una ventana estática queda inactiva.
- **Las fuentes y los iconos son los del host.** Solo Inter y OpenMono; solo nombres oficiales de
  icono (`photo`, `close`, `link`, `trash`, `settings-gear`); solo tokens semánticos de color.
- **Una línea de diagnóstico** se registra por ventana al arrancar («minimal-pond: window shader
  ready», o «failed» / «unavailable» con el motivo). Los menús avisan cuando el efecto no puede
  funcionar.

### Preajustes

| Preajuste | Barra lateral y título | Chat, panel inferior y derecho | Compositor | Esmerilado |
| --- | --- | --- | --- | --- |
| Sutil | 40 | 10 | 20 | 30 |
| Equilibrado (por defecto) | 70 | 25 | 45 | 45 |
| Cristal | 90 | 45 | 75 | 65 |
| Sólido | 0 | 0 | 0 | 0 |

`Oscurecer` vale 30 por defecto y los preajustes no lo cambian.

## Privacidad

Minimal Pond guarda tus preferencias, las rutas de las carpetas de proyecto usadas como claves y
una copia de cada fondo elegido (hasta 12 MB cada una) en el store del plugin de esta computadora.
No envía nada a ningún sitio. Un enlace `https://` contacta con ese sitio desde tu computadora, y
solo mientras el efecto está encendido. Ver [PRIVACY.md](PRIVACY.md) para lo que se guarda y cómo
borrarlo.

## Archivos

```text
plugin.toml            id, versión, contrato 1.22, capacidad shaders, stores prefs y wallcache
init.js                mitad de ventana: tema, shader de ventana, ancla del popover, botón de la barra de título, página de Ajustes, comandos
prefs.js               preferencias guardadas, preajustes, paleta de tokens del tema, helpers del bloque uniforme
shader.js              fuente WGSL y empaquetado del bloque uniforme vivo
backdrop.js            el enlace con Signal: su luz, pintada con el fondo
effect.js              ciclo del shader: Shaders.Create/Uniforms/SetWindowShader, carga de la textura del fondo, SetUniforms
ui.js                  panel rápido y página de Ajustes (controles nativos ui.*)
wallcache.js           copias de los archivos de fondo elegidos guardadas en el store del plugin
locales/en.json        textos en inglés
locales/es.json        textos en español
test/static.test.js    autocomprobación con node (paridad de locales, uniformes, parámetros del shader, preajustes, interfaz)
test/backdrop.test.js  autocomprobación con node del enlace con Signal (separación de color, relojes)
test/robust.test.js    autocomprobación con node de la carga, las copias y la recuperación del fondo
test/copies.test.js    autocomprobación con node de la caché de copias y del bucle del enlace con Signal
test/titlebar.test.js  autocomprobación con node del botón de la barra de título
README.md              este manual en inglés
README.es.md           este manual
CHANGELOG.md           historial de versiones
PRIVACY.md             lo que se guarda y cómo borrarlo
LICENSE                licencia MIT
```

## Desarrollo

El plugin es JavaScript CommonJS plano. No hay paso de compilación.

Ejecuta las autocomprobaciones desde esta carpeta con node:

```sh
node test/static.test.js
node test/backdrop.test.js
node test/robust.test.js
node test/copies.test.js
node test/titlebar.test.js
```

Las comprobaciones que necesitan la carpeta de código de Signal (`../../signal`) solo se ejecutan
si esa carpeta existe. Si no existe, el test imprime una línea que dice que esas comprobaciones se
omitieron, y todas las demás se ejecutan igual. Los tests no necesitan el host.

Para probar una copia local en Rune, arráncalo con `--plugin-dir` apuntando a la carpeta que contiene
`minimal-pond`. Tras un cambio, recárgala en **Ajustes › Extensiones › Plugins › Recargar**.

## Licencia

MIT. Ver `LICENSE`.
