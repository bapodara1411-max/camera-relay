const http = require('http');

const clients = new Set();

let totalFrames = 0;

function broadcastFrame(jpeg) {

    const header = Buffer.from(
        `--frame\r\n` +
        `Content-Type: image/jpeg\r\n` +
        `Content-Length: ${jpeg.length}\r\n\r\n`
    );

    const packet = Buffer.concat([
        header,
        jpeg,
        Buffer.from('\r\n')
    ]);

    clients.forEach(client => {

        if (client.destroyed) {
            clients.delete(client);
            return;
        }

        if (client.writableLength > 1024 * 1024) {
            return;
        }

        client.write(packet);
    });
}

const server = http.createServer((req, res) => {

    const pathname = new URL(
        req.url,
        'http://localhost'
    ).pathname;

    // RECEIVE JPEG FROM ANDROID
    if (req.method === 'POST' && pathname === '/push') {

        console.log('PHONE CONNECTED TO /push');

        const chunks = [];
        let totalSize = 0;
        const MAX_SIZE = 5 * 1024 * 1024;

        req.on('data', chunk => {

            totalSize += chunk.length;

            if (totalSize > MAX_SIZE) {
                req.destroy();
                return;
            }

            chunks.push(chunk);
        });

        req.on('end', () => {

            const jpeg = Buffer.concat(chunks);

            if (jpeg.length === 0) {
                res.writeHead(400);
                res.end('Empty frame');
                return;
            }

            totalFrames++;

            broadcastFrame(jpeg);

            if (totalFrames % 30 === 0) {
                console.log(
                    'Frames received:',
                    totalFrames,
                    'JPEG size:',
                    jpeg.length,
                    'Viewers:',
                    clients.size
                );
            }

            res.writeHead(200, {
                'Content-Type': 'text/plain'
            });

            res.end('OK');
        });

        req.on('error', error => {
            console.log('Upload error:', error.message);
        });

        return;
    }

    // VIEWER STREAM
    if (req.method === 'GET' && pathname === '/stream') {

        res.writeHead(200, {
            'Content-Type':
                'multipart/x-mixed-replace; boundary=frame',

            'Cache-Control': 'no-cache, no-store',
            'Connection': 'keep-alive',
            'X-Accel-Buffering': 'no'
        });

        res.flushHeaders();

        clients.add(res);

        console.log(
            'Viewer connected. Total:',
            clients.size
        );

        res.on('close', () => {

            clients.delete(res);

            console.log(
                'Viewer disconnected. Total:',
                clients.size
            );
        });

        return;
    }

    // HOMEPAGE
    if (req.method === 'GET' && pathname === '/') {

        res.writeHead(200, {
            'Content-Type': 'text/html'
        });

        res.end(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>Camera Demo</title>
                <meta name="viewport"
                      content="width=device-width, initial-scale=1">
            </head>

            <body style="margin:0;background:black">

                <h3 style="color:white;text-align:center">
                    Camera Demo
                </h3>

                <img
                    src="/stream"
                    style="width:100%;height:auto"
                >

            </body>
            </html>
        `);

        return;
    }

    res.writeHead(404);
    res.end('Not Found');
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
    console.log(`Relay running on port ${PORT}`);
});
