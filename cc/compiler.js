// Clang in a worker. The page sends the files once; each {src} answers with a program or the compiler's messages.
import { FLAGS } from './wasi.js';
let clang;
// Clang is one 74 MB module. It is stored as three small modules that each carry a part of it in a custom section.
const part = b => WebAssembly.Module.customSections(new WebAssembly.Module(b), 'part')[0];
const tree = ({ text, base64 }) => { // files -> the nested folders the toolchain expects
  const root = {}, put = (p, v) => { const d = p.split('/'), n = d.pop(); let o = root; for (const x of d) o = o[x] ??= {}; o[n] = v; }, te = new TextEncoder();
  for (const p in text) put(p, te.encode(text[p]));
  for (const p in base64) put(p, Uint8Array.from(atob(base64[p]), c => c.charCodeAt(0)));
  return root;
};
onmessage = async ({ data }) => {
  try {
    if (data.files) {
      const f = data.files, bytes = {
        'llvm.core.wasm': new Blob([1, 2, 3].map(i => part(f[`clang-${i}.wasm`]))),
        'llvm.core2.wasm': f['core2.wasm'], 'llvm.core3.wasm': f['core3.wasm'], 'llvm.core4.wasm': f['core4.wasm'] };
      self.fetch = async url => { const n = String(url).split('?')[0].split('/').pop(), b = bytes[n]; delete bytes[n]; return new Response(b, { headers: { 'content-type': n.endsWith('wasm') ? 'application/wasm' : 'application/octet-stream' } }); };
      self.toolchainFiles = tree(JSON.parse(new TextDecoder().decode(f['usr.json'])));
      clang = await import('./clang.js');
      await clang.runClang(['clang++', '--version'], {}, { fetchProgress() {}, stdout() {}, stderr() {} }).catch(() => {});
      postMessage({ ready: 1 });
    } else {
      let err = ''; const td = new TextDecoder();
      try {
        const o = await clang.runClang(['clang++', 'main.cpp', '-o', 'a.wasm', ...FLAGS], { 'main.cpp': data.src }, { fetchProgress() {}, stdout() {}, stderr: b => { if (b) err += td.decode(b); } });
        postMessage({ id: data.id, wasm: o['a.wasm'], err });
      } catch (e) { postMessage({ id: data.id, err: err || String(e) }); }
    }
  } catch (e) { postMessage({ fatal: String(e && e.stack || e) }); }
};
