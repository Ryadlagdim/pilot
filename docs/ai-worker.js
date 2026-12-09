// Runs the optional local language model off the main thread (transformers.js + ONNX Runtime Web).
// Downloaded on demand from the Hugging Face hub / jsDelivr, then cached by the browser (Cache API).
const TRANSFORMERS = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
let gen = null;
let tok = null;

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') {
      const { pipeline, env } = await import(TRANSFORMERS);
      env.allowLocalModels = false;
      let device = 'wasm';
      let dtype = 'q8';
      try {
        const ad = self.navigator?.gpu && (await self.navigator.gpu.requestAdapter());
        if (ad && ad.features.has('shader-f16') && data.device !== 'wasm') {
          device = 'webgpu';
          dtype = 'q4f16';
        }
      } catch {
        /* no WebGPU: stay on WASM */
      }
      const files = new Map();
      gen = await pipeline('text-generation', data.model, {
        device,
        dtype,
        progress_callback: (p) => {
          if (p.status === 'progress' && p.file) files.set(p.file, { loaded: p.loaded, total: p.total });
          let loaded = 0;
          let total = 0;
          for (const f of files.values()) {
            loaded += f.loaded || 0;
            total += f.total || 0;
          }
          self.postMessage({ type: 'progress', status: p.status, file: p.file, loaded, total });
        },
      });
      self.postMessage({ type: 'ready', device, dtype });
    } else if (data.type === 'generate') {
      const t0 = performance.now();
      const out = await gen(data.messages, { max_new_tokens: data.maxTokens || 32, do_sample: false, temperature: 0 });
      const msgs = out[0].generated_text;
      const text = Array.isArray(msgs) ? msgs.at(-1).content : String(msgs);
      self.postMessage({ type: 'result', id: data.id, text, ms: Math.round(performance.now() - t0) });
    }
  } catch (e) {
    self.postMessage({ type: 'error', id: data.id, error: String(e && e.message ? e.message : e) });
  }
};
