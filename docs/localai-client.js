// Main-thread wrapper around ai-worker.js. Gives Pilot a generate(messages) function.
export const MODELS = [
  { id: 'HuggingFaceTB/SmolLM2-360M-Instruct', label: 'SmolLM2 360M Instruct (mostly English, about 0.37 GB, Apache-2.0)', labelFr: 'SmolLM2 360M Instruct (surtout anglais, environ 0,37 Go, Apache-2.0)', size: '~365 MB' },
  { id: 'onnx-community/Qwen2.5-0.5B-Instruct', label: 'Qwen2.5 0.5B Instruct (better French, about 0.5 GB, Apache-2.0, needs 3+ GB free RAM)', labelFr: 'Qwen2.5 0.5B Instruct (meilleur en français, environ 0,5 Go, Apache-2.0, 3 Go de RAM libre minimum)', size: '~510 MB' },
];

export function createBrowserModel({ model = MODELS[0].id, device = 'auto', onProgress = () => {} } = {}) {
  const worker = new Worker(new URL('./ai-worker.js', import.meta.url), { type: 'module' });
  let seq = 0;
  const waits = new Map();
  let readyResolve, readyReject;
  const ready = new Promise((res, rej) => ((readyResolve = res), (readyReject = rej)));
  const info = { device: null, dtype: null, lastMs: null, calls: 0 };
  worker.onmessage = ({ data }) => {
    if (data.type === 'progress') onProgress(data);
    else if (data.type === 'ready') {
      info.device = data.device;
      info.dtype = data.dtype;
      readyResolve(info);
    } else if (data.type === 'result') {
      info.lastMs = data.ms;
      info.calls++;
      waits.get(data.id)?.res(data.text);
      waits.delete(data.id);
    } else if (data.type === 'error') {
      if (data.id && waits.has(data.id)) {
        waits.get(data.id).rej(new Error(data.error));
        waits.delete(data.id);
      } else readyReject(new Error(data.error));
    }
  };
  worker.postMessage({ type: 'load', model, device });
  return {
    info,
    ready,
    generate: async (messages, { maxTokens = 32 } = {}) => {
      await ready;
      const id = ++seq;
      return new Promise((res, rej) => {
        waits.set(id, { res, rej });
        worker.postMessage({ type: 'generate', id, messages, maxTokens });
      });
    },
    terminate: () => worker.terminate(),
  };
}
