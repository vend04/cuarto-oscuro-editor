// Traduce el HTML de una página con un diccionario español → otro idioma. Avisa de lo que falte.
const ATR = /\b(alt|aria-label|placeholder|title|data-idea|data-ayuda|content)="([^"]*)"/g;
const letras = /[A-Za-zÀ-ÿ]{2}/, sinTocar = /^(PNG|JPG|2x|4x|IA|width=.*|website|es_ES|summary_large_image|#\w+|https?:.*|[\w-]{40,}|\d+:\d+|3D)$/;
export function traduce(html, dic, faltan) {
  const pon = (s) => {
    const l = s.trim();
    if (!letras.test(l) || sinTocar.test(l)) return s;
    if (dic[l] == null) { faltan.add(l); return s; }
    return s.replace(l, () => dic[l]);
  };
  const partes = html.split(/(<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>)/);
  return partes.map((p, i) => i % 2 ? p : p.replace(ATR, (_, a, v) => `${a}="${pon(v)}"`).replace(/>([^<>]+)</g, (_, v) => `>${pon(v)}<`)).join("");
}
