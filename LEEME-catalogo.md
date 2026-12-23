# Cómo cargar piletas, insumos y obras

## Subir una foto nueva (para el dueño, desde el celular)
1. **Sacá la foto** con la cámara en modo normal, no en 48 o 50 MP. Mejor horizontal, de día y con la pileta entera. Cloudinary no acepta fotos de más de 10 MB o 25 megapíxeles.
2. **Subila a Cloudinary:** entrá a tu cuenta desde el navegador, abrí la carpeta que corresponda (`piletas`, `insumos` u `obras`), tocá **Upload** y elegí la foto.
3. **Copiá el link:** en el menú de la foto, **Copy URL → Original**. Tiene que empezar con `https://res.cloudinary.com/`.
4. **Pegalo en el Sheet**, en la fila que corresponda:
   - Foto de un modelo: pestaña `piletas`, columna `fotos`. Si hay varias, separalas con `|`.
   - Pileta ya instalada de ese modelo: pestaña `piletas`, columna `foto_real`, y el texto en `foto_real_leyenda`.
   - Insumo: pestaña `insumos`, columna `foto`.
   - Obra terminada: pestaña `obras`, en una fila nueva, columna `foto`.
5. **Esperá unos 5 minutos**, actualizá la web y fijate que se vea.

No hace falta achicar la foto: la web la pide sola en el tamaño justo.
Para cambiar una foto, subí la nueva, reemplazá el link en el Sheet y recién después borrá la vieja.
Si en la web aparece "Foto próximamente", el link está mal copiado o la foto se borró.

## De dónde salen los datos
La web sale de 4 planillas (carpeta `data/`): `piletas.csv`, `insumos.csv`, `lineas.csv` y `obras.csv`.
Podés usarlas de dos formas:

## A) Con Google Sheets (recomendado: el cliente edita y la web se actualiza sola)
1. Creá un Google Sheet e importá cada CSV en una pestaña distinta: **Archivo → Importar → Subir** (elegí "Insertar hoja nueva"). Nombres de pestaña: `piletas`, `insumos`, `lineas`, `obras`.
2. En cada pestaña: **Archivo → Compartir → Publicar en la web →** elegí la pestaña y el formato **CSV → Publicar**. Copiá el link.
3. Pegá los 4 links en `script.js`, en `DATA_SOURCES` (arriba de todo, sección "Datos").
4. Listo. Cada cambio en el Sheet se ve en la web en unos minutos (Google tarda ~5 min en actualizar lo publicado).
Si el Sheet no responde, la web usa lo último que guardó el navegador o, si es la primera visita, los CSV de `data/`.
Una pestaña sin link en `DATA_SOURCES` se lee siempre de su CSV de `data/`.

## B) Sin Sheets
Editá los CSV de `data/` con Excel o el Bloc de notas y subí el sitio de nuevo.

## Columnas de `piletas`
| Columna | Qué poner |
|---|---|
| id | Un nombre corto único, sin espacios (ej. `p-s900`). Si lo dejás vacío se genera solo. |
| linea | Tiene que existir en la pestaña `lineas` (ej. `EcoLine`, `Premium`). |
| categoria | Agrupa en el catálogo. Si escribís una nueva, aparece sola. |
| nombre | Cómo se ve en la web (ej. `S900`). |
| largo_cm, ancho_cm, prof_cm | Medidas **exteriores** en cm. Obligatorias. |
| escalones, capacidad_l | Opcionales. |
| solarium | `si` si tiene. `solarium_med`: medida (ej. `1,00 m`). |
| mini | `si` para minipiscinas. |
| extras | Datos extra separados por `|`. `Asiento interno: 40 cm` sale como dato con valor; sin `:` sale con ✓. |
| fotos | Una o varias fotos separadas por `|` (ver abajo). |
| foto_real, foto_real_leyenda | Foto de una instalación real y su texto. |
| precio | Solo el número (ej. `1250000`). Vacío = no se muestra precio. |
| visible | `no` para ocultar un modelo sin borrarlo. |

## Fotos
Se puede poner:
- **Un link de Cloudinary** (lo recomendado, ver los pasos de arriba).
- **Un link de compartir de Google Drive**, como respaldo. El archivo tiene que estar como "Cualquier persona con el enlace".
- Cualquier otro link `https://...` que abra la imagen sola.
- El nombre de un archivo subido a `assets/img/cat/` (insumos: `assets/img/insumos/`; obras y `foto_real`: `assets/img/`).

No sirven los links de Google Fotos, los de `ibb.co` ni los de una carpeta de Drive, porque abren una página y no la foto. La consola del navegador (F12) avisa cuando encuentra uno.
Si un modelo no tiene foto o la foto no carga, se muestra "Foto próximamente".
Los modelos nuevos usan la misma foto para todos los colores; las variantes por color de los modelos actuales son imágenes aparte (lista `VARIANTES` en `script.js`).

## `insumos`: nombre, descripcion, foto, texto_alternativo, visible.
## `obras`: foto, lugar, titulo, extras, visible.
Una fila por obra, en el orden en que se ven en la web. `lugar` y `extras` son opcionales; `visible` en `no` la oculta.
## `lineas`: una fila por línea: nombre visible, años de garantía, colores (códigos `#RRGGBB` separados por espacio) y categorías separadas por `|`.

Las filas incompletas se ignoran y el motivo queda en la consola del navegador (F12).
