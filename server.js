const http = require('http');

let clients = [];

const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/push') {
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

  if (req.url === '/stream') {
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

  if (req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<html><body style="margin:0;background:#000"><img src="/stream" style="max-width:100%"></body></html>');
    return;
  }

  res.writeHead(404);
  res.end();
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Relay running on port ${PORT}`));
