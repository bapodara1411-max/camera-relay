const express = require('express');
const app = express();

app.use(express.raw({ type: 'image/jpeg', limit: '5mb' }));

let clients = [];

app.post('/push', (req, res) => {
  const frame = req.body;
  clients.forEach(client => {
    try {
      client.write(`--frame\r\n`);
      client.write(`Content-Type: image/jpeg\r\n`);
      client.write(`Content-Length: ${frame.length}\r\n\r\n`);
      client.write(frame);
      client.write(`\r\n`);
    } catch (e) {
      // client disconnected mid-write, will be cleaned up below
    }
  });
  res.sendStatus(200);
});

app.get('/stream', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'multipart/x-mixed-replace; boundary=frame',
    'Cache-Control': 'no-cache, private',
    'Pragma': 'no-cache'
  });
  clients.push(res);
  req.on('close', () => {
    clients = clients.filter(c => c !== res);
  });
});

app.get('/', (req, res) => {
  res.send('<html><body style="margin:0;background:#000"><h3 style="color:#fff">Camera Demo</h3><img src="/stream" style="max-width:100%"></body></html>');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Relay server running on port ${PORT}`));