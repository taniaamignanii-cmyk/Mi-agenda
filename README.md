# Mi Agenda

Agenda digital personal (PWA) para iPhone y computadora: Inicio, Mi día, Mi semana, Mi mes, Facultad (materias, horarios, exámenes y notas), Mis tareas, Eventos, Cumpleaños, Mis metas, Hábitos, Mis finanzas, Ahorros, Gastos fijos, Mi diario, Notas y Ajustes. Seis temas: Vanilla Latte, Bloom Postcards, Dark Bloom, Mono, Claret & Pink y Midnight Gold.

## Cómo funciona

- **Página estática** (HTML, CSS y JavaScript sin paso de compilación). Se publica con GitHub Pages.
- **Base de datos en la nube: Supabase** (Postgres). Cada dato (tarea, evento, hábito, movimiento…) es una fila de la tabla `items`, asociada a tu usuario y protegida con reglas RLS: cada persona solo ve lo suyo.
- **Guardado automático**: cada cambio se guarda al instante en el dispositivo (IndexedDB) y se sube a la nube en menos de un segundo. Si no hay internet, queda en una bandeja de pendientes y se sube solo cuando vuelve la conexión.
- **Conflictos entre dispositivos**: se resuelven por dato; gana la edición más reciente. Cada versión anterior queda en `items_history`.
- **Nada se borra de verdad**: lo eliminado va a la Papelera (Ajustes) y se puede recuperar. La base no tiene permiso de borrado desde la app.
- **Copias de seguridad**: una automática por día en la nube (se guardan las últimas 30), copias manuales, descarga de un archivo `.json` e importación.
- **Tiempo real**: los cambios aparecen solos en los otros dispositivos abiertos.
- **Instalable**: en Safari, Compartir › Agregar a pantalla de inicio. Abre en pantalla completa con su ícono y funciona sin conexión.

## Estructura

```
index.html            estructura de la página
css/app.css           diseño y temas
js/app.js             arranque, cuenta, navegación, búsqueda, estado de sincronización
js/db.js              almacenamiento local (IndexedDB) y bandeja de pendientes
js/sync.js            Supabase: cuenta, sincronización, tiempo real, copias
js/model.js           reglas: repeticiones, rachas, finanzas, recordatorios
js/ui.js              componentes: formularios, ventanas, avisos, íconos
js/views/*.js         una sección por archivo
js/config.js          URL y clave pública de Supabase
supabase/setup.sql    estructura de la base (se pega una vez en Supabase)
sw.js                 service worker (modo sin conexión)
```

## Puesta en marcha

1. En Supabase: crear un proyecto, abrir **SQL Editor**, pegar `supabase/setup.sql` y tocar **Run**.
2. Copiar la **Project URL** y la **publishable key (anon)** en `js/config.js` (o pegarlas la primera vez que se abre la app).
3. En **Authentication › URL Configuration**, poner como *Site URL* la dirección de la página publicada.
4. Publicar la carpeta con GitHub Pages.
