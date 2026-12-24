# Cuarto oscuro

Editor de fotos con IA que funciona en el navegador del visitante. No necesita servidor, claves ni tarjeta.

## Publicarla gratis

1. Descomprime el zip.
2. En GitHub, crea un repositorio nuevo llamado `cuarto-oscuro-editor`.
3. Pulsa "uploading an existing file" y arrastra **todo lo que hay dentro** de la carpeta, no la carpeta entera. Guarda con "Commit changes".
4. En Vercel, pulsa "Add New", "Project" e importa ese repositorio.
5. En "Framework Preset" deja "Other", no cambies nada más y pulsa "Deploy".

Vercel te dará una dirección terminada en `.vercel.app`. El plan gratuito es solo para uso no comercial: si pones anuncios o cobras, hay que cambiar de plan o de alojamiento.

La web no funciona abriendo `index.html` con doble clic. Tiene que estar publicada.

## Antes de compartirla

- Pon un correo de contacto en `js/config.js`, en la línea `CONTACTO`. Mejor uno creado para la web que el tuyo personal.
- Prueba las tres herramientas en tu móvil y en tu ordenador.

## Cambiar los textos

Los textos están en `generar.mjs`. Después de cambiarlos, ejecuta `node generar.mjs` para volver a crear las páginas.

## Archivos

- `js/editor.js`: lo que se ve y se pulsa.
- `js/worker.js`: donde se ejecuta la IA.
- `js/config.js`: contacto, motor y modelos.
- `css/estilo.css`: el diseño.
- `vercel.json`: ajustes de publicación. Sin él, la IA va más lenta.
