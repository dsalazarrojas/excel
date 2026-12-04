# Excel Applications

Colección de aplicaciones desarrolladas en Microsoft Excel para resolver necesidades reales de negocio: captura de datos, reporteo y análisis. Cada aplicación es un archivo `.xlsm` autocontenido con macros VBA, listo para usar sin instalación adicional.

---

## Catálogo de aplicaciones

> El catálogo se irá completando conforme se publiquen nuevas aplicaciones.

| # | Aplicación | Categoría | Descripción |
|---|-----------|-----------|-------------|
| 1 | [Gimnasio & Escuela de Danza](./gimnasio-escuela-danza/) | Ingreso de datos · Reporteo | Gestión de clientes, membresías, pagos y asistencia a clases. 7 módulos + 11 reportes Power Query. |
| 2 | [Inventarios de Llantera + Conteo de Aceites](./inventarios-llantera/) | Ingreso de datos · Análisis | Control de inventario de llantas y aceites. Entradas, salidas, transferencias, conteos físicos, órdenes de compra y servicio. FIFO y trazabilidad DOT. |
| 3 | [Rotación de Personal](./rotacion-de-personal/) | Recursos Humanos | Aplicación Excel para registrar y controlar la rotación de empleados en una organización. |

---

## Estructura del repositorio

Cada aplicación vive en su propio directorio con la siguiente convención:

```
excel/
└── nombre-aplicacion/
    ├── README.md            # Portada: descripción, capturas, descarga rápida
    ├── GUIA-USUARIO.md      # Manual completo: casos de uso, troubleshooting
    ├── nombre-app.xlsm      # Archivo Excel con macros habilitadas
    └── screenshots/         # Capturas de pantalla de la aplicación
```

Los directorios pueden incluir archivos auxiliares (datos de ejemplo, scripts de generación, assets) que no forman parte de la distribución final pero sirven para instrumentar la documentación o reproducir el archivo publicado.

---

## Cómo usar una aplicación

1. Descarga el archivo `.xlsm` de la carpeta correspondiente.
2. Ábrelo en Microsoft Excel (se requiere Excel 2016 o superior).
3. Habilita las macros cuando Excel lo solicite.
4. Consulta el `README.md` de la aplicación para instrucciones específicas.

---

## Categorías

- **Ingreso de datos** — formularios y validaciones para captura estructurada
- **Reporteo** — generación automatizada de reportes y exportaciones
- **Análisis** — dashboards, tablas dinámicas y herramientas de análisis

---

## Contribuir

Si quieres proponer una nueva aplicación o reportar un problema, abre un [issue](../../issues) con la descripción del requerimiento.

---

## Publicar el catálogo (excel.gic.mx)

El sitio se genera desde el catálogo de Goods y vive en GitHub Pages:

```sh
node scripts/generate-pages.js --strict
```

- `--strict` falla si una página queda por debajo de 350 palabras, si el título pasa de 70 caracteres, si la meta descripción sale de 70–165, o si falta un solo H1, tres H2 o el schema Product/FAQ/Breadcrumb.
- Sin conexión a la API: `node scripts/generate-pages.js --catalog catalog.snapshot.json --strict`.
- `GOODS_API_BASE` permite cambiar el origen de la API. Hoy apunta a `https://api-excel.gic.mx`, un subdominio de un nivel cubierto por el certificado comodín de `gic.mx`. El host anterior `api.excel.gic.mx` tiene dos niveles y no tiene certificado TLS; no debe usarse.
- La descripción del producto es el cuerpo editorial de la página: conviene que tenga 300+ palabras, con módulos, reportes y a quién le sirve. El generador añade encabezados, “Qué incluye”, pasos, detalles del archivo, preguntas frecuentes, productos relacionados, breadcrumbs y JSON-LD.
- El generador también escribe `sitemap.xml` (con `lastmod`), `robots.txt`, `llms.txt`, `404.html` y los enlaces estáticos de producto en la portada.
