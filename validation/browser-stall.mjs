import { readdirSync, readFileSync } from 'node:fs';

// Read only this runner's descendants. Keep the Promise API, but read these
// small virtual files directly. Thousands of libuv requests can consume the
// same CPU budget as the browser while a performance capture is running.
export async function nativeProcessSnapshot(rootPid = process.pid, proc = '/proc') {
  const read = path => {
    try { return readFileSync(path, 'utf8').trim(); }
    catch (error) { return { error: error.code }; }
  };
  const processes = readdirSync(proc).filter(name => /^\d+$/.test(name)).map(pid => {
    const status = read(`${proc}/${pid}/status`);
    if (typeof status !== 'string') return null; // Exited during enumeration.
    return { pid: Number(pid), parent: Number(status.match(/^PPid:\s+(\d+)/m)?.[1]), status };
  });
  const selected = new Set([Number(rootPid)]);
  let added;
  do {
    added = false;
    for (const p of processes) if (p && selected.has(p.parent) && !selected.has(p.pid)) {
      selected.add(p.pid); added = true;
    }
  } while (added);
  return processes.filter(p => p && selected.has(p.pid)).map(p => {
    const base = `${proc}/${p.pid}`;
    let tasks;
    try { tasks = readdirSync(`${base}/task`); } catch { tasks = []; }
    return { ...p, stat: read(`${base}/stat`), cgroup: read(`${base}/cgroup`),
      tasks: tasks.map(tid => ({
        tid: Number(tid), name: read(`${base}/task/${tid}/comm`),
        // Keep raw execution, runnable delay and context-switch evidence even
        // when the browser's main thread cannot respond.
        schedstat: read(`${base}/task/${tid}/schedstat`),
        status: read(`${base}/task/${tid}/status`),
        wait: read(`${base}/task/${tid}/wchan`),
        syscall: read(`${base}/task/${tid}/syscall`),
        stack: read(`${base}/task/${tid}/stack`),
      })) };
  });
}
