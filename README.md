# Etiquetas de precio

La app tiene dos formatos; se elige arriba a la derecha (**🧾 Rollo térmico** / **📄 Hojas Avery**). Cada formato guarda sus propios ajustes.

## Rollo térmico (Rongta RP310)

Etiquetas de **80.2 × 35 mm**, separación (gap) **3 mm**, una sobre otra (el lado de 80.2 mm a lo ancho del cabezal → rotación 0°). 203 dpi = 642 × 280 puntos.

1. Inicie el ayudante (`Iniciar-Ayudante.bat`) y en el paso 3 elija **TSPL (Rongta / TSC / Xprinter)** → *Enviar con el ayudante*.
2. Con rollo nuevo pulse **Calibrar sensor** (GAPDETECT) una vez.
3. Imprima **una etiqueta de prueba**. Si el contenido sale corrido, ajuste *Corrimiento horizontal / vertical* en ⚙️ Ajustes → Impresora térmica. Si sale de cabeza, rotación 180°.
4. Las ofertas se imprimen con el mismo diseño, en blanco y negro (recuadro con borde en lugar de amarillo).

## Hojas Avery 5160 (impresora de tinta)

> Esta versión imprime en **hojas Carta de 30 etiquetas** (Avery 5160 / Pres-a-ply 30600, 2-5/8" × 1" = 66.675 × 25.4 mm) con una impresora de tinta normal (Epson L4360). Las ofertas salen a color.
>
> **Cómo imprimir al tamaño exacto**
> 1. Paso 3 → **🧪 Hoja de prueba** en papel normal. La regla de arriba debe medir **100 mm**.
> 2. Ponga la hoja de prueba sobre una hoja de etiquetas a contraluz. Si los contornos quedan corridos, corrija con **Corrección de la impresora** (positivo = derecha/abajo) y repita.
> 3. Diálogo del navegador: impresora Epson, papel **Carta**, márgenes **Ninguno**, escala **100 % / Predeterminada**, sin encabezados. En las preferencias de Epson: Carta, Papel normal, sin “Reducir/Ampliar” ni “Sin márgenes”. Si usa el PDF: **Tamaño real**.
> 4. **Primera etiqueta libre**: toque en el mapa de la hoja la primera etiqueta disponible para reutilizar hojas a medio usar; la app recuerda dónde quedó.
>
> Geometría (⚙️ Ajustes → Hoja de etiquetas): margen superior 12.7 mm, izquierdo 4.7625 mm, paso horizontal 69.85 mm, vertical 25.4 mm, 3 × 10. La etiqueta se dibuja a 600 dpi con barras de 7 puntos (0.29 mm, EAN al 88 %).

Tamaño por defecto 80 × 40 mm: el contenido ocupa 30 mm y el *Corrimiento vertical* (9.75 mm) lo baja al borde inferior. Si cambia el rollo, ajuste **Alto** y el corrimiento en ⚙️ Ajustes.

Aplicación web para imprimir etiquetas de precio desde un Excel. Todo se procesa en el navegador: no hay servidor y los datos no salen de la computadora.

**Flujo:** 1) Cargar Excel → 2) Revisar (vista previa a escala real, búsqueda, selección y cantidades) → 3) Imprimir (en lotes, con prueba y reanudación).

## Uso diario

1. Abra la aplicación (sitio de GitHub Pages o el archivo `etiquetas-offline.html`, que funciona sin internet).
2. **Arrastre el Excel** (.xlsx, .xls o .csv) a la zona grande, o haga clic en *Elegir archivo*.
   - Columnas que se reconocen solas: **Nombre / Descripción / Producto**, **Precio / PVP / PrecioVenta**, **EAN / Código / Código de barras / CodProducto**. Opcionales: **Cantidad** (etiquetas por producto, por defecto 1) y **Unidad** (LB/KG → muestra “por lb”).
   - Si la aplicación no está segura, muestra un paso para elegir las columnas. La elección se recuerda para la próxima vez que cargue un archivo con los mismos títulos.
3. **Revise**: cada tarjeta muestra la etiqueta a tamaño real.
   - ⛔ *Errores* (precio faltante/cero, nombre vacío, código con dígito verificador incorrecto, código duplicado, código dañado por Excel): **no se imprimen** hasta corregirlos. Use *Corregir* en la tarjeta (el cambio no modifica el Excel).
   - ⚠️ *Avisos*: se imprimen, pero conviene revisarlos (código interno sin código de barras, ceros iniciales recuperados, códigos de tienda con prefijo 2 corregidos).
   - Marque/desmarque productos y ajuste la cantidad con − / +.
4. **Imprima**: elija la salida, pulse **Imprimir etiqueta de prueba**, revise y escanee, y luego imprima por lotes (50 por defecto). Si algo falla a mitad, cambie *Empezar desde etiqueta Nº* y continúe; el avance se recuerda.

### Salidas disponibles

| Salida | Para qué |
| --- | --- |
| **Impresora (navegador)** | Uso normal. Diálogo de impresión → driver de Windows. Una etiqueta por página de 80×40 mm. |
| **PDF** | Probar en impresora de oficina (imprimir al **100 % / Tamaño real**) y archivar. |
| **Simulador** | Ver en pantalla los puntos exactos que quemará el cabezal (1 bit, 203/300 dpi, rotación). |
| **ZPL (Zebra)** | Descarga `.zpl`. Modo *imagen* (idéntico al simulador) o *nativo* (texto y código de la impresora). |
| **TSPL (Rongta / TSC / Xprinter)** | Comandos `SIZE … PRINT`. Mismos modos. **Es el lenguaje de la Rongta RP310.** |

### Enviar ZPL/TSPL directo a la impresora

En el paso 3, al elegir ZPL o TSPL, el campo **Enviar a la impresora** ofrece:

- **Enviar con el ayudante (Windows)** — recomendado para impresoras USB como la Rongta RP310.
  1. Desde ese mismo panel descargue `Iniciar-Ayudante.bat` y `ayudante-impresora.ps1` en la **misma carpeta** (por ejemplo `Documentos\Ayudante CIMA`).
  2. Doble clic en `Iniciar-Ayudante.bat` (si Windows avisa: *Más información → Ejecutar de todas formas*). Deje esa ventana abierta mientras imprime. No requiere instalar nada ni permisos de administrador.
  3. En la app pulse **Comprobar** (si el navegador pide acceso a la red local, **Permitir**) y elija la impresora de Windows. El ayudante envía los comandos tal cual (RAW) a la cola de esa impresora; para una impresora de red se puede escribir su IP (puerto 9100).
  4. Para que arranque solo con Windows: `Win + R` → `shell:startup` → copie ahí un acceso directo a `Iniciar-Ayudante.bat`.
- **Puerto serie / Bluetooth (Web Serial)** — Chrome/Edge, para impresoras que aparecen como puerto COM.
- **Descargar archivo** — guarda el `.zpl`/`.prn`.

**Corte automático:** la casilla *Cortar después de cada etiqueta* envía `SET CUTTER 1` (TSPL) o `^MMC` (ZPL). Sólo sirve si la impresora tiene cortador instalado; si no lo tiene, déjela desmarcada.

Herramientas para pruebas en vivo: **Calibrar sensor de etiquetas** (TSPL `GAPDETECT` / ZPL `~JC`), **Imprimir página de configuración** y **Avanzar una etiqueta**.

> El ayudante sólo acepta peticiones de este sitio (`alexturcios.github.io`, `etiquetas.supercima.com`), de `localhost` y del archivo offline. El archivo offline no incluye los archivos del ayudante: descárguelos desde el sitio.

**Orientación:** si el rollo sale con el lado corto a lo ancho del cabezal (etiquetas una tras otra a lo largo de 80 mm), ponga **Rotación 90°** en Ajustes para ZPL/TSPL; si sale de cabeza, 270°. Si la imagen sale en negativo (fondo negro), marque *Invertir imagen* en el panel TSPL.

### Hoja de calibración (sin rollo)

En el paso 3, *Hoja de calibración*: imprime en Carta o A4 varias etiquetas a escala real con marcas de corte y una **regla de 100 mm**. Si la regla no mide 100 mm, la impresora escaló: imprima con “Tamaño real/100 %”. Sirve para comprobar tamaño, legibilidad y **escaneo con el lector del POS**.

## Lista de verificación en la tienda (primera instalación)

1. **Impresora**: anote marca y modelo, **resolución (203 o 300 dpi)** y **ancho del cabezal** (debe ser ≥ 80 mm; las de 4" = 104 mm sirven).
2. **Etiqueta**: troquelada 80 × 40 mm; anote si es **térmica directa** (sin cinta) o **transferencia** (con cinta) y el **gap** (separación, normalmente 2–3 mm). Confirme si el rollo sale con el lado de 80 mm o el de 40 mm primero.
3. **Calibrar el sensor de gap** en la impresora (botón FEED sostenido o utilidad del fabricante) para que se detenga exactamente en cada etiqueta.
4. **Driver de Windows**: instale el driver del fabricante; en *Preferencias de impresión* cree el tamaño de papel **80 × 40 mm**, márgenes 0, la resolución real y la oscuridad/velocidad.
5. En la aplicación → ⚙️ **Ajustes**: ponga los **dpi** correctos (203 → módulo de 3 puntos = 0.375 mm; 300 → 4 puntos = 0.333 mm). Si la impresora alimenta el lado corto primero, use **Rotación 90°** (o 270°).
6. En el diálogo del navegador: impresora de etiquetas, papel **80 × 40 mm**, márgenes **Ninguno**, escala **100 %** (no “Ajustar a la página”), sin encabezados ni pies.
7. Imprima **1 etiqueta de prueba**. Verifique que el contenido quede centrado (si no, use *Corrimiento horizontal/vertical* en Ajustes) y que el texto no salga pálido (suba la oscuridad o el *Umbral de negro*).
8. **Escanee** el código con el lector del POS: debe encontrar el producto. Pruebe especialmente un código de 12 dígitos (UPC-A), uno de 8 (UPC-E) y uno de carne/pollo con prefijo **2**.
9. Imprima los **lotes** completos.

> Códigos de tienda con prefijo **2** (carnes, pollo por libra): en la lista actual el último dígito casi nunca es un dígito verificador válido (p. ej. `2025170000000`). Por defecto la app lo **corrige** para que el código sea legible (`2025170000009`). Verifique en el paso 8 que el POS lo acepte; si no, en Ajustes elija *Imprimir sin código de barras* o *Marcar como error*.

## Diseño de la etiqueta

Todas las medidas están en milímetros en un único objeto: [`src/config.ts`](src/config.ts) (`DEFAULT_CONFIG`) y también se pueden cambiar en ⚙️ **Ajustes** (se guardan en el navegador).

- **Nombre**: arriba, negrita, hasta 2 líneas; primero comprime un poco el ancho, luego reduce la letra y, sólo como último recurso, corta con “…”.
- **Precio**: grande a la derecha, `L 45.90` (o estilo con decimales pequeños). “por lb” si la unidad es LB/KG.
- **Código de barras**: abajo a la izquierda con sus dígitos y zonas de silencio respetadas. Cada barra mide un **número entero de puntos** del cabezal y se dibuja directamente en los puntos de la impresora (nunca se reescala).
- Productos sin código de barras: muestran “Cód. 21” en su lugar.

## Desarrollo

Requiere Node 24.

```powershell
npm install
```

```powershell
npm run dev
```

```powershell
npm test
```

```powershell
npm run build:all
```

- `npm run build` → `dist/` (GitHub Pages, rutas relativas).
- `npm run build:offline` → `dist-offline/etiquetas-offline.html` (un solo archivo, sin CDN).
- `npm run fixtures` → regenera `fixtures/productos_prueba.xlsx` (30 filas con todos los casos difíciles). El botón *Probar con datos de ejemplo* usa los mismos datos.
- Publicación: cada `push` a `main` ejecuta las pruebas, compila y publica en GitHub Pages ([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)). En el repositorio: *Settings → Pages → Source: GitHub Actions*. El archivo offline queda también en `…/etiquetas-offline.html` del sitio.

### Estructura

```
src/config.ts            medidas y opciones (mm)
src/lib/parse.ts         lectura Excel/CSV (SheetJS), detección de columnas
src/lib/gtin.ts          EAN-13/EAN-8/UPC-A/UPC-E, ceros iniciales, notación científica
src/lib/price.ts         lectura y formato de precios (L 1,234.50)
src/lib/validate.ts      validación y duplicados
src/lib/fit.ts           ajuste del nombre (líneas, tamaño, elipsis)
src/lib/barcode.ts       geometría de barras con bwip-js
src/lib/render.ts        diseño y dibujo en puntos de impresora → 1 bit
src/lib/calibration.ts   hoja de calibración Carta/A4
src/drivers/             PrintDriver: navegador, PDF, simulador, ZPL, TSPL (+ transport)
src/ui/                  interfaz (Preact)
```

`Lista de Productos.xlsx` (lista real de la tienda) está en `.gitignore` para no publicarla; si existe localmente, `npm test` la usa como prueba adicional.
