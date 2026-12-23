# Cómo cargar piletas e insumos

El catálogo sale de 3 planillas (carpeta `data/`): `piletas.csv`, `insumos.csv` y `lineas.csv`.
Podés usarlas de dos formas:

## A) Con Google Sheets (recomendado: el cliente edita y la web se actualiza sola)
1. Creá un Google Sheet e importá cada CSV en una pestaña distinta: **Archivo → Importar → Subir** (elegí "Insertar hoja nueva"). Nombres de pestaña: `piletas`, `insumos`, `lineas`.
2. En cada pestaña: **Archivo → Compartir → Publicar en la web →** elegí la pestaña y el formato **CSV → Publicar**. Copiá el link.
3. Pegá los 3 links en `script.js`, en `DATA_SOURCES` (arriba de todo, sección "Datos").
4. Listo. Cada cambio en el Sheet se ve en la web en unos minutos (Google tarda ~5 min en actualizar lo publicado).
Si el Sheet no responde, la web usa automáticamente los CSV de `data/`.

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
Se puede poner: un link `https://...`, un link de **compartir de Google Drive** (el archivo tiene que estar como "Cualquier persona con el enlace"), o solo el nombre de un archivo subido a `assets/img/cat/` (insumos: `assets/img/insumos/`).
Sin foto se muestra "Foto próximamente".
Los modelos nuevos usan la misma foto para todos los colores; las variantes por color de los modelos actuales son imágenes aparte.

## `insumos`: nombre, descripcion, foto, texto_alternativo, visible.
## `lineas`: una fila por línea: nombre visible, años de garantía, colores (códigos `#RRGGBB` separados por espacio) y categorías separadas por `|`.

Las filas incompletas se ignoran y el motivo queda en la consola del navegador (F12).
