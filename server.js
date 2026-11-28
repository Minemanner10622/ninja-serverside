const express = require('express');
const http = require('http');
const { WebSocketServer, WebSocket } = require('ws');
const path = require('path');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// Serve the UI
app.use(express.static(path.join(__dirname, 'public')));

let executorClient = null;
let pendingCode = null;

wss.on('connection', (ws) => {
    // We assume the first client that connects and identifies as 'executor' is our target
    // The browser will send { type: 'browser' }, the executor will send { type: 'executor' }
    
    ws.on('message', (data) => {
        const msg = JSON.parse(data);

        // Handle Browser Messages
        if (msg.type === 'browser') {
            // The browser is connected, we can now send UI updates if needed
            ws.send(JSON.stringify({ type: 'status', data: 'Browser connected' }));
            
            // If code is sent from browser
            if (msg.action === 'send_code') {
                const code = msg.code;
                if (executorClient && executorClient.readyState === WebSocket.OPEN) {
                    // Executor is online, send immediately
                    executorClient.send(JSON.stringify({ type: 'run', code: code }));
                    ws.send(JSON.stringify({ type: 'status', data: 'Code sent to executor' }));
                } else {
                    // Executor is offline, store it
                    pendingCode = code;
                    ws.send(JSON.stringify({ type: 'status', data: 'Code queued. Waiting for executor...' }));
                }
            }
        }

        // Handle Executor Messages
        if (msg.type === 'executor') {
            executorClient = ws;
            console.log('Executor connected.');
            
            // If there is pending code, send it now
            if (pendingCode) {
                ws.send(JSON.stringify({ type: 'run', code: pendingCode }));
                pendingCode = null;
            }
        }

        // Handle Output from Executor (e.g., print results)
        if (msg.type === 'output') {
            // Broadcast to all connected browsers
            for (const client of wss.clients) {
                if (client.readyState === WebSocket.OPEN) {
                    client.send(JSON.stringify({ type: 'log', data: msg.data }));
                }
            }
        }
    });

    ws.on('close', () => {
        if (ws === executorClient) {
            console.log('Executor disconnected.');
            executorClient = null;
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Bridge running on port ${PORT}`);
});
