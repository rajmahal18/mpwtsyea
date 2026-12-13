// Loaded only by the isolated load driver. No request, session or process environment details leave the child.
if (process.send) {
  const start = process.cpuUsage();
  setInterval(() => {
    if (process.connected)
      process.send({ kind: 'usage', rss: process.memoryUsage().rss, cpu: process.cpuUsage(start) });
  }, 250).unref();
}
