import { runProgram } from './wasi.js';
let mod;
onmessage = ({ data }) => {
  try {
    if (data.wasm) mod = new WebAssembly.Module(data.wasm);
    data.inputs.forEach((input, i) => { postMessage({ start: i }); const t = performance.now(); postMessage({ i, ms: performance.now() - t, ...runProgram(mod, input) }); });
    postMessage({ end: 1 });
  } catch (e) { postMessage({ fatal: String(e) }); }
};
