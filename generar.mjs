// Crea las páginas HTML a partir de los textos de abajo. Uso: node generar.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { traduce } from "./traducir.mjs";
import { articulos, comparativas } from "./blog.mjs";

// Dirección de la web. Si cambia, corrígela aquí y vuelve a generar las páginas.
const SITIO = "https://cuarto-oscuro-editor.vercel.app";

const PESTANAS = { ia: "Editar con IA", fondo: "Quitar fondo", borrar: "Borrar", mejorar: "Mejorar", enfocar: "Enfocar", aumentar: "Aumentar", colorear: "Colorear", restaurar: "Restaurar", estilos: "Estilos", ampliar: "Ampliar" };

// Ideas de un clic para cada modo de «Editar con IA».
const IDEAS = {
  editar: ["Describe el cambio. Por ejemplo: pon el fondo en una playa al atardecer", ["Cambia el fondo por una playa al atardecer", "Haz que esté nevando", "Convierte la foto en una acuarela", "Cambia el color del pelo a cobrizo", "Que parezca de noche, con luces de neón"]],
  peinado: ["Describe el peinado. Por ejemplo: melena corta con flequillo", ["Melena corta con flequillo", "Pelo largo y ondulado", "Pelo rizado y con volumen", "Degradado corto a los lados", "Trenzas largas", "Pelo rubio platino, mismo corte"]],
  ropa: ["Describe la ropa. Por ejemplo: chaqueta vaquera y camiseta blanca", ["Traje azul marino con camisa blanca", "Chaqueta vaquera y camiseta blanca", "Jersey de punto beige", "Abrigo largo negro y bufanda", "Vestido largo verde elegante"]],
  retrato: ["Describe el estilo. Por ejemplo: traje oscuro y fondo gris", ["Traje oscuro y fondo gris de estudio", "Camisa blanca y oficina desenfocada", "Blazer beige y fondo claro", "Blanco y negro, fondo oscuro"]],
  boda: ["Describe la boda. Por ejemplo: en un jardín con flores blancas", ["En un jardín con flores blancas", "En la playa al atardecer", "En una iglesia antigua con velas", "En un bosque con luces colgantes"]],
};
const MODOS = { editar: "Libre", peinado: "Peinado", ropa: "Ropa", retrato: "Retrato", boda: "Boda" };

const op = (grupo, valores) => `<div class="fila">${valores.map(([v, n]) => `<button type="button" data-${grupo}-op="${v}">${n}</button>`).join("")}</div>`;
const tira = (id, n, min, max, v = 0) => `<label class="campo">${n}<input class="tira" id="${id}" type="range" min="${min}" max="${max}" value="${v}"></label>`;

const editor = (h, estilo, modo) => `
<div id="editor" data-herramienta="${h}"${estilo ? ` data-estilo="${estilo}"` : ""}${modo ? ` data-modo="${modo}"` : ""} data-fase="vacio">
  <div class="pestanas" role="group" aria-label="Herramientas">
    ${Object.entries(PESTANAS).map(([k, v]) => `<button type="button" data-elige="${k}" aria-pressed="${k === h}">${v}</button>`).join("\n      ")}
  </div>
  <div class="mesa">
    <div class="vacio sin-foto">
      <strong><span class="raton">Suelta aquí tu foto</span><span class="tactil">Elige una foto</span></strong>
      <button class="principal" type="button" data-abrir>Elegir foto</button>
      <p>JPG, PNG o WebP, hasta 20 MB.</p>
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
    <p class="nota sin-foto">Solo «Editar con IA» envía la foto a un servicio externo. Las demás herramientas trabajan en tu dispositivo.</p>
    <div class="panel con-foto" data-panel="ia" hidden>
      ${op("modo", Object.entries(MODOS))}
      <div class="campo-ia"><label class="campo">Escribe qué quieres cambiar<textarea id="texto-ia" rows="3" maxlength="2000"></textarea></label><button type="button" class="mejora" id="mejora-ia">Mejorar petición</button></div>
      ${Object.entries(IDEAS).map(([k, [ayuda, l]]) => `<div class="ideas" data-ideas="${k}" data-ayuda="${ayuda}" hidden>${l.map((i) => `<button type="button" data-idea="${i}">${i}</button>`).join("")}</div>`).join("\n      ")}
      <div id="extras" class="panel"><div id="lista-extras" class="fila"></div><button type="button" id="anade-extra">Añadir otra foto</button><input type="file" id="archivo-extra" accept="image/*" hidden></div>
      <button class="principal" type="button" id="hacer-ia">Generar</button>
      <p><span id="quedan"></span> Esta herramienta envía la foto a Cloudflare para editarla. Usa fotos tuyas o con permiso. <a href="/usos-prohibidos/">Usos prohibidos</a></p>
    </div>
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
    <div class="panel con-foto" data-panel="mejorar" hidden>
      <div class="panel" id="ajustes">
        <label class="marca-si"><input type="checkbox" id="auto" checked> Equilibrar la luz sola</label>
        ${tira("a-luz", "Luz", -50, 50)}
        ${tira("a-contraste", "Contraste", -50, 50)}
        ${tira("a-color", "Color", -70, 70)}
        ${tira("a-nitidez", "Nitidez", 0, 100)}
      </div>
      <button class="principal" type="button" id="hacer-mejorar">Aplicar</button>
    </div>
    <div class="panel con-foto" data-panel="enfocar" hidden>
      <p>¿Cómo de borrosa está?</p>
      ${op("fuerza", [["normal", "Un poco"], ["mucho", "Mucho"]])}
      <button class="principal" type="button" id="hacer-enfocar">Enfocar la foto</button>
    </div>
    <div class="panel con-foto" data-panel="colorear" hidden>
      <p>Pone color a fotos en blanco y negro. La primera vez carga unos <span data-peso="colorear"></span>.</p>
      <button class="principal" type="button" id="hacer-colorear">Poner color</button>
    </div>
    <div class="panel con-foto" data-panel="restaurar" hidden>
      <p>Limpia, enfoca y recupera el contraste de una foto antigua.</p>
      <label class="marca-si"><input type="checkbox" id="restaurar-color"> Ponerle también color</label>
      <button class="principal" type="button" id="hacer-restaurar">Restaurar la foto</button>
      <p>Para rayas y manchas, usa después «Borrar».</p>
    </div>
    <div class="panel con-foto" data-panel="estilos" hidden>
      ${op("estilo", [["anime", "Anime"], ["lapiz", "Lápiz"], ["colores", "Lápices de color"], ["comic", "Cómic"], ["videojuego", "Videojuego"]])}
      <button class="principal" type="button" id="hacer-estilo">Aplicar el estilo</button>
    </div>
    <div class="panel con-foto" data-panel="ampliar" hidden>
      <p>Formato nuevo:</p>
      ${op("formato", [["1:1", "1:1"], ["4:5", "4:5"], ["9:16", "9:16"], ["16:9", "16:9"], ["3:2", "3:2"]])}
      <p>Rellenar los bordes con:</p>
      ${op("borde", [["ia", "IA"], ["desenfocado", "Foto desenfocada"]])}
      <button class="principal" type="button" id="hacer-ampliar">Ampliar la foto</button>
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

// Cada herramienta: página, foto de antes y después, y textos.
const T = {
  escribir: { tab: "ia", grupo: "Con inteligencia artificial", url: "/editar-con-ia/", nombre: "Editar escribiendo", ej: ["cafe.jpg", "ia-editar.webp", "Una taza de café sobre una mesa de madera", "La misma taza en una mesa junto a la playa", "«Cambia el fondo por una playa al atardecer»."],
    titulo: "Editar fotos con IA escribiendo, gratis", desc: "Escribe el cambio que quieres y la IA edita tu foto. Gratis y sin registro.", h1: "Edita tu foto escribiendo", frase: "Di qué quieres cambiar con tus palabras y la IA lo hace.",
    pasos: ["Elige tu foto.", "Escribe el cambio o pulsa una idea.", "Pulsa «Generar» y compara el antes y el después."],
    consejos: ["Pide un cambio cada vez: sale mejor que varios a la vez.", "Di también lo que no debe cambiar: «mantén la misma taza».", "Para dejar la foto a buen tamaño, pasa después por «Aumentar»."],
    faq: [["¿Cuántas fotos puedo editar?", "Hasta 10 al día por persona, mientras quede cuota gratis en la web. El resto de herramientas no tienen límite."], ["¿En qué idioma escribo?", "En español funciona. Si algo no lo entiende, prueba con palabras más sencillas."]] },
  imagen: { tab: "ia", grupo: "Con inteligencia artificial", url: "/imagen-a-imagen/", nombre: "Imagen a imagen", ej: ["gato.jpg", "ia-imagen.webp", "La foto de un gato", "El mismo gato convertido en acuarela", "«Convierte la foto en una acuarela»."],
    titulo: "Imagen a imagen con IA, gratis", desc: "Transforma una imagen en otra o combina hasta tres fotos con IA. Gratis y sin registro.", h1: "Transforma una imagen en otra", frase: "Cambia el estilo de una foto o combina hasta tres en una sola imagen.",
    pasos: ["Elige la foto principal.", "Si quieres combinar, pulsa «Añadir otra foto».", "Escribe qué hacer con ellas y pulsa «Generar»."],
    consejos: ["Llama a las fotos por su orden: «pon el objeto de la segunda foto en la primera».", "Para cambiar el estilo, nombra una técnica: acuarela, óleo, papel recortado.", "Las fotos con un solo protagonista combinan mejor."],
    faq: [["¿Cuántas fotos puedo combinar?", "Tres como máximo."], ["¿Cuántas puedo hacer?", "Hasta 10 al día por persona, mientras quede cuota gratis en la web."]] },
  peinado: { tab: "ia", modo: "peinado", grupo: "Con inteligencia artificial", url: "/cambiar-peinado/", nombre: "Cambiar de peinado", ej: ["ia-persona.webp", "ia-peinado.webp", "Un hombre con el pelo corto", "El mismo hombre con el pelo largo y ondulado", "Persona creada con IA. «Pelo largo y ondulado»."],
    titulo: "Probar peinados con IA en tu foto, gratis", desc: "Mira cómo te quedaría otro corte o color de pelo antes de ir a la peluquería. Gratis y sin registro.", h1: "Prueba otro peinado en tu foto", frase: "Cortes, rizos, flequillos y colores, antes de pasar por la peluquería.",
    pasos: ["Elige una foto en la que se te vea bien la cabeza.", "Pulsa un peinado o descríbelo.", "Pulsa «Generar»."],
    consejos: ["Mejor de frente, con buena luz y sin gorro.", "Para cambiar solo el color, añade «mismo corte».", "Enséñale el resultado a tu peluquero como idea, no como promesa."],
    faq: [["¿Cambia mi cara?", "Intenta no tocarla, pero puede variar algún detalle."], ["¿Sirve con fotos de niños?", "No. Las fotos de menores no se pueden modificar así."]] },
  ropa: { tab: "ia", modo: "ropa", grupo: "Con inteligencia artificial", url: "/cambiar-ropa/", nombre: "Cambiar de ropa", ej: ["ia-persona.webp", "ia-ropa.webp", "Un hombre con camiseta", "El mismo hombre con traje azul marino", "Persona creada con IA. «Traje azul marino con camisa blanca»."],
    titulo: "Cambiar de ropa en una foto con IA, gratis", desc: "Pruébate un traje, una chaqueta o un vestido en tu foto con IA. Gratis y sin registro.", h1: "Cambia de ropa en tu foto", frase: "Pruébate un traje, una chaqueta o un vestido sin salir de casa.",
    pasos: ["Elige una foto tuya de medio cuerpo o de cuerpo entero.", "Pulsa una prenda o descríbela.", "Pulsa «Generar»."],
    consejos: ["Di el color y el tejido: «jersey de punto beige».", "Funciona mejor si los brazos no tapan la ropa.", "Usa solo fotos tuyas o de personas que te hayan dado permiso."],
    faq: [["¿Hay algo que no se pueda pedir?", "Sí. Se bloquean los desnudos, la ropa interior y de baño, y las fotos de menores."], ["¿Puedo usar la foto de otra persona?", "Solo si es adulta y te ha dado permiso."]] },
  retrato: { tab: "ia", modo: "retrato", grupo: "Con inteligencia artificial", url: "/retrato-profesional/", nombre: "Retrato profesional", ej: ["ia-persona.webp", "ia-retrato.webp", "Un hombre con camiseta", "El mismo hombre en un retrato de estudio", "Persona creada con IA. «Traje oscuro y fondo gris de estudio»."],
    titulo: "Retrato profesional con IA, gratis", desc: "Convierte una foto normal en un retrato profesional para tu currículum o LinkedIn. Gratis y sin registro.", h1: "Tu retrato profesional con IA", frase: "Convierte una foto normal en una imagen de estudio para tu currículum o tu perfil.",
    pasos: ["Elige una foto de cara, con luz suave.", "Escoge un estilo.", "Pulsa «Generar» y revisa que te reconozcas."],
    consejos: ["Una foto junto a una ventana da el mejor resultado.", "Si no se parece a ti, prueba con otra foto de partida.", "No la uses para documentos oficiales: necesitan una foto real."],
    faq: [["¿Vale para el DNI o el pasaporte?", "No. Los documentos oficiales exigen fotos sin retocar."]] },
  boda: { tab: "ia", modo: "boda", grupo: "Con inteligencia artificial", url: "/fotos-boda/", nombre: "Fotos de boda", ej: ["ia-persona.webp", "ia-boda.webp", "Un hombre con camiseta", "El mismo hombre vestido de novio en un jardín", "Persona creada con IA. «En un jardín con flores blancas»."],
    titulo: "Fotos de boda con IA, gratis", desc: "Imagina tu foto de boda en un jardín, una playa o un bosque con IA. Gratis y sin registro.", h1: "Crea tu foto de boda con IA", frase: "Imagínate de boda en un jardín, en la playa o en un bosque con luces.",
    pasos: ["Elige una foto tuya o de los dos.", "Escoge el lugar o descríbelo.", "Pulsa «Generar»."],
    consejos: ["En las fotos de pareja, que se vean bien las dos caras.", "Describe también la hora: atardecer, noche, mañana con niebla.", "Es ideal para invitaciones o para buscar ideas."],
    faq: [["¿Puedo poner a otra persona?", "Solo si es adulta y está de acuerdo."]] },
  fondo: { tab: "fondo", grupo: "Eliminar", url: "/quitar-fondo/", nombre: "Quitar fondo", ej: ["cafe.jpg", "cafe-sin-fondo.webp", "Una taza de café sobre una mesa", "La misma taza sin fondo", "La mesa desaparece y la taza queda recortada.", 1],
    titulo: "Quitar el fondo de una foto con IA, gratis", desc: "Quita el fondo de tus fotos gratis y descárgalas en PNG transparente. Sin registro y sin subir la foto.", h1: "Quita el fondo de tu foto", frase: "Descárgala en PNG transparente o ponle un color, otra foto o el fondo desenfocado.",
    pasos: ["Elige una foto en JPG, PNG o WebP.", "Pulsa «Quitar el fondo» y espera al recorte.", "Elige qué poner detrás y descárgala."],
    consejos: ["Funciona mejor si el protagonista destaca sobre el fondo y hay buena luz.", "El pelo suelto, el cristal y las sombras son lo más difícil de recortar.", "Descarga en PNG para conservar la transparencia. En JPG, el fondo se vuelve blanco."],
    faq: [["¿En qué formato se descarga?", "En PNG con el fondo transparente, o en JPG si le pones un fondo."], ["¿Baja la calidad de la foto?", "No. La foto conserva su tamaño, hasta 16 megapíxeles. Las más grandes se reducen un poco al abrirlas."]] },
  cambiarFondo: { tab: "fondo", grupo: "Eliminar", url: "/cambiar-fondo/", nombre: "Cambiar fondo", ej: ["cafe.jpg", "cambiar-fondo.webp", "Una taza de café sobre una mesa", "La misma taza sobre un fondo de color", "La misma taza, sobre un fondo de color."],
    titulo: "Cambiar el fondo de una foto con IA, gratis", desc: "Cambia el fondo de tu foto por un color, otra imagen o el fondo desenfocado. Gratis y sin registro.", h1: "Cambia el fondo de tu foto", frase: "Recorta al protagonista y ponle detrás un color, otra foto o el mismo fondo desenfocado.",
    pasos: ["Elige tu foto y pulsa «Quitar el fondo».", "Escoge blanco, un color, desenfocado u otra foto.", "Prueba varios fondos sin volver a empezar y descarga el que más te guste."],
    consejos: ["Para vender en internet, el blanco es el más seguro.", "Si usas otra foto de fondo, elige una con una luz parecida.", "«Desenfocado» imita el efecto retrato de una cámara."],
    faq: [["¿Puedo usar una foto mía como fondo?", "Sí. Pulsa «Otra foto» y elígela. Se ajusta sola al tamaño."], ["¿Tengo que recortar otra vez para probar otro fondo?", "No. El recorte se guarda y cambias de fondo al momento."]] },
  borrar: { tab: "borrar", grupo: "Eliminar", url: "/borrar-objetos/", nombre: "Borrar objetos", ej: ["borrar-antes.webp", "borrar-despues.webp", "Una taza de café con una cucharilla", "La misma taza sin la cucharilla", "La cucharilla se borra y el plato se completa."],
    titulo: "Borrar objetos de una foto con IA, gratis", desc: "Pinta sobre lo que sobra en tu foto y la IA lo borra y rellena el hueco. Gratis, sin registro y sin subir la foto.", h1: "Borra lo que sobra en tu foto", frase: "Pinta por encima de un objeto, un cable o un cartel y la IA rellena el hueco.",
    pasos: ["Elige una foto y ajusta el tamaño del pincel.", "Pinta por encima de lo que quieres borrar.", "Pulsa «Borrar lo pintado». Si queda algún resto, repite sobre él."],
    consejos: ["Pinta un poco más allá del borde e incluye la sombra del objeto.", "Usa «Mejor calidad» si el objeto es grande o toca otras cosas.", "Si hay muchas cosas que borrar, ve poco a poco."],
    faq: [["¿Puedo borrar varias cosas a la vez?", "Sí. Pinta sobre todas ellas y se rellenan en la misma pasada."]] },
  magico: { tab: "borrar", grupo: "Eliminar", url: "/borrador-magico/", nombre: "Borrador mágico", ej: ["cohete.jpg", "magico.webp", "Un cohete con torres a los lados", "El cohete sin una de las torres", "Una torre desaparece y queda solo el cielo."],
    titulo: "Borrador mágico para fotos, gratis", desc: "Pasa el borrador mágico por tu foto y haz desaparecer lo que no quieras ver. Gratis y sin registro.", h1: "Borrador mágico para tus fotos", frase: "Pasa el dedo o el ratón por encima y desaparece, como si nunca hubiera estado.",
    pasos: ["Abre tu foto.", "Pasa el borrador por encima de lo que molesta.", "Pulsa «Borrar lo pintado» y compara el antes y el después."],
    consejos: ["En el móvil, usa un pincel pequeño y ve por partes.", "Los cielos, paredes y suelos son los que mejor quedan.", "¿No te convence? Pulsa «Deshacer» y pinta una zona algo mayor."],
    faq: [["¿En qué se diferencia de borrar objetos?", "Es la misma herramienta. Mucha gente la conoce con este nombre."]] },
  marca: { tab: "borrar", grupo: "Eliminar", url: "/quitar-marca-agua/", nombre: "Quitar marcas de agua", ej: ["marca-antes.webp", "marca-despues.webp", "Un gato con la palabra MUESTRA encima", "El mismo gato sin el texto", "El texto se borra y el pelo se reconstruye."],
    titulo: "Quitar marcas de agua, fechas y textos de tus fotos, gratis", desc: "Borra la marca de agua, la fecha o un texto de tus propias fotos. Gratis, sin registro y sin subirlas.", h1: "Quita marcas de agua, fechas y textos", frase: "Para fotos tuyas o con permiso: la fecha de la cámara, el logo de una app o tu propia marca antigua.",
    pasos: ["Elige una foto tuya.", "Pinta sobre las letras o el logo.", "Pulsa «Borrar lo pintado» y descárgala."],
    consejos: ["En textos finos, pinta solo las letras y no todo el rectángulo.", "«Mejor calidad» respeta más la textura que hay debajo.", "Los textos sobre caras son los más difíciles."],
    faq: [["¿Puedo quitar la marca de una foto de otra persona?", "Solo si tienes permiso de quien la hizo. Quitarla sin permiso puede ser ilegal."]] },
  piel: { tab: "borrar", grupo: "Eliminar", url: "/quitar-imperfecciones/", nombre: "Quitar imperfecciones", 
    titulo: "Quitar granos y manchas de una foto, gratis", desc: "Borra granos, motas y pequeñas marcas de tus fotos conservando la textura. Gratis y sin registro.", h1: "Quita imperfecciones de tus fotos", frase: "Toca un grano, una mota de polvo o una mancha y desaparece, sin difuminar el resto de la foto.",
    pasos: ["Abre la foto y elige un pincel pequeño.", "Toca encima de cada marca.", "Pulsa «Borrar lo pintado»."],
    consejos: ["Pinta solo la marca: cuanto menos toques, más natural queda.", "El modo «Rápido» es suficiente para detalles pequeños.", "También sirve para motas de polvo en fotos escaneadas."],
    faq: [["¿Alisa la piel de toda la cara?", "No. Solo cambia lo que pintas, así que la piel conserva su textura."]] },
  mejorar: { tab: "mejorar", grupo: "Mejorar y restaurar", url: "/mejorar-foto/", nombre: "Mejorar foto", ej: ["mejorar-antes.webp", "mejorar-despues.webp", "Una taza de café apagada y oscura", "La misma foto con mejor luz y color", "La foto gana luz, contraste y color."],
    titulo: "Mejorar una foto gratis: luz, color y nitidez", desc: "Mejora la luz, el contraste, el color y la nitidez de tus fotos con un clic. Gratis y sin registro.", h1: "Mejora tu foto en un clic", frase: "La luz se equilibra sola al abrirla. Después ajusta el color, el contraste y la nitidez a tu gusto.",
    pasos: ["Abre tu foto: verás la mejora automática al momento.", "Mueve los controles hasta que te guste.", "Pulsa «Aplicar» y descárgala."],
    consejos: ["Un poco de contraste y de color suele bastar.", "Demasiada nitidez saca ruido en fotos de noche.", "Si la foto ya está bien de luz, desmarca «Equilibrar la luz sola»."],
    faq: [["¿Se ve el resultado antes de aplicarlo?", "Sí, la foto cambia mientras mueves los controles."]] },
  enfocar: { tab: "enfocar", grupo: "Mejorar y restaurar", url: "/enfocar-foto/", nombre: "Enfocar foto", ej: ["enfocar-antes.webp", "enfocar-despues.webp", "Un gato borroso", "El mismo gato, nítido", "Los ojos y los bigotes vuelven a verse nítidos."],
    titulo: "Enfocar una foto borrosa con IA, gratis", desc: "Recupera la nitidez de una foto borrosa o desenfocada con IA. Gratis, sin registro y sin subirla.", h1: "Enfoca una foto borrosa", frase: "La IA redibuja los bordes y las texturas para que la foto vuelva a verse nítida.",
    pasos: ["Elige la foto borrosa.", "Indica si está un poco o muy borrosa.", "Pulsa «Enfocar la foto» y compara."],
    consejos: ["Funciona mejor con un desenfoque suave que con fotos muy movidas.", "Si «Un poco» no basta, deshaz y prueba «Mucho».", "En caras muy pequeñas la IA puede inventar rasgos."],
    faq: [["¿Cambia el tamaño de la foto?", "No. Para hacerla más grande usa «Aumentar»."]] },
  aumentar: { tab: "aumentar", grupo: "Mejorar y restaurar", url: "/aumentar-resolucion/", nombre: "Aumentar resolución", ej: ["ojo-antes.webp", "ojo-despues.webp", "El ojo de un gato, borroso", "El mismo ojo, más nítido", "El pelo y el ojo ganan detalle al pasar a 4x."],
    titulo: "Aumentar la resolución de una foto con IA, gratis", desc: "Aumenta tus fotos 2x o 4x con IA y recupera nitidez. Gratis, sin registro y sin subir la foto.", h1: "Aumenta la resolución de tu foto", frase: "Haz tus fotos 2 o 4 veces más grandes, con bordes más limpios y más detalle.",
    pasos: ["Elige la foto que se ve pequeña.", "Escoge 2x o 4x.", "Pulsa «Aumentar resolución» y descárgala cuando termine."],
    consejos: ["Está pensada para fotos pequeñas. Las de un móvil reciente ya tienen resolución de sobra.", "Deja la pestaña abierta mientras trabaja: las fotos medianas pueden tardar varios minutos.", "La IA inventa el detalle que falta. En textos y caras muy pequeñas puede equivocarse."],
    faq: [["¿Cuál es el tamaño máximo?", "El resultado puede llegar a 16 megapíxeles, el máximo que aguantan muchos móviles."], ["¿Por qué tarda más que las otras herramientas?", "Porque trabaja la foto trozo a trozo. En ordenadores con una tarjeta gráfica compatible va mucho más rápido."]] },
  restaurar: { tab: "restaurar", grupo: "Mejorar y restaurar", url: "/restaurar-fotos/", nombre: "Restaurar fotos", ej: ["restaurar-antes.webp", "restaurar-despues.webp", "Una foto antigua, borrosa y descolorida", "La misma foto, limpia y con color", "Una foto gastada recupera nitidez, contraste y color."],
    titulo: "Restaurar fotos antiguas con IA, gratis", desc: "Recupera fotos antiguas: más nitidez, más contraste y color si quieres. Gratis y sin que la foto salga de tu dispositivo.", h1: "Restaura tus fotos antiguas", frase: "Limpia el grano, recupera el contraste y, si quieres, ponle color. Tus recuerdos no salen de tu dispositivo.",
    pasos: ["Escanea la foto o hazle una foto con buena luz.", "Marca si quieres ponerle color y pulsa «Restaurar la foto».", "Usa «Borrar» para las rayas y las manchas."],
    consejos: ["Al fotografiarla, evita los reflejos y ponte justo encima.", "Restaura primero y quita las rayas después.", "Los colores son una propuesta de la IA, no los reales."],
    faq: [["¿Quita las rayas sola?", "No. Pinta sobre ellas en «Borrar» y la IA las rellena."], ["¿Puede cambiar las caras?", "En caras pequeñas o muy borrosas puede inventar algún rasgo. Guarda siempre la original."]] },
  colorear: { tab: "colorear", grupo: "Mejorar y restaurar", url: "/colorear-fotos/", nombre: "Colorear fotos", ej: ["colorear-antes.webp", "colorear-despues.webp", "Una taza de café en blanco y negro", "La misma foto en color", "El color lo ha puesto la IA, a partir de la foto en gris."],
    titulo: "Colorear fotos en blanco y negro con IA, gratis", desc: "Pon color a tus fotos en blanco y negro con IA. Gratis, sin registro y sin subirlas.", h1: "Pon color a tus fotos en blanco y negro", frase: "La IA reconoce lo que hay en la foto y propone colores naturales, sin tocar el detalle.",
    pasos: ["Elige una foto en blanco y negro.", "Pulsa «Poner color».", "Si quieres, ajusta el tono en «Mejorar»."],
    consejos: ["Las fotos con buen contraste dan colores más vivos.", "La piel, el cielo y las plantas suelen salir muy bien.", "Los colores de la ropa o de los objetos pueden no ser los reales."],
    faq: [["¿Funciona con fotos en color?", "Sí. Ignora sus colores y propone otros nuevos."]] },
  anime: { tab: "estilos", estilo: "anime", grupo: "Transformar", url: "/foto-a-anime/", nombre: "Foto a anime", ej: ["gato.jpg", "anime.webp", "La foto de un gato", "El gato en estilo anime", "Un gato convertido en dibujo."],
    titulo: "Convertir una foto en anime con IA, gratis", desc: "Convierte tu foto en un dibujo de estilo anime. Gratis, sin registro y sin subir la foto.", h1: "Convierte tu foto en anime", frase: "Retratos, mascotas y paisajes con aspecto de dibujo pintado a mano.",
    pasos: ["Elige una foto.", "Deja marcado «Anime» y pulsa «Aplicar el estilo».", "Prueba los otros estilos si te apetece."],
    consejos: ["Los retratos de cerca son los que mejor quedan.", "Las fotos con poca luz salen más apagadas: mejóralas antes.", "Prueba a quitar el fondo primero para hacerte un avatar."],
    faq: [["¿Sirve para fotos de grupo?", "Sí, aunque las caras pequeñas pierden detalle."]] },
  boceto: { tab: "estilos", estilo: "lapiz", grupo: "Transformar", url: "/foto-a-boceto/", nombre: "Foto a boceto", ej: ["gato.jpg", "boceto.webp", "La foto de un gato", "El gato dibujado a lápiz", "La foto pasa a ser un dibujo a lápiz."],
    titulo: "Convertir una foto en dibujo a lápiz, gratis", desc: "Convierte tu foto en un boceto a lápiz o con lápices de color. Gratis y sin registro.", h1: "Convierte tu foto en un dibujo a lápiz", frase: "En blanco y negro o con lápices de color, listo en segundos.",
    pasos: ["Elige una foto.", "Escoge «Lápiz» o «Lápices de color».", "Pulsa «Aplicar el estilo» y descárgalo."],
    consejos: ["Las fotos con líneas claras dan los mejores dibujos.", "Quita el fondo antes para que quede solo la figura.", "Si lo vas a imprimir, aumenta después la resolución."],
    faq: [["¿Puedo imprimirlo para colorear?", "Sí. El modo «Lápiz» deja el fondo casi blanco."]] },
  juego: { tab: "estilos", estilo: "videojuego", grupo: "Transformar", url: "/filtro-videojuego/", nombre: "Estilo videojuego", ej: ["cafe.jpg", "videojuego.webp", "La foto de una taza de café", "La taza con aspecto de videojuego", "Colores planos y contornos marcados."],
    titulo: "Filtro de videojuego y cómic para fotos, gratis", desc: "Dale a tu foto el aspecto de la portada de un videojuego o de un cómic. Gratis y sin registro.", h1: "Tu foto con aspecto de videojuego", frase: "Colores planos, contraste fuerte y contornos marcados, como en una pantalla de carga.",
    pasos: ["Elige una foto con buena luz.", "Escoge «Videojuego» o «Cómic».", "Pulsa «Aplicar el estilo»."],
    consejos: ["Funciona muy bien con coches, calles y retratos de medio cuerpo.", "«Cómic» marca más las líneas negras.", "Sube un poco el color en «Mejorar» para un resultado más llamativo."],
    faq: [["¿Inventa objetos o cambia la cara?", "No. Redibuja lo que ya hay en la foto."]] },
  ampliar: { tab: "ampliar", grupo: "Transformar", url: "/ampliar-foto/", nombre: "Ampliar bordes", ej: ["cafe.jpg", "ampliar.webp", "Una taza de café en horizontal", "La misma foto en vertical, con más mesa", "De horizontal a vertical, sin recortar nada.", 2],
    titulo: "Ampliar los bordes de una foto con IA, gratis", desc: "Cambia el formato de tu foto sin recortarla: la IA inventa lo que falta alrededor. Gratis y sin registro.", h1: "Amplía los bordes de tu foto", frase: "Pasa de horizontal a vertical, o a cuadrada, sin recortar. La IA continúa el fondo.",
    pasos: ["Elige la foto y el formato nuevo.", "Escoge si rellenar con IA o con la foto desenfocada.", "Pulsa «Ampliar la foto»."],
    consejos: ["Los fondos sencillos, como cielo, pared o mesa, dan el mejor resultado.", "Si falta mucho por rellenar, prueba primero con 4:5 o 1:1.", "9:16 es el formato de las historias y los vídeos cortos."],
    faq: [["¿La IA puede dibujar cosas nuevas?", "No. Continúa el fondo que ya hay, sin inventar objetos."]] },
};
const CREAR = { grupo: "Con inteligencia artificial", url: "/crear-imagen/", nombre: "Crear imagen" };
const GIF = { grupo: "Transformar", url: "/crear-gif/", nombre: "Crear GIF" };

const parejaDe = (t) => `<div class="pareja"><img src="/fotos/${t.ej[0]}" alt="${t.ej[2]}" loading="lazy" width="600" height="400"><img${t.ej[5] ? ` class="${t.ej[5] === 2 ? "entera" : "recorte"}"` : ""} src="/fotos/${t.ej[1]}" alt="${t.ej[3]}" loading="lazy" width="600" height="400"></div>`;
const ficha = (t) => `<figure>${t.ej ? parejaDe(t) : ""}<figcaption><a href="${t.url}">${t.nombre}.</a> ${t.ej ? t.ej[4] : t.frase}</figcaption></figure>`;
const preguntas = (l) => `<section><h2>Preguntas frecuentes</h2>${l.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}</section>`;
const PRIVIA = ["¿Dónde va mi foto?", "Se envía reducida a Cloudflare, que la edita y te devuelve el resultado. Nosotros no la guardamos. Las demás herramientas de la web trabajan en tu dispositivo."];
const PRIV = ["¿Dónde va mi foto?", "A ningún sitio. La IA trabaja en tu propio dispositivo, dentro del navegador. La foto no se envía ni se guarda en ningún servidor."];
const GRATIS = ["¿Es gratis?", "Sí. No hay límite de fotos ni hace falta registrarse, y el resultado no lleva marca de agua."];
const MARCA = " | Cuarto oscuro";

function herramienta(k) {
  const d = T[k], otras = Object.values(T).filter((x) => x !== d && x.ej && (x.grupo === d.grupo)).slice(0, 3);
  const mas = Object.values(T).filter((x) => x !== d && x.ej && x.grupo !== d.grupo && !otras.includes(x));
  return { url: d.url, titulo: d.titulo + MARCA, desc: d.desc, cuerpo: `
<div class="entrada"><h1>${d.h1}</h1><p>${d.frase}</p></div>
${editor(d.tab, d.estilo, d.modo)}
<section class="dos"><div><h2>Cómo se hace</h2><ol class="pasos">${d.pasos.map((p) => `<li>${p}</li>`).join("")}</ol></div>
<div>${d.ej ? `<figure>${parejaDe(d)}<figcaption>${d.ej[4]}</figcaption></figure>` : `<h2>Para que salga bien</h2><ul class="lista">${d.consejos.map((p) => `<li>${p}</li>`).join("")}</ul>`}</div></section>
${d.ej ? `<section><h2>Para que salga bien</h2><ul class="lista">${d.consejos.map((p) => `<li>${p}</li>`).join("")}</ul></section>` : ""}
${preguntas(d.tab === "ia" ? [...d.faq, PRIVIA] : [...d.faq, GRATIS, PRIV])}
<!--solo-es--><section><h2>Otras herramientas</h2><div class="grupo">${[...otras, ...mas].slice(0, 4).map(ficha).join("")}</div><p style="margin-top:1.5rem"><a href="/herramientas/">Ver todas las herramientas</a></p></section><!--/solo-es-->` };
}

const grupos = () => [...new Set(Object.values(T).map((t) => t.grupo))].map((g) => `<section><h2>${g}</h2><div class="grupo">${Object.values(T).filter((t) => t.grupo === g).map(ficha).join("")}${g === CREAR.grupo ? `<figure><div class="pareja uno"><img src="/fotos/ia-crear.webp" alt="Un faro en una costa con niebla al amanecer, creado con IA" loading="lazy" width="600" height="400"></div><figcaption><a href="${CREAR.url}">Crear imagen.</a> Escribe lo que imaginas y la IA lo crea.</figcaption></figure>` : ""}${g === GIF.grupo ? `<figure><div class="pareja uno"><img src="/fotos/gif.gif" alt="Un gato que pasa de foto a dibujo" loading="lazy" width="600" height="400"></div><figcaption><a href="${GIF.url}">Crear GIF.</a> Junta varias fotos en una animación.</figcaption></figure>` : ""}</div></section>`).join("");

const paginas = [
  { url: "/", titulo: "Editor de fotos con IA, gratis y sin registro" + MARCA, desc: "Edita tus fotos escribiendo, quita fondos, borra objetos, enfoca y restaura con IA. Gratis, sin registro y sin marcas de agua.", cuerpo: `
<div class="portada"><div class="entrada"><h1>Editor de fotos con IA, gratis y online</h1><p>Escribe el cambio que quieres, quita fondos, borra objetos, enfoca o restaura. Sin registro y sin marcas de agua.</p><p><a class="boton principal" href="#editor">Editar una foto gratis</a></p></div>
<figure>${parejaDe(T.retrato)}<figcaption>Persona creada con IA.</figcaption></figure></div>
${editor("ia")}
<section><h2>Por qué usar Cuarto oscuro</h2><div class="tres"><div><h3>Gratis y sin registro</h3><p>Entras, editas y descargas. Sin cuenta, sin tarjeta y sin marca de agua.</p></div><div><h3>Tus fotos, en tu dispositivo</h3><p>La mayoría de herramientas funcionan dentro de tu navegador. Solo las de «Editar con IA» envían la foto, y te lo decimos antes.</p></div><div><h3>Todo en un sitio</h3><p>Puedes quitar el fondo, enfocar y cambiar el estilo de la misma foto sin volver a subirla.</p></div></div></section>
<section><h2>Cómo se edita una foto</h2><ol class="pasos"><li>Elige una foto de tu móvil u ordenador.</li><li>Escribe qué quieres cambiar o escoge una herramienta.</li><li>Compara el antes y el después, y descárgala.</li></ol></section>
<!--solo-es-->${grupos()}<!--/solo-es-->
${preguntas([["¿De verdad es gratis?", "Sí. Las herramientas que funcionan en tu dispositivo no tienen límite. «Editar con IA» y «Crear imagen» permiten hasta 10 imágenes al día por persona, mientras quede cuota gratis en la web."], ["¿Dónde van mis fotos?", "Con la mayoría de herramientas, a ningún sitio: trabajan en tu navegador. «Editar con IA» envía la foto reducida a Cloudflare, que devuelve el resultado. Nosotros no guardamos ninguna."], ["¿Funciona en el móvil?", "Sí, en móviles y tabletas recientes. En los más antiguos puede tardar bastante o quedarse sin memoria con fotos grandes."], ["¿Por qué algunas herramientas tardan la primera vez?", "Porque el navegador carga la herramienta: 46 MB para quitar fondos, 62 MB para ampliar bordes y 78 MB para colorear. No instalas nada, y después va mucho más rápido."], ["¿Puedo usar las fotos para vender?", "Sí, si la foto original es tuya o tienes permiso para usarla."]])}
<section class="cierre"><h2>Mejores fotos con menos esfuerzo</h2><a class="boton principal" href="#editor">Empezar ahora</a></section>` },
  { url: "/herramientas/", titulo: "Todas las herramientas para editar fotos con IA" + MARCA, desc: "Todas las herramientas gratuitas de Cuarto oscuro: quitar fondos, borrar objetos, enfocar, colorear, restaurar, estilos y GIF.", cuerpo: `
<div class="entrada"><h1>Todas las herramientas</h1><p>Todas son gratis y puedes usar varias sobre la misma foto.</p></div>${grupos()}` },
  ...Object.keys(T).map(herramienta),
  { url: "/crear-imagen/", script: "crear", titulo: "Crear imágenes con IA gratis desde un texto" + MARCA, desc: "Escribe lo que imaginas y la IA crea la imagen. Gratis, sin registro y sin marca de agua.", cuerpo: `
<div class="entrada"><h1>Crea imágenes con IA</h1><p>Escribe lo que imaginas y la IA lo convierte en imagen.</p></div>
<div id="gif">
  <label class="campo">¿Qué quieres ver?<textarea id="texto" rows="3" maxlength="800" placeholder="Un faro en una costa con niebla al amanecer"></textarea></label>
  <button type="button" class="mejora" id="mejora">Mejorar petición</button>
  <div class="ideas">${["Un faro en una costa con niebla al amanecer", "Un zorro leyendo en una biblioteca acogedora", "Una ciudad flotante entre nubes rosas", "Una mesa con desayuno junto a una ventana con lluvia"].map((i) => `<button type="button" data-idea="${i}">${i}</button>`).join("")}</div>
  <div class="dos junto"><div><p>Estilo</p>${op("estilo", [["", "Libre"], ["photorealistic photograph", "Fotografía"], ["anime illustration", "Anime"], ["watercolor painting", "Acuarela"], ["3D render", "3D"], ["cinematic film still", "Cine"], ["pixel art", "Píxel"]])}</div>
  <div><p>Formato</p><div class="fila">${["1:1", "4:5", "9:16", "16:9", "3:2"].map((f) => `<button type="button" data-forma="${f}">${f}</button>`).join("")}</div></div></div>
  <div class="fila"><button class="principal" type="button" id="generar" style="flex:0 1 auto">Crear imagen</button></div>
  <progress id="espera" hidden aria-label="Creando la imagen"></progress>
  <p id="mensaje" role="status"></p><p class="nota"><span id="quedan"></span> El texto se envía a Cloudflare para crear la imagen. <a href="/usos-prohibidos/">Usos prohibidos</a></p>
  <div id="creadas" class="grupo" hidden></div>
</div>
<section><h2>Para que salga bien</h2><ul class="lista"><li>Di qué se ve, dónde, con qué luz y en qué estilo.</li><li>Los textos dentro de la imagen suelen salir mal. Añádelos después.</li><!--solo-es--><li>Las encontrarás después en <a href="/mis-creaciones/">Mis creaciones</a>.</li><!--/solo-es--></ul></section>
${preguntas([["¿Cuántas imágenes puedo crear?", "Hasta 10 al día por persona, sumando las de «Editar con IA», mientras quede cuota gratis en la web."], ["¿Hay algo que no se pueda pedir?", "Sí. Se bloquean los desnudos y el contenido sexual, violento o humillante."], ["¿Puedo usarlas donde quiera?", "Sí, salvo para engañar o hacer daño a alguien. Es buena idea decir que están hechas con IA."]])}` },
  { url: "/crear-gif/", script: "gif", titulo: "Crear un GIF con fotos, gratis" + MARCA, desc: "Convierte varias fotos en un GIF animado. Gratis, sin registro y sin subir las fotos.", cuerpo: `
<div class="entrada"><h1>Crea un GIF con tus fotos</h1><p>Elige entre 2 y 40 fotos, ordénalas y descarga la animación.</p></div>
<div id="gif">
  <div class="fila"><button class="principal" type="button" id="anadir" style="flex:0 1 auto">Elegir fotos</button></div>
  <ul id="tira-fotos" aria-label="Fotos del GIF"></ul>
  <div class="controles">
    <label class="campo"><span>Cada foto dura <output id="v-tiempo">0,5</output> s</span><input class="tira" id="tiempo" type="range" min="1" max="30" value="5"></label>
    <label class="campo">Tamaño<select id="tamano"><option value="320">Pequeño (320 px)</option><option value="480" selected>Mediano (480 px)</option><option value="720">Grande (720 px)</option></select></label>
    <label class="campo">Formato<select id="forma"><option value="0">Como la primera foto</option><option value="1">Cuadrado</option><option value="0.5625">Vertical 9:16</option><option value="1.7778">Horizontal 16:9</option></select></label>
  </div>
  <label class="marca-si"><input type="checkbox" id="vuelta"> Ir y volver</label>
  <div class="fila"><button class="principal" type="button" id="crear" style="flex:0 1 auto" disabled>Crear GIF</button></div>
  <p id="mensaje" role="status"></p>
  <div id="resultado" hidden><img alt="Tu GIF"><a class="boton principal" id="bajar" download="cuarto-oscuro.gif">Descargar GIF</a></div>
  <input type="file" id="archivos" accept="image/*" multiple hidden>
</div>
<section><h2>Para que salga bien</h2><ul class="lista"><li>Usa fotos del mismo formato para que no se recorten.</li><li>Para una animación fluida, baja el tiempo a 0,1 o 0,2 segundos.</li><li>Si pesa demasiado para enviarlo, elige un tamaño menor.</li></ul></section>
${preguntas([["¿Puedo hacer un GIF de un vídeo?", "Todavía no. De momento solo funciona con fotos."], GRATIS, PRIV])}` },
  { url: "/mis-creaciones/", script: "creaciones", titulo: "Mis creaciones" + MARCA, desc: "Las fotos que has editado en Cuarto oscuro, guardadas solo en tu navegador.", cuerpo: `
<div class="entrada"><h1>Mis creaciones</h1><p>Tus últimas 40 imágenes. Se guardan solo en este navegador: nadie más puede verlas, y se pierden si borras los datos de navegación.</p></div>
<div class="fila" style="margin-bottom:1.5rem"><label class="marca-si" style="flex:0 1 auto"><input type="checkbox" id="guardar" checked> Guardar lo que edite</label><button type="button" id="borrar-todo" style="flex:0 1 auto" hidden>Borrar todas</button></div>
<p id="aviso" role="status"></p><p id="sin-nada">Aún no hay nada. <a href="/#editor">Edita tu primera foto</a> y aparecerá aquí.</p>
<div id="creaciones"></div>` },
  { url: "/como-funciona/", titulo: "Cómo funciona" + MARCA, desc: "Cómo edita tus fotos Cuarto oscuro sin subirlas a un servidor, qué se carga y qué modelos de IA usa.", cuerpo: `
<article class="texto"><h1>Cómo funciona</h1><p>La mayoría de herramientas editan tus fotos dentro del navegador: en vez de enviar la foto a un servidor, traen la IA a tu dispositivo. «Editar con IA» y «Crear imagen» necesitan un modelo mucho más grande, así que usan un servicio de Cloudflare.</p>
<h2>Qué se carga</h2><p>Cada herramienta se carga la primera vez que eliges una foto para ella y queda guardada en el navegador. Si borras los datos de navegación, se cargará otra vez.</p>
<h2>Límites</h2><ul class="lista"><li>Archivos de hasta 20 MB y resultados de hasta 16 megapíxeles.</li><li>El estilo anime y los demás estilos trabajan a menos resolución que la foto original.</li><li>No hay límite de fotos en las herramientas que trabajan en tu dispositivo.</li><li>«Editar con IA» y «Crear imagen»: hasta 10 imágenes al día por persona, mientras quede cuota gratis en la web. El resultado tiene cerca de 1 megapíxel.</li><li>La velocidad depende de tu dispositivo.</li></ul>
<h2>Modelos y créditos</h2><ul class="lista"><li><strong>Editar con IA y crear imagen:</strong> <a href="https://bfl.ai">FLUX.2 [klein]</a> de Black Forest Labs, en Cloudflare Workers AI.</li><li><strong>Quitar fondo:</strong> <a href="https://github.com/xuebinqin/DIS">IS-Net</a>, licencia Apache 2.0.</li><li><strong>Borrar y ampliar:</strong> <a href="https://github.com/Picsart-AI-Research/MI-GAN">MI-GAN</a>, licencia MIT, y <a href="https://github.com/advimman/lama">LaMa</a>, licencia Apache 2.0.</li><li><strong>Aumentar, enfocar y restaurar:</strong> <a href="https://github.com/xinntao/Real-ESRGAN">Real-ESRGAN</a>, licencia BSD 3-Clause.</li><li><strong>Colorear:</strong> <a href="https://github.com/piddnad/DDColor">DDColor</a>, licencia Apache 2.0.</li><li><strong>Anime:</strong> <a href="https://github.com/bryandlee/animegan2-pytorch">AnimeGAN2 para PyTorch</a>, licencia MIT.</li><li><strong>GIF:</strong> <a href="https://github.com/mattdesl/gifenc">gifenc</a>, licencia MIT.</li><li><strong>Motor:</strong> <a href="https://github.com/microsoft/onnxruntime">ONNX Runtime Web</a>, licencia MIT.</li><li><strong>Letra:</strong> <a href="https://github.com/Familjen-Sthlm/Familjen-Grotesk">Familjen Grotesk</a>, licencia OFL 1.1.</li><li><strong>Fotos de prueba:</strong> dominio público (CC0), de Rachel Michetti, Stéfan van der Walt y SpaceX.</li></ul><p>Varios modelos se han comprimido para que carguen más rápido.</p></article>` },
  { url: "/privacidad/", titulo: "Privacidad" + MARCA, desc: "Qué pasa con tus fotos y tus datos en Cuarto oscuro.", cuerpo: `
<article class="texto"><h1>Privacidad</h1><p>Con la mayoría de herramientas, tus fotos no salen de tu dispositivo. Solo «Editar con IA» y «Crear imagen» usan un servicio externo. Nosotros no guardamos ninguna foto.</p>
<h2>Editar con IA y crear imagen</h2><p>Al pulsar el botón, la foto reducida y el texto que escribes se envían a Cloudflare. «Mejorar petición» envía solo el texto. Cloudflare revisa que se puedan usar, crea el resultado y lo devuelve. Cloudflare indica que no conserva los datos que pasan por estos modelos. Para contar las imágenes de cada persona se guarda, durante dos días, un código creado a partir de la dirección IP, que no permite ver la dirección.</p>
<h2>Qué datos se tratan</h2><p>No hay cuentas, cookies, publicidad ni herramientas de análisis. Para mostrarte la web y cargar las herramientas, estos servicios reciben tu dirección IP y datos técnicos del navegador, como ocurre en cualquier web:</p><ul class="lista"><li><strong>Cloudflare</strong>, cuando usas «Editar con IA» o «Crear imagen».</li><li><strong>Vercel</strong>, donde está alojada la web y la mayoría de las herramientas.</li><li><strong>jsDelivr</strong>, de donde se carga el motor de IA.</li><li><strong>Hugging Face</strong>, de donde se carga la herramienta de quitar fondo.</li></ul>
<h2>Qué se guarda en tu navegador</h2><p>Las herramientas que ya has usado, para no cargarlas otra vez, el modo claro u oscuro y tus últimas 40 imágenes, en <a href="/mis-creaciones/">Mis creaciones</a>. Ahí puedes borrarlas o dejar de guardarlas. En un ordenador compartido, desactívalo. También puedes borrarlo todo desde los ajustes de tu navegador, en los datos de esta web.</p>
<h2>Cambios</h2><p>Si otra herramienta necesita enviar la foto a un servicio externo, se avisará antes de usarla.</p><p data-contacto hidden></p></article>` },
  { url: "/usos-prohibidos/", titulo: "Usos prohibidos" + MARCA, desc: "Lo que no se puede hacer con las herramientas de Cuarto oscuro.", cuerpo: `
<article class="texto"><h1>Usos prohibidos</h1><p>Estas normas valen para todas las herramientas. Las de inteligencia artificial, además, revisan cada petición de forma automática y bloquean las que no las cumplen.</p>
<h2>Está prohibido</h2><ul class="lista"><li>Crear desnudos o contenido sexual de cualquier persona, real o inventada.</li><li>Cambiar la ropa, el pelo o el aspecto de menores, o crear cualquier contenido sexual en el que aparezcan.</li><li>Editar fotos de otras personas sin su permiso.</li><li>Humillar, acosar, amenazar o chantajear a alguien.</li><li>Hacer pasar una imagen falsa por real para engañar, desinformar o acusar a una persona.</li><li>Falsificar documentos, facturas, pruebas o carnés.</li><li>Quitar marcas de agua o firmas de fotos ajenas sin permiso de su autor.</li><li>Mostrar violencia extrema, autolesiones o mensajes de odio.</li></ul>
<h2>Si una petición se bloquea por error</h2><p>El control automático puede equivocarse. Prueba a escribirlo de otra manera o con otra foto.</p>
<h2>Tu responsabilidad</h2><p>Quien usa la herramienta es responsable de las fotos que sube y de lo que hace con el resultado. Algunas de estas conductas son delito.</p><p data-contacto hidden></p></article>` },
  { url: "/condiciones/", titulo: "Condiciones de uso" + MARCA, desc: "Condiciones de uso de Cuarto oscuro.", cuerpo: `
<article class="texto"><h1>Condiciones de uso</h1><p>Cuarto oscuro es gratis. Al usarlo aceptas estas condiciones.</p>
<h2>Tus fotos</h2><ul class="lista"><li>Las fotos que editas y los resultados siguen siendo tuyos.</li><li>Usa solo fotos tuyas o con permiso de su autor y de quien aparece en ellas.</li><li>No borres marcas de agua ni firmas de fotos ajenas sin permiso.</li><li>No uses la web para engañar, acosar ni humillar a nadie, ni para crear desnudos o contenido sexual.</li><li>No cambies la ropa, el pelo ni el aspecto de menores.</li></ul>
<h2>Resultados</h2><p>La IA puede equivocarse. Revisa la foto antes de usarla y guarda siempre la original. La web se ofrece tal como es, sin garantía de que funcione en todos los dispositivos.</p><p data-contacto hidden></p></article>` },
];

const fechaLarga = (f) => new Intl.DateTimeFormat("es", { dateStyle: "long", timeZone: "UTC" }).format(new Date(f));
const parejaDeClave = (k) => `<figure>${parejaDe(T[k])}<figcaption>${T[k].ej[4]}</figcaption></figure>`;
const articulo = (a, seccion) => ({ url: a.url, titulo: a.titulo + MARCA, desc: a.desc, fecha: a.fecha, cuerpo: `
<article class="texto articulo"><p class="nota"><a href="/${seccion}/">${seccion === "blog" ? "Blog" : "Comparativas"}</a>, ${fechaLarga(a.fecha)}</p><h1>${a.h1 || a.titulo}</h1>${a.cuerpo.replace(/\{\{(\w+)\}\}/g, (_, k) => parejaDeClave(k))}</article>` });
const indice = (url, h1, frase, l, desc) => ({ url, titulo: h1 + MARCA, desc, cuerpo: `
<div class="entrada"><h1>${h1}</h1><p>${frase}</p></div><ul class="lista-blog">${l.map((a) => `<li><a href="${a.url}">${a.h1 || a.titulo}</a><p>${a.desc}</p></li>`).join("")}</ul>` });
paginas.push(indice("/blog/", "Blog", "Guías cortas para sacar mejores fotos con lo que ya tienes.", articulos, "Guías cortas y prácticas para editar fotos: vender por internet, restaurar recuerdos, pedir cambios a la IA y más."),
  indice("/comparativas/", "Comparativas y alternativas", "Qué ofrece cada editor, qué cuesta y cuándo te conviene otro.", comparativas, "Comparativas de Cuarto oscuro con otros editores de fotos con IA."),
  ...articulos.map((a) => articulo(a, "blog")), ...comparativas.map((a) => articulo(a, "comparativas")));

const menu = (n, l) => `<details class="menu"><summary>${n}</summary><div>${l.map((t) => `<a href="${t.url}">${t.nombre}</a>`).join("")}</div></details>`;
const deGrupo = (n) => Object.values(T).filter((t) => t.grupo === n);
const NAV = (u) => `<a href="/"${u === "/" ? ' aria-current="page"' : ""}>Editor</a><a href="/crear-imagen/"${u === "/crear-imagen/" ? ' aria-current="page"' : ""}>Crear imagen</a>` + menu("Con IA", deGrupo("Con inteligencia artificial")) + menu("Eliminar", deGrupo("Eliminar")) + menu("Mejorar", deGrupo("Mejorar y restaurar")) + menu("Transformar", [...deGrupo("Transformar"), GIF]) + `<a href="/mis-creaciones/"${u === "/mis-creaciones/" ? ' aria-current="page"' : ""}>Mis creaciones</a>`;
const pagina = (p, i = "es") => `<!doctype html>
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
<meta name="google-site-verification" content="C1Ka4GF_E4sQep5TaQfRBJNLreeZiKYltGVle8bZsNU">
<meta name="theme-color" content="#191112">
${alternas(p.url)}<link rel="icon" href="/icono.svg" type="image/svg+xml">
<link rel="preload" href="/fuentes/familjen.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/css/estilo.css">
<script>try{document.documentElement.dataset.tema=localStorage.getItem("tema")||"oscuro"}catch(e){}</script>
<script type="module" src="/js/${p.script || (p.cuerpo.includes('id="editor"') ? "editor" : "comun")}.js"></script>${p.url === "/" ? `
<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "WebApplication", name: "Cuarto oscuro", url: SITIO + "/", description: p.desc, inLanguage: "es", applicationCategory: "MultimediaApplication", operatingSystem: "Cualquiera", offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" } })}</script>` : ""}
</head>
<body>
<header class="ancho cabecera"><a class="marca" href="/">Cuarto oscuro</a><nav aria-label="Principal">${i === "es" ? NAV(p.url) : CON_IDIOMAS.map((u) => `<a href="${u}"${u === p.url ? ' aria-current="page"' : ""}>${{ "/": "Editor", "/crear-imagen/": "Crear imagen", "/quitar-fondo/": "Quitar fondo", "/borrar-objetos/": "Borrar objetos" }[u]}</a>`).join("")}</nav><button type="button" id="tema" aria-label="Cambiar entre modo claro y oscuro" aria-pressed="false"></button></header>
<main class="ancho">${p.cuerpo}
</main>
<footer><div class="ancho"><span>Cuarto oscuro, 2026</span>${i === "es" ? `<a href="/herramientas/">Todas las herramientas</a><a href="/blog/">Blog</a><a href="/comparativas/">Comparativas</a><a href="/como-funciona/">Cómo funciona</a><a href="/privacidad/">Privacidad</a><a href="/condiciones/">Condiciones</a><a href="/usos-prohibidos/">Usos prohibidos</a>` : `<a href="/privacidad/">Privacidad (en español)</a><a href="/usos-prohibidos/">Usos prohibidos (en español)</a>`}${cambiaIdioma(p.url, i)}<span data-contacto hidden></span></div></footer>
</body>
</html>
`;
// Versiones en otros idiomas: portada, crear imagen, quitar fondo y borrar objetos.
const IDIOMAS_WEB = { en: "English", ja: "日本語" };
const CON_IDIOMAS = ["/", "/crear-imagen/", "/quitar-fondo/", "/borrar-objetos/"];
const cambiaIdioma = (u, actual) => CON_IDIOMAS.includes(u) ? `<span class="idiomas">${[["es", "Español"], ...Object.entries(IDIOMAS_WEB)].map(([i, n]) => i === actual ? `<b lang="${i}">${n}</b>` : `<a href="${i === "es" ? "" : "/" + i}${u}" lang="${i}" hreflang="${i}">${n}</a>`).join(" ")}</span>` : "";
const alternas = (u) => CON_IDIOMAS.includes(u) ? ["es", ...Object.keys(IDIOMAS_WEB)].map((i) => `<link rel="alternate" hreflang="${i}" href="${SITIO}${i === "es" ? "" : "/" + i}${u}">`).join("\n") + `\n<link rel="alternate" hreflang="x-default" href="${SITIO}${u}">\n` : "";
const extranjeras = [];
for (const i of Object.keys(IDIOMAS_WEB)) {
  const dic = (await import(`./textos/${i}.mjs`)).default, faltan = new Set();
  for (const u of CON_IDIOMAS) {
    const p = paginas.find((x) => x.url === u);
    // Fuera lo que lleva a páginas que solo están en español.
    let h = pagina({ ...p, cuerpo: p.cuerpo.replace(/<!--solo-es-->[\s\S]*?<!--\/solo-es-->/g, "") }, i);
    h = traduce(h, dic, faltan).replace('<html lang="es">', `<html lang="${i}">`).replace('content="es_ES"', `content="${{ en: "en_US", ja: "ja_JP" }[i]}"`)
      .replace(/href="(\/[^"]*)"/g, (m, r) => { const [b, ...x] = r.split("#"); return CON_IDIOMAS.includes(b) && !m.includes("hreflang") ? `href="/${i}${b}${x.length ? "#" + x[0] : ""}"` : m; })
      .replace(`<link rel="canonical" href="${SITIO}${u}">`, `<link rel="canonical" href="${SITIO}/${i}${u}">`).replace(`property="og:url" content="${SITIO}${u}"`, `property="og:url" content="${SITIO}/${i}${u}"`)
      .replace(/<script type="application\/ld\+json">.*?<\/script>/, "").replace(new RegExp(`href="/${i}(/[^"]*)" lang="es"`), 'href="$1" lang="es"');
    extranjeras.push({ url: `/${i}${u}`, html: h });
  }
  if (faltan.size) { console.error(`Faltan ${faltan.size} textos en ${i}`); writeFileSync(`/tmp/faltan-${i}.json`, JSON.stringify([...faltan], null, 0)); }
}
for (const e of extranjeras) { mkdirSync("." + e.url, { recursive: true }); writeFileSync("." + e.url + "index.html", e.html); }
for (const p of paginas) {
  mkdirSync("." + p.url, { recursive: true });
  writeFileSync("." + p.url + "index.html", pagina(p));
}
writeFileSync("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...paginas, ...extranjeras].map((p) => `<url><loc>${SITIO}${p.url}</loc></url>`).join("\n")}
</urlset>
`);
writeFileSync("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${SITIO}/sitemap.xml\n`);
console.log(paginas.length + " páginas creadas");
