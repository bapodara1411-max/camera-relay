const http = require('http');

let clients = [];

const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, `http://${req.headers.host}`).pathname;
  if (req.method === 'POST' && pathname === '/push') {
    // Phone's persistent upload connection — relay raw bytes directly
    res.writeHead(200);
    req.on('data', (chunk) => {
      clients.forEach(c => {
        try { c.write(chunk); } catch (e) { /* client gone, ignore */ }
      });
    });
    req.on('end', () => res.end());
    req.on('close', () => res.end());
    return;
  }

  if (pathname === '/stream') {
    res.writeHead(200, {
      'Content-Type': 'multipart/x-mixed-replace; boundary=frame',
      'Cache-Control': 'no-cache, private',
      'Pragma': 'no-cache'
    });
    clients.push(res);
    req.on('close', () => {
      clients = clients.filter(c => c !== res);
    });
    return;
  }

  if (pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<html><body style="margin:0;background:#000"><img src="/stream" style="max-width:100%"></body></html>');
    return;
  }

  res.writeHead(404);
  res.end();
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Relay running on port ${PORT}`));
