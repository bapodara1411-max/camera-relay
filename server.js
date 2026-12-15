const http = require('http');

const clients = new Set();

const BOUNDARY = Buffer.from('--frame\r\n');

let totalFrames = 0;
let totalBytes = 0;
let lastLogTime = Date.now();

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

function processFrames(state) {
    while (true) {

        const boundaryIndex = state.buffer.indexOf(BOUNDARY);

        if (boundaryIndex === -1) {
            if (state.buffer.length > 1024) {
                state.buffer = state.buffer.subarray(
                    state.buffer.length - BOUNDARY.length
                );
            }
            return;
        }

        if (boundaryIndex > 0) {
            state.buffer = state.buffer.subarray(boundaryIndex);
        }

        const headerEnd = state.buffer.indexOf('\r\n\r\n');

        if (headerEnd === -1) return;

        const headers = state.buffer
            .subarray(BOUNDARY.length, headerEnd)
            .toString();

        console.log("FRAME HEADER:", headers);

        const match = headers.match(/Content-Length:\s*(\d+)/i);

        if (!match) {
            console.log("Content-Length missing");

            state.buffer = state.buffer.subarray(headerEnd + 4);
            continue;
        }

        const frameLength = parseInt(match[1], 10);

        const frameStart = headerEnd + 4;
        const frameEnd = frameStart + frameLength;

        if (state.buffer.length < frameEnd + 2) {

            console.log(
                "WAITING FOR FRAME:",
                "Expected:", frameLength,
                "Available:", state.buffer.length - frameStart
            );

            return;
        }

        const jpeg = state.buffer.subarray(frameStart, frameEnd);

        console.log(
            "COMPLETE JPEG FRAME:",
            jpeg.length,
            "bytes"
        );

        broadcastFrame(jpeg);

        totalFrames++;
        totalBytes += jpeg.length;

        const now = Date.now();

        if (now - lastLogTime >= 5000) {

            console.log(
                `Frames received: ${totalFrames}, ` +
                `Data received: ${(totalBytes / 1024).toFixed(1)} KB, ` +
                `Viewers: ${clients.size}`
            );

            lastLogTime = now;
        }

        state.buffer = state.buffer.subarray(frameEnd + 2);
    }
}

const server = http.createServer((req, res) => {

    const pathname = new URL(
        req.url,
        'http://localhost'
    ).pathname;

    // PHONE UPLOAD
    if (req.method === 'POST' && pathname === '/push') {

        console.log("PHONE CONNECTED TO /push");

        res.writeHead(200);
        res.flushHeaders();

        const state = {
            buffer: Buffer.alloc(0)
        };

        req.on('data', chunk => {

            console.log(
                "PHONE DATA RECEIVED:",
                chunk.length,
                "bytes"
            );

            state.buffer = Buffer.concat([
                state.buffer,
                chunk
            ]);

            processFrames(state);
        });

        req.on('end', () => {
            console.log('Phone upload ended');
            res.end();
        });

        req.on('error', error => {
            console.log('Upload error:', error.message);
            res.destroy();
        });

        return;
    }

    // VIEWER STREAM
    if (req.method === 'GET' && pathname === '/stream') {

        res.writeHead(200, {
            'Content-Type': 'multipart/x-mixed-replace; boundary=frame',
            'Cache-Control': 'no-cache, no-store',
            'Connection': 'keep-alive',
            'X-Accel-Buffering': 'no'
        });

        res.flushHeaders();

        clients.add(res);

        console.log('Viewer connected. Total:', clients.size);

        req.on('close', () => {
            clients.delete(res);
            console.log('Viewer disconnected. Total:', clients.size);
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
                <meta name="viewport" content="width=device-width, initial-scale=1">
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
