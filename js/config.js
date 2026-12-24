// Cambia aquí tu correo de contacto. Si lo dejas vacío, no se muestra.
export const CONTACTO = "";

// Servicio de IA para editar escribiendo (código en cloudflare/ia.js).
export const SERVICIO_IA = "https://ia.cuarto-oscuro.workers.dev/";

// Versión del motor que ejecuta la IA en el navegador.
export const ORT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/";

// Modelos abiertos. "sha" comprueba que el archivo descargado es el correcto.
export const MODELOS = {
  fondo: {
    url: "https://huggingface.co/Ko033/isnet-general-use-onnx/resolve/5349b617911fd60c619b52f32e2b593517b78df3/onnx/model_quantized.onnx",
    sha: "5039225b9a4ac3df55f185d24b7a92d640c86cc4747002d7f23351e394de03a6",
    bytes: 45902969,
  },
  borrar: {
    url: "/modelos/borrar.onnx",
    sha: "6132b992915b55e5f49b597fd5c141e2622f04883ebc772aaaeb684888fb2814",
    bytes: 14824232,
  },
  borrarCalidad: {
    url: "/modelos/borrar-calidad.onnx",
    sha: "e110d92434b7b1d02d91c07d54c90ce688b6bd138db16ddea1756600fad54adc",
    bytes: 62430278,
  },
  aumentar: {
    url: "/modelos/aumentar.onnx",
    sha: "22626b3ffa4616facdf5f59aa2016cd1269a180b2b533e973eba9ea5fcff303d",
    bytes: 2450229,
  },
  colorear: {
    url: "/modelos/colorear.onnx",
    sha: "0c7381c23dc1cf6be02a421c5864a0f4744afaba1e6cbddddcab02cdf66b721a",
    bytes: 78205920,
  },
  anime: {
    url: "/modelos/anime.onnx",
    sha: "40053b85786721871793ec111b2e8bcb7e0ff2d43a57b961efaf76a70474607a",
    bytes: 4316756,
  },
};
