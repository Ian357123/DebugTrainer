// Runs a compiled program (WebAssembly, WASI preview 1) with text input, and returns what it printed.
export const FLAGS = ['-std=c++17', '-O1', '-Wall', '-Wno-overloaded-virtual', '-Wno-tautological-overlap-compare', '-Wno-vla-cxx-extension', '-fno-exceptions',
  '-ftrivial-auto-var-init=pattern', '-D_LIBCPP_HARDENING_MODE=_LIBCPP_HARDENING_MODE_EXTENSIVE',
  '-Wl,-z,stack-size=8388608', '-Wl,--stack-first'];
class Stop extends Error {}
export function runProgram(module, input, maxOut = 1 << 20) {
  const inp = new TextEncoder().encode(input), out = [];
  let at = 0, size = 0, errText = '', mem, code = 0;
  const dv = () => new DataView(mem.buffer);
  const known = {
    fd_write(fd, iov, n, res) {
      const d = dv(); let t = 0;
      for (let i = 0; i < n; i++) {
        const p = d.getUint32(iov + 8 * i, true), l = d.getUint32(iov + 8 * i + 4, true);
        const b = new Uint8Array(mem.buffer, p, l).slice(); t += l;
        if (fd === 1) { out.push(b); size += l; } else if (errText.length < 4000) errText += new TextDecoder().decode(b);
      }
      d.setUint32(res, t, true);
      if (size > maxOut) throw new Stop('output');
      return 0;
    },
    fd_read(fd, iov, n, res) {
      const d = dv(); let t = 0;
      for (let i = 0; i < n && at < inp.length; i++) {
        const p = d.getUint32(iov + 8 * i, true), l = Math.min(d.getUint32(iov + 8 * i + 4, true), inp.length - at);
        new Uint8Array(mem.buffer).set(inp.subarray(at, at + l), p); at += l; t += l;
      }
      d.setUint32(res, t, true); return 0;
    },
    fd_fdstat_get(fd, p) { const d = dv(); for (let i = 0; i < 24; i++) d.setUint8(p + i, 0); d.setUint8(p, 2); d.setBigUint64(p + 8, 0x1fffffffn, true); return 0; },
    fd_seek: () => 70, fd_close: () => 0, fd_prestat_get: () => 8,
    environ_sizes_get(a, b) { dv().setUint32(a, 0, true); dv().setUint32(b, 0, true); return 0; }, environ_get: () => 0,
    args_sizes_get(a, b) { dv().setUint32(a, 0, true); dv().setUint32(b, 0, true); return 0; }, args_get: () => 0,
    clock_time_get(id, pr, p) { dv().setBigUint64(p, BigInt(Math.floor(Date.now() * 1e6)), true); return 0; },
    random_get(p, l) { const b = new Uint8Array(mem.buffer, p, l); for (let i = 0; i < l; i++) b[i] = Math.random() * 256; return 0; },
    proc_exit(c) { code = c; throw new Stop('exit'); },
  };
  const imports = {};
  for (const { module: m, name } of WebAssembly.Module.imports(module)) (imports[m] ??= {})[name] = known[name] || (() => 52);
  let status = 'ok', detail = '';
  try {
    const inst = new WebAssembly.Instance(module, imports);
    mem = inst.exports.memory; inst.exports._start();
  } catch (e) {
    if (e instanceof Stop) { if (e.message === 'output') { status = 'output'; } else if (code) { status = 'exit'; detail = 'exit code ' + code; } }
    else { status = 'crash'; detail = /stack|recursion/i.test(e.message) ? 'stack overflow (endless recursion?)' : /divide|remainder/.test(e.message) ? 'division by zero' : /out of bounds/.test(e.message) ? 'memory access out of bounds' : /unreachable/.test(e.message) ? 'aborted: invalid access or missing return' : e.message; }
  }
  const all = new Uint8Array(size); let o = 0; for (const b of out) { all.set(b, o); o += b.length; }
  return { status, detail, out: new TextDecoder().decode(all), err: errText };
}
export const norm = s => { const l = s.replace(/\r/g, '').split('\n').map(x => x.replace(/[ \t]+$/, '')); while (l.length && !l.at(-1)) l.pop(); return l; };
export const same = (a, b) => { const x = norm(a), y = norm(b); return x.length === y.length && x.every((v, i) => v === y[i]); };
