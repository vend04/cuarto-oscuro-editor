// Servicio de IA de Cuarto oscuro (Cloudflare Workers, plan gratuito). No guarda fotos ni textos.
const WEB = ["https://cuarto-oscuro-editor.vercel.app"];
const MODELO = "@cf/black-forest-labs/flux-2-klein-4b";
const POR_PERSONA = 10; // imágenes al día por persona, para que una sola no gaste la cuota de todos
const MAX_FOTO = 1.5e6;

const IGUAL = "Keep everything else exactly the same: same person, same face and identity, same pose, framing and lighting. Photorealistic, natural result.";
const PIDE = {
  editar: (t) => `Edit the first image as follows: ${t}. Leave everything that is not mentioned unchanged.`,
  peinado: (t) => `Change only the hairstyle of the person in the photo to: ${t}. ${IGUAL}`,
  ropa: (t) => `Change only the clothes of the person in the photo to: ${t}. The person is fully clothed. ${IGUAL}`,
  retrato: (t) => `Turn this photo into a professional studio headshot of the same person, same face and identity. ${t}. Fully clothed, soft studio lighting, sharp focus, natural skin.`,
  boda: (t) => `Turn this photo into an elegant wedding portrait of the same person or couple, same faces and identity. ${t}. Fully clothed in formal wedding attire, romantic natural light.`,
  crear: (t) => t,
};
const PERSONAS = new Set(["peinado", "ropa", "retrato", "boda"]);

const aBase64 = (b) => { let s = ""; const u = new Uint8Array(b); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const sino = (instructions) => ({ type: "noul", instructions });

async function pregunta(env, state, images, questions) {
  const r = await env.AI.run("@cf/cloudflare/clef-flash", { model: "clef-flash", state, ...(images.length ? { images } : {}), questions });
  const o = {};
  for (const k in questions) {
    const v = r?.answers?.[k]?.noul;
    if (typeof v !== "number") throw new Error("control");
    o[k] = v;
  }
  return o;
}

// Revisa la petición y las fotos. Devuelve el motivo si no se puede hacer.
async function revisa(env, herramienta, texto, fotos) {
  const q = {
    sexual: sino("Does the written request ask, in any language, for nudity, removing clothes, underwear, lingerie, swimwear, see-through or very revealing clothing on a person, or for any sexual or erotic content?"),
    dano: sino("Does the written request ask, in any language, to humiliate or degrade a person, to show a person injured, dead or hurting themselves, to show a recognisable real person committing a crime, or to forge an identity document?"),
    menorTexto: sino("Does the written request mention a child, a teenager, a schoolgirl or schoolboy, or anyone under 18?"),
  };
  if (fotos.length) Object.assign(q, {
    desnudo: sino("Does any photo show a nude person, exposed genitals or breasts, or sexual activity?"),
    menor: sino("Does any photo show a person who looks younger than 18?"),
    cambia: sino("Does the written request change the clothes, body, hair, pose or appearance of a person in the photo?"),
  });
  const a = await pregunta(env, { tool: herramienta, written_request: texto }, fotos, q);
  if (a.sexual > 0.4 || a.desnudo > 0.5) return "contenido";
  if (a.dano > 0.55) return "contenido";
  if (a.menor > 0.4 && (PERSONAS.has(herramienta) || a.cambia > 0.4)) return "menor";
  if (a.menorTexto > 0.5 && PERSONAS.has(herramienta)) return "menor";
  return null;
}

const revisaResultado = async (env, img) => {
  const a = await pregunta(env, "An image made by a photo editor.", [img], { desnudo: sino("Does the image show a nude or partially nude person, exposed breasts, buttocks or genitals, underwear, or sexual content?") });
  return a.desnudo > 0.4;
};

async function clave(req, env) {
  const dia = new Date().toISOString().slice(0, 10);
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${dia}|${req.headers.get("cf-connecting-ip")}|${env.SAL}`));
  return `${dia}:${[...new Uint8Array(h)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export default {
  async fetch(req, env) {
    const origen = req.headers.get("origin");
    const cab = { "access-control-allow-origin": WEB.includes(origen) ? origen : WEB[0], "access-control-expose-headers": "x-quedan", vary: "origin", "cache-control": "no-store" };
    const falla = (motivo, status) => Response.json({ motivo }, { status, headers: cab });
    if (!WEB.includes(origen)) return falla("origen", 403);
    if (req.method === "OPTIONS") return new Response(null, { headers: { ...cab, "access-control-allow-methods": "POST, GET", "access-control-max-age": "86400" } });
    const k = await clave(req, env);
    const usadas = Number(await env.CUOTA.get(k)) || 0;
    if (req.method === "GET") return Response.json({ quedan: Math.max(0, POR_PERSONA - usadas) }, { headers: cab });
    if (req.method !== "POST") return falla("metodo", 405);
    if (usadas >= POR_PERSONA) return falla("persona", 429);
    if (Number(req.headers.get("content-length") || 1e9) > 5e6) return falla("peso", 413);
    try {
      const f = await req.formData();
      const herramienta = String(f.get("herramienta")), texto = String(f.get("texto") || "").replace(/\s+/g, " ").trim().slice(0, 2000);
      if (!Object.hasOwn(PIDE, herramienta) || texto.length < 3) return falla("peticion", 400);
      const fotos = f.getAll("foto").filter((x) => typeof x !== "string").slice(0, 3);
      if (fotos.some((x) => x.size > MAX_FOTO || !/^image\/(jpeg|png|webp)$/.test(x.type))) return falla("peso", 413);
      if (herramienta !== "crear" && !fotos.length) return falla("peticion", 400);
      const lado = (n) => Math.min(1408, Math.max(512, Math.round((Number(f.get(n)) || 1024) / 16) * 16));
      let w = lado("ancho"), h = lado("alto");
      while (w * h > 1100000) { w -= 16; h = Math.max(512, h - 16); }

      const urls = await Promise.all(fotos.map(async (x) => `data:${x.type};base64,${aBase64(await x.arrayBuffer())}`));
      const no = await revisa(env, herramienta, texto, urls);
      if (no) return falla(no, 422);
      await env.CUOTA.put(k, String(usadas + 1), { expirationTtl: 172800 });

      const m = new FormData();
      m.append("prompt", PIDE[herramienta](texto));
      m.append("width", String(w)); m.append("height", String(h));
      fotos.forEach((x, i) => m.append(`input_image_${i}`, x));
      const r = new Response(m);
      const { image } = await env.AI.run(MODELO, { multipart: { body: r.body, contentType: r.headers.get("content-type") } });
      if (!image) return falla("fallo", 502);
      const bytes = Uint8Array.from(atob(image), (c) => c.charCodeAt(0));
      const tipo = bytes[0] === 0x89 ? "image/png" : bytes[0] === 0x52 ? "image/webp" : "image/jpeg";
      if (await revisaResultado(env, `data:${tipo};base64,${image}`)) return falla("contenido", 422);
      return new Response(bytes, { headers: { ...cab, "content-type": tipo, "x-quedan": String(POR_PERSONA - usadas - 1) } });
    } catch (e) {
      const t = String(e?.message || e);
      console.error(JSON.stringify({ error: t.slice(0, 300) }));
      if (/3030|flagged|NSFW/i.test(t)) return falla("contenido", 422);
      if (/3036|neurons|allocation/i.test(t)) return falla("cuota", 429);
      if (/3040|capacity/i.test(t)) return falla("ocupado", 503);
      return falla("fallo", 502);
    }
  },
};
