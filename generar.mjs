// Crea las páginas HTML a partir de los textos de abajo. Uso: node generar.mjs
import { mkdirSync, writeFileSync } from "node:fs";

// Dirección de la web. Si cambia, corrígela aquí y vuelve a generar las páginas.
const SITIO = "https://cuarto-oscuro-editor.vercel.app";

const HERR = {
  fondo: { url: "/quitar-fondo/", nombre: "Quitar fondo" },
  borrar: { url: "/borrar-objetos/", nombre: "Borrar objetos" },
  aumentar: { url: "/aumentar-resolucion/", nombre: "Aumentar resolución" },
};

const editor = (h) => `
<div id="editor" data-herramienta="${h}" data-fase="vacio">
  <div class="pestanas" role="group" aria-label="Herramientas">
    ${Object.entries(HERR).map(([k, v]) => `<button type="button" data-elige="${k}" aria-pressed="${k === h}">${v.nombre}</button>`).join("\n      ")}
  </div>
  <div class="mesa">
    <div class="vacio sin-foto">
      <strong><span class="raton">Suelta aquí tu foto</span><span class="tactil">Elige una foto</span></strong>
      <button class="principal" type="button" data-abrir>Elegir foto</button>
      <p>JPG, PNG o WebP, hasta 20 MB. No sale de tu dispositivo.</p>
      <div><p>¿No tienes una a mano? Prueba con estas:</p>
      <div class="pruebas">
        <button type="button" data-prueba="/fotos/cafe.jpg" data-nombre="cafe"><img src="/fotos/cafe.jpg" alt="Usar la foto de una taza de café" width="92" height="68"></button>
        <button type="button" data-prueba="/fotos/gato.jpg" data-nombre="gato"><img src="/fotos/gato.jpg" alt="Usar la foto de un gato" width="92" height="68"></button>
        <button type="button" data-prueba="/fotos/cohete.jpg" data-nombre="cohete"><img src="/fotos/cohete.jpg" alt="Usar la foto de un cohete" width="92" height="68"></button>
      </div></div>
    </div>
    <div id="lienzo" class="con-foto-lienzo">
      <canvas id="vista" role="img" aria-label="Tu foto"></canvas>
      <canvas id="antes" hidden></canvas>
      <canvas id="pincel" hidden aria-label="Pinta sobre lo que quieres borrar"></canvas>
      <div id="aro"></div>
      <div class="bano"></div>
      <input id="corte" type="range" min="0" max="100" value="50" aria-label="Comparar el antes y el después" hidden>
    </div>
    <span id="medidas"></span>
  </div>
  <div class="mandos">
    <p class="nota sin-foto">Elige una foto para empezar. Puedes usar varias herramientas sobre la misma.</p>
    <p class="nota sin-foto">La primera vez, la herramienta tarda un poco en cargar. Mejor con wifi: quitar el fondo ocupa unos <span data-peso="fondo"></span>.</p>
    <div class="panel con-foto" data-panel="fondo" hidden>
      <div id="hacer-fondo" class="panel-in"><button class="principal" type="button" style="width:100%">Quitar el fondo</button></div>
      <div id="opciones-fondo" class="panel" hidden>
        <p>Elige qué poner detrás:</p>
        <div class="fila">
          <button type="button" data-relleno="transparente">Transparente</button>
          <button type="button" data-relleno="blanco">Blanco</button>
          <button type="button" data-relleno="desenfocado">Desenfocado</button>
          <button type="button" id="elige-imagen" data-imagen>Otra foto</button>
          <button type="button" data-relleno="color">Color</button>
          <input type="color" id="color" value="#ffb199" aria-label="Color del fondo">
        </div>
        <input type="file" id="archivo-fondo" accept="image/*" hidden>
      </div>
    </div>
    <div class="panel con-foto" data-panel="borrar" hidden>
      <p>Pinta por encima de lo que sobra, un poco más allá del borde.</p>
      <label class="campo">Tamaño del pincel<input class="tira" id="grosor" type="range" min="8" max="110" value="36"></label>
      <div class="fila">
        <button type="button" data-calidad="no">Rápido</button>
        <button type="button" data-calidad="si">Mejor calidad</button>
      </div>
      <p>«Mejor calidad» carga <span data-peso="borrarCalidad"></span> la primera vez.</p>
      <button class="principal" type="button" id="hacer-borrar">Borrar lo pintado</button>
      <button type="button" id="limpiar">Quitar la marca</button>
    </div>
    <div class="panel con-foto" data-panel="aumentar" hidden>
      <div class="fila">
        <button type="button" data-escala="2">2x</button>
        <button type="button" data-escala="4">4x</button>
      </div>
      <p id="nota-aumentar"></p>
      <button class="principal" type="button" id="hacer-aumentar">Aumentar resolución</button>
    </div>
    <div class="trabajando panel-t">
      <p id="estado" role="status"></p>
      <progress id="barra" max="1" aria-labelledby="estado"></progress>
      <button type="button" id="cancelar">Cancelar</button>
    </div>
    <p id="mensaje" role="status"></p>
    <div class="salida con-foto">
      <div class="fila">
        <button type="button" id="comparar" aria-pressed="false" disabled>Antes y después</button>
        <button type="button" id="deshacer" disabled>Deshacer</button>
      </div>
      <div class="fila">
        <select id="formato" aria-label="Formato de descarga"><option value="png">PNG</option><option value="jpg">JPG</option></select>
        <button class="principal" type="button" id="descargar" disabled>Descargar</button>
      </div>
      <button type="button" data-abrir>Abrir otra foto</button>
    </div>
    <input type="file" id="archivo" accept="image/jpeg,image/png,image/webp,image/*" hidden>
  </div>
</div>
<noscript><p class="nota">El editor necesita JavaScript. Actívalo en tu navegador para usarlo.</p></noscript>`;

const EJ = {
  fondo: ["cafe.jpg", "cafe-sin-fondo.webp", "Una taza de café sobre una mesa", "La misma taza sin fondo", "La mesa desaparece y la taza queda recortada.", "recorte"],
  borrar: ["borrar-antes.webp", "borrar-despues.webp", "Una taza de café con una cucharilla", "La misma taza sin la cucharilla", "La cucharilla se borra y el plato se completa."],
  aumentar: ["ojo-antes.webp", "ojo-despues.webp", "El ojo de un gato, borroso", "El mismo ojo, más nítido", "El pelo y el ojo ganan detalle al pasar a 4x."],
};
const ejemplo = (k, enlaza) => {
  const [a, b, x, y, t, c] = EJ[k];
  return `<figure><div class="pareja"><img src="/fotos/${a}" alt="${x}" loading="lazy" width="600" height="400"><img${c ? ` class="${c}"` : ""} src="/fotos/${b}" alt="${y}" loading="lazy" width="600" height="400"></div><figcaption>${enlaza ? `<a href="${HERR[k].url}">${HERR[k].nombre}.</a> ` : ""}${t}</figcaption></figure>`;
};
const preguntas = (l) => `<section><h2>Preguntas frecuentes</h2>${l.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}</section>`;
const PRIV = ["¿Dónde va mi foto?", "A ningún sitio. La IA se descarga en tu navegador y trabaja en tu propio dispositivo. La foto no se envía ni se guarda en ningún servidor."];
const GRATIS = ["¿Es gratis?", "Sí. No hay límite de fotos ni hace falta registrarse, y el resultado no lleva marca de agua."];

function herramienta(k, d) {
  const otras = Object.keys(HERR).filter((x) => x !== k);
  return { url: HERR[k].url, titulo: d.titulo, desc: d.desc, cuerpo: `
<div class="entrada"><h1>${d.h1}</h1><p>${d.frase}</p></div>
${editor(k)}
<section class="dos"><div><h2>Cómo se hace</h2><ol class="pasos">${d.pasos.map((p) => `<li>${p}</li>`).join("")}</ol></div>
<div>${ejemplo(k)}</div></section>
<section><h2>Para que salga bien</h2><ul class="lista">${d.consejos.map((p) => `<li>${p}</li>`).join("")}</ul></section>
${preguntas([GRATIS, PRIV, ...d.faq])}
<section><h2>Otras herramientas</h2><div class="ejemplos">${otras.map((o) => ejemplo(o, true)).join("")}</div></section>` };
}

const paginas = [
  { url: "/", titulo: "Editor de fotos con IA, gratis y sin registro | Cuarto oscuro", desc: "Quita el fondo, borra objetos y aumenta la resolución de tus fotos con IA. Gratis, sin registro y sin que la foto salga de tu dispositivo.", cuerpo: `
<div class="entrada"><h1>Edita tus fotos con IA sin subirlas a ningún sitio</h1><p>Quita el fondo, borra lo que sobra y aumenta la resolución. Gratis, sin registro y sin límite de fotos.</p></div>
${editor("fondo")}
<section><h2>Qué puedes hacer</h2><div class="ejemplos">${["fondo", "borrar", "aumentar"].map((k) => ejemplo(k, true)).join("")}</div></section>
<section class="dos"><div><h2>Por qué es gratis</h2><p>La IA funciona en tu móvil u ordenador, no en un servidor nuestro. Como no pagamos por cada foto, tú tampoco. La primera vez tarda un poco en cargar y después va mucho más rápido.</p></div>
<div><h2>Lo que viene</h2><p>Estamos preparando más herramientas: mejorar y enfocar fotos, colorear y restaurar fotos antiguas, ampliar los bordes, cambiar de peinado o de ropa, y crear imágenes desde un texto.</p></div></section>
${preguntas([GRATIS, PRIV, ["¿Funciona en el móvil?", "Sí, en móviles recientes. En los más antiguos puede tardar bastante o quedarse sin memoria con fotos grandes."], ["¿Por qué tarda la primera vez?", "Porque el navegador carga la herramienta: unos 46 MB para quitar fondos, 15 MB para borrar objetos (103 MB en mejor calidad) y 3 MB para aumentar la resolución, además del motor que las ejecuta. No instalas nada, y cada una se carga solo cuando la usas."], ["¿Puedo usar las fotos para vender?", "Sí, si la foto original es tuya o tienes permiso para usarla."]])}` },
  herramienta("fondo", { titulo: "Quitar el fondo de una foto con IA, gratis | Cuarto oscuro", desc: "Quita el fondo de tus fotos gratis y descárgalas en PNG transparente, con otro color o con otro fondo. Sin registro y sin subir la foto.", h1: "Quita el fondo de tu foto", frase: "Descárgala en PNG transparente o ponle un color, otra foto o el fondo desenfocado.",
    pasos: ["Elige una foto en JPG, PNG o WebP.", "Pulsa «Quitar el fondo» y espera al recorte.", "Elige qué poner detrás y descárgala."],
    consejos: ["Funciona mejor si el protagonista destaca sobre el fondo y hay buena luz.", "El pelo suelto, el cristal y las sombras son lo más difícil de recortar.", "Descarga en PNG para conservar la transparencia. En JPG, el fondo se vuelve blanco."],
    faq: [["¿En qué formato se descarga?", "En PNG con el fondo transparente, o en JPG si le pones un fondo."], ["¿Baja la calidad de la foto?", "No. La foto conserva su tamaño, hasta 16 megapíxeles. Las más grandes se reducen un poco al abrirlas."]] }),
  herramienta("borrar", { titulo: "Borrar objetos de una foto con IA, gratis | Cuarto oscuro", desc: "Pinta sobre lo que sobra en tu foto y la IA lo borra y rellena el hueco. Gratis, sin registro y sin subir la foto.", h1: "Borra lo que sobra en tu foto", frase: "Pinta por encima de un objeto, un cable o una mancha y la IA rellena el hueco.",
    pasos: ["Elige una foto y ajusta el tamaño del pincel.", "Pinta por encima de lo que quieres borrar.", "Pulsa «Borrar lo pintado». Si queda algún resto, repite sobre él."],
    consejos: ["Pinta un poco más allá del borde e incluye la sombra del objeto.", "Usa «Mejor calidad» si el objeto es grande o toca otras cosas. «Rápido» basta para manchas y detalles pequeños.", "Si hay varias cosas que borrar, puedes hacerlo de una en una."],
    faq: [["¿Puedo borrar varias cosas a la vez?", "Sí. Pinta sobre todas ellas y se rellenan en la misma pasada."], ["¿Puedo quitar una marca de agua?", "Solo en fotos tuyas o si tienes permiso de quien la hizo."]] }),
  herramienta("aumentar", { titulo: "Aumentar la resolución de una foto con IA, gratis | Cuarto oscuro", desc: "Aumenta tus fotos 2x o 4x con IA y recupera nitidez. Gratis, sin registro y sin subir la foto.", h1: "Aumenta la resolución de tu foto", frase: "Haz tus fotos 2 o 4 veces más grandes, con bordes más limpios y más detalle.",
    pasos: ["Elige la foto que se ve pequeña o borrosa.", "Escoge 2x o 4x.", "Pulsa «Aumentar resolución» y descárgala cuando termine."],
    consejos: ["Está pensada para fotos pequeñas. Las de una cámara o un móvil reciente ya tienen resolución de sobra.", "Deja la pestaña abierta mientras trabaja: las fotos medianas pueden tardar varios minutos.", "La IA inventa el detalle que falta. En textos y caras muy pequeñas puede equivocarse."],
    faq: [["¿Cuál es el tamaño máximo?", "El resultado puede llegar a 16 megapíxeles, el máximo que aguantan muchos móviles."], ["¿Por qué tarda más que las otras herramientas?", "Porque trabaja la foto trozo a trozo. En ordenadores con una tarjeta gráfica compatible va mucho más rápido."]] }),
  { url: "/como-funciona/", titulo: "Cómo funciona | Cuarto oscuro", desc: "Cómo edita tus fotos Cuarto oscuro sin subirlas a un servidor, qué se descarga y qué modelos de IA usa.", cuerpo: `
<article class="texto"><h1>Cómo funciona</h1><p>Cuarto oscuro edita tus fotos dentro del navegador. En vez de enviar la foto a un servidor con IA, descarga la IA a tu dispositivo.</p>
<h2>Qué se descarga</h2><p>Cada herramienta se carga la primera vez que eliges una foto para ella y queda guardada en el navegador. Si borras los datos de navegación, se descargará otra vez.</p>
<h2>Límites</h2><ul class="lista"><li>Archivos de hasta 20 MB y resultados de hasta 16 megapíxeles.</li><li>No hay límite de fotos.</li><li>La velocidad depende de tu dispositivo.</li></ul>
<h2>Modelos y créditos</h2><ul class="lista"><li><strong>Quitar fondo:</strong> <a href="https://github.com/xuebinqin/DIS">IS-Net</a>, licencia Apache 2.0.</li><li><strong>Borrar objetos:</strong> <a href="https://github.com/Picsart-AI-Research/MI-GAN">MI-GAN</a>, licencia MIT, y <a href="https://github.com/advimman/lama">LaMa</a>, licencia Apache 2.0.</li><li><strong>Aumentar resolución:</strong> <a href="https://github.com/xinntao/Real-ESRGAN">Real-ESRGAN</a>, licencia BSD 3-Clause.</li><li><strong>Motor:</strong> <a href="https://github.com/microsoft/onnxruntime">ONNX Runtime Web</a>, licencia MIT.</li><li><strong>Letra:</strong> <a href="https://github.com/Familjen-Sthlm/Familjen-Grotesk">Familjen Grotesk</a>, licencia OFL 1.1.</li><li><strong>Fotos de prueba:</strong> dominio público (CC0), de Rachel Michetti, Stéfan van der Walt y SpaceX.</li></ul></article>` },
  { url: "/privacidad/", titulo: "Privacidad | Cuarto oscuro", desc: "Qué pasa con tus fotos y tus datos en Cuarto oscuro.", cuerpo: `
<article class="texto"><h1>Privacidad</h1><p>Tus fotos no salen de tu dispositivo. No las recibimos, no las guardamos y no podemos verlas.</p>
<h2>Qué datos se tratan</h2><p>No hay cuentas, cookies, publicidad ni herramientas de análisis. Para mostrarte la web y descargar las herramientas, estos servicios reciben tu dirección IP y datos técnicos del navegador, como ocurre en cualquier web:</p><ul class="lista"><li><strong>Vercel</strong>, donde está alojada la web.</li><li><strong>jsDelivr</strong>, de donde se descarga el motor de IA.</li><li><strong>Hugging Face</strong>, de donde se descargan la herramienta de quitar fondo y el modo «Mejor calidad» de borrar objetos.</li></ul>
<h2>Qué se guarda en tu navegador</h2><p>Las herramientas descargadas, para no repetir la descarga. Puedes borrarlas desde los ajustes de tu navegador, en los datos de esta web.</p>
<h2>Cambios</h2><p>Si alguna herramienta futura necesita enviar la foto a un servicio externo, se avisará antes de usarla.</p><p data-contacto hidden></p></article>` },
  { url: "/condiciones/", titulo: "Condiciones de uso | Cuarto oscuro", desc: "Condiciones de uso de Cuarto oscuro.", cuerpo: `
<article class="texto"><h1>Condiciones de uso</h1><p>Cuarto oscuro es gratis. Al usarlo aceptas estas condiciones.</p>
<h2>Tus fotos</h2><ul class="lista"><li>Las fotos que editas y los resultados siguen siendo tuyos.</li><li>Usa solo fotos tuyas o con permiso de su autor y de quien aparece en ellas.</li><li>No borres marcas de agua ni firmas de fotos ajenas sin permiso.</li><li>No uses la web para engañar, acosar ni humillar a nadie.</li></ul>
<h2>Resultados</h2><p>La IA puede equivocarse. Revisa la foto antes de usarla y guarda siempre la original. La web se ofrece tal como es, sin garantía de que funcione en todos los dispositivos.</p><p data-contacto hidden></p></article>` },
];

const NAV = [["/quitar-fondo/", "Quitar fondo"], ["/borrar-objetos/", "Borrar objetos"], ["/aumentar-resolucion/", "Aumentar"]];
const pagina = (p) => `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${p.titulo}</title>
<meta name="description" content="${p.desc}">
<meta property="og:title" content="${p.titulo}">
<meta property="og:description" content="${p.desc}">
<meta property="og:locale" content="es_ES">
<meta property="og:type" content="website">
<meta property="og:url" content="${SITIO}${p.url}">
<meta property="og:image" content="${SITIO}/fotos/compartir.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="${SITIO}${p.url}">
<meta name="theme-color" content="#191112">
<link rel="icon" href="/icono.svg" type="image/svg+xml">
<link rel="preload" href="/fuentes/familjen.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/css/estilo.css">
<script type="module" src="/js/editor.js"></script>${p.url === "/" ? `
<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "WebApplication", name: "Cuarto oscuro", url: SITIO + "/", description: p.desc, inLanguage: "es", applicationCategory: "MultimediaApplication", operatingSystem: "Cualquiera", offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" } })}</script>` : ""}
</head>
<body>
<header class="ancho cabecera"><a class="marca" href="/">Cuarto oscuro</a><nav aria-label="Principal">${NAV.map(([u, n]) => `<a href="${u}"${u === p.url ? ' aria-current="page"' : ""}>${n}</a>`).join("")}</nav></header>
<main class="ancho">${p.cuerpo}
</main>
<footer><div class="ancho"><span>Cuarto oscuro, 2026</span><a href="/como-funciona/">Cómo funciona</a><a href="/privacidad/">Privacidad</a><a href="/condiciones/">Condiciones</a><span data-contacto hidden></span></div></footer>
</body>
</html>
`;
for (const p of paginas) {
  mkdirSync("." + p.url, { recursive: true });
  writeFileSync("." + p.url + "index.html", pagina(p));
}
writeFileSync("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paginas.map((p) => `<url><loc>${SITIO}${p.url}</loc></url>`).join("\n")}
</urlset>
`);
writeFileSync("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${SITIO}/sitemap.xml\n`);
console.log(paginas.length + " páginas creadas");
