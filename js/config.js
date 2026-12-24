// Cambia aquí tu correo de contacto. Si lo dejas vacío, no se muestra.
export const CONTACTO = "";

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
    url: "https://huggingface.co/imagingforgood/mi-gan-512-onnx/resolve/b94582e6cb37acab2785e6a3ddb89dc5656ff8e8/migan.onnx",
    sha: "593eba0b7e04730f1b61c0a3cbca68d97d8d6a7ff5c6a44a7b9d7fcd880fc5ae",
    bytes: 29546882,
  },
  borrarCalidad: {
    url: "https://huggingface.co/AUXOUT-TEAM/agit-lama-inpainting/resolve/5646fb0bbd8887fac005e0bd3be7047f2211f74b/lama_fp16w.onnx",
    sha: "3000bc2ada170e1a4dc5b1926c9a7cefc3bf66892069cbf7e2a2736cb3ccf84a",
    bytes: 102527873,
  },
  aumentar: {
    url: "/modelos/aumentar.onnx",
    sha: "1940a93ee08283a0a7286183186357b1688fe9fa8ede74604b424586aaddf112",
    bytes: 4866417,
  },
};
