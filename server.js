const express = require('express');
const http = require('http');
const { WebSocketServer, WebSocket } = require('ws');
const path = require('path');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// Serve the static UI from the 'public' folder
app.use(express.static(path.join(__dirname, 'public')));

// Store connected clients
const clients = new Set();

wss.on('connection', (ws) => {
    clients.add(ws);
    console.log('New client connected. Total:', clients.size);

    ws.on('message', (data) => {
        let message;
        try {
            message = JSON.parse(data);
        } catch (e) {
            return;
        }

        // Case 1: Browser is sending code to execute
        if (message.type === 'execute_code') {
            // Forward to all other connected clients (i.e., the executors)
            const payload = JSON.stringify({ type: 'run', code: message.code });
            for (const client of clients) {
                if (client !== ws && client.readyState === WebSocket.OPEN) {
                    client.send(payload);
                }
            }
            // Confirm back to the browser
            ws.send(JSON.stringify({ type: 'confirm', data: 'Code dispatched.' }));
        }

        // Case 2: Executor is sending output back
        if (message.type === 'executor_output') {
            // Broadcast output to all connected browsers
            const payload = JSON.stringify({ type: 'log', data: message.data });
            for (const client of clients) {
                if (client !== ws && client.readyState === WebSocket.OPEN) {
                    client.send(payload);
                }
            }
        }
    });

    ws.on('close', () => {
        clients.delete(ws);
        console.log('Client disconnected. Total:', clients.size);
    });

    ws.on('error', (err) => {
        console.error('WebSocket error:', err);
        clients.delete(ws);
    });
});

// Render provides the PORT environment variable
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});
