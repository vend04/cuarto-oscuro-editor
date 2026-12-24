import { t as tr } from "./comun.js";
import { guarda } from "./historial.js";
import { mejoraTexto, pideIA, quedan, textoQuedan } from "./ia.js";

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
let estilo = "", forma = 1, corte = null, n = 0;
const marca = (l, b) => l.forEach((x) => x.setAttribute("aria-pressed", x === b));
const mensaje = (t, e) => { $("#mensaje").textContent = tr(t); $("#mensaje").classList.toggle("error", !!e); };
$$("[data-estilo-op]").forEach((b, i, l) => { b.onclick = () => { estilo = b.dataset.estiloOp; marca(l, b); }; });
$$("[data-forma]").forEach((b, i, l) => { b.onclick = () => { const [x, y] = b.dataset.forma.split(":"); forma = x / y; marca(l, b); }; });
$$("[data-idea]").forEach((b) => { b.onclick = () => { $("#texto").value = b.dataset.idea; $("#texto").focus(); }; });
marca($$("[data-estilo-op]"), $$("[data-estilo-op]")[0]); marca($$("[data-forma]"), $$("[data-forma]")[0]);
quedan().then((q) => ($("#quedan").textContent = tr(textoQuedan(q))));

$("#mejora").onclick = () => mejoraTexto($("#texto"), $("#mejora"), "crear", mensaje);

$("#generar").onclick = async () => {
  if (corte) return corte.abort();
  const t = $("#texto").value.trim();
  if (t.length < 3) return mensaje("Escribe qué imagen quieres.", true);
  corte = new AbortController();
  $("#generar").textContent = tr("Cancelar"); $("#espera").hidden = false; mensaje("Revelando tu imagen. Suele tardar unos segundos.");
  try {
    const r = await pideIA({ herramienta: "crear", texto: estilo ? `${t}. Style: ${estilo}` : t, proporcion: forma, senal: corte.signal });
    const url = URL.createObjectURL(r.blob), fig = document.createElement("figure"), img = new Image(), pie = document.createElement("figcaption"), a = document.createElement("a");
    img.src = url; img.alt = t; a.href = url; a.download = `cuarto-oscuro-${++n}.${r.blob.type.split("/")[1].replace("jpeg", "jpg")}`; a.textContent = tr("Descargar"); a.className = "boton";
    pie.append(a); fig.append(img, pie); $("#creadas").prepend(fig); $("#creadas").hidden = false;
    $("#quedan").textContent = tr(textoQuedan(r.quedan)); mensaje("");
    img.onload = () => guarda(r.blob, "creada", img.naturalWidth, img.naturalHeight);
  } catch (e) { mensaje(e.message === "cancelado" ? "Cancelado." : e.aviso || "Algo ha fallado. Vuelve a intentarlo.", e.message !== "cancelado"); }
  corte = null; $("#generar").textContent = tr("Crear imagen"); $("#espera").hidden = true;
};
