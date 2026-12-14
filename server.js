const express = require('express');
const http = require('http');
const WebSocket = require('ws');

const app = express();
const server = http.createServer(app);

// HTTP JPEG upload support (kept for rollback)
app.use(express.raw({
    type: 'image/jpeg',
    limit: '5mb'
}));

// WebSocket server
const wss = new WebSocket.Server({
    noServer: true,
    maxPayload: 5 * 1024 * 1024
});

// Connected MJPEG viewers
let clients = new Set();

// Broadcast JPEG frame to viewers
function broadcastFrame(frame) {

    const header = Buffer.from(
        `--frame\r\n` +
        `Content-Type: image/jpeg\r\n` +
        `Content-Length: ${frame.length}\r\n\r\n`
    );

    const ending = Buffer.from('\r\n');

    const packet = Buffer.concat([
        header,
        frame,
        ending
    ]);

    clients.forEach(client => {

        if (client.destroyed) {
            clients.delete(client);
            return;
        }

        // Avoid unlimited buffering for slow viewers
        if (client.writableLength > 1024 * 1024) {
            return;
        }

        try {
            client.write(packet);
        } catch (error) {
            clients.delete(client);
            client.destroy();
        }
    });
}

// WebSocket upgrade handling
server.on('upgrade', (request, socket, head) => {

    const pathname = new URL(
        request.url,
        'http://localhost'
    ).pathname;

    if (pathname !== '/push') {
        socket.destroy();
        return;
    }

    wss.handleUpgrade(request, socket, head, ws => {

        wss.emit('connection', ws, request);

    });
});

// WebSocket connection
wss.on('connection', ws => {

    console.log('Android WebSocket connected');

    ws.on('message', (data, isBinary) => {

        if (!isBinary) {
            return;
        }

        const frame = Buffer.from(data);

        if (frame.length > 0) {
            broadcastFrame(frame);
        }
    });

    ws.on('close', () => {
        console.log('Android WebSocket disconnected');
    });

    ws.on('error', error => {
        console.log('WebSocket error:', error.message);
    });
});

// Existing HTTP upload endpoint
app.post('/push', (req, res) => {

    const frame = req.body;

    if (!frame || frame.length === 0) {
        return res.sendStatus(400);
    }

    broadcastFrame(frame);

    res.sendStatus(200);
});

// Existing MJPEG stream endpoint
app.get('/stream', (req, res) => {

    res.writeHead(200, {
        'Content-Type': 'multipart/x-mixed-replace; boundary=frame',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Pragma': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no'
    });

    clients.add(res);

    console.log('Viewer connected. Total:', clients.size);

    req.on('close', () => {

        clients.delete(res);

        console.log('Viewer disconnected. Total:', clients.size);

    });
});

// Homepage
app.get('/', (req, res) => {

    res.send(`
        <html>
        <head>
            <title>Camera Demo</title>
        </head>

        <body style="margin:0;background:#000;color:white;text-align:center">

            <h3>Camera Demo - WebSocket</h3>

            <img
                src="/stream"
                style="max-width:100%;height:auto"
            >

        </body>
        </html>
    `);
});

// Start server
const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
    console.log(`Relay server running on port ${PORT}`);
});
