import { WebSocketServer } from 'ws';
import { verifyAccessToken } from '../utils/jwt.js';
import { logger } from '../utils/logger.js';

const liveSessionClients = new Map(); // sessionId -> Set<WebSocket>
const cyberCellClients = new Set(); // Set<WebSocket>

function addToMapSet(map, key, ws) {
  if (!map.has(key)) map.set(key, new Set());
  map.get(key).add(ws);
}

function removeFromMapSet(map, key, ws) {
  const set = map.get(key);
  if (!set) return;
  set.delete(ws);
  if (set.size === 0) map.delete(key);
}

export function attachWebSocketServer(httpServer) {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = urlObj.pathname;

    if (pathname !== '/ws/live' && pathname !== '/ws/cyber-cell') {
      socket.destroy();
      return;
    }

    const token = urlObj.searchParams.get('token');
    let user = null;
    if (token) {
      try {
        user = verifyAccessToken(token);
      } catch {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
    }

    if (pathname === '/ws/cyber-cell') {
      if (!user || !['CYBER_CELL_OFFICER', 'ADMIN'].includes(user.role)) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.user = user;
      ws.pathname = pathname;
      ws.sessionId = urlObj.searchParams.get('sessionId') || null;
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws) => {
    if (ws.pathname === '/ws/cyber-cell') {
      cyberCellClients.add(ws);
      ws.send(
        JSON.stringify({
          event: 'CONNECTED',
          channel: 'cyber-cell',
          message: 'Subscribed to live Cyber Cell incident alerts.',
          timestamp: new Date().toISOString(),
        })
      );

      ws.on('close', () => cyberCellClients.delete(ws));
      ws.on('error', () => cyberCellClients.delete(ws));
      return;
    }

    // /ws/live
    if (ws.sessionId) {
      addToMapSet(liveSessionClients, ws.sessionId, ws);
    }

    ws.send(
      JSON.stringify({
        event: 'CONNECTED',
        channel: 'live',
        sessionId: ws.sessionId,
        message: 'Connected to VoiceGuard live analysis stream.',
        timestamp: new Date().toISOString(),
      })
    );

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'SUBSCRIBE' && msg.sessionId) {
          if (ws.sessionId) removeFromMapSet(liveSessionClients, ws.sessionId, ws);
          ws.sessionId = msg.sessionId;
          addToMapSet(liveSessionClients, ws.sessionId, ws);
          ws.send(JSON.stringify({ event: 'SUBSCRIBED', sessionId: ws.sessionId }));
        } else if (msg.type === 'PING') {
          ws.send(JSON.stringify({ event: 'PONG', timestamp: new Date().toISOString() }));
        }
      } catch {
        ws.send(JSON.stringify({ event: 'ERROR', message: 'Invalid JSON message' }));
      }
    });

    ws.on('close', () => {
      if (ws.sessionId) removeFromMapSet(liveSessionClients, ws.sessionId, ws);
    });
    ws.on('error', () => {
      if (ws.sessionId) removeFromMapSet(liveSessionClients, ws.sessionId, ws);
    });
  });

  logger.info('WebSocket hub attached', { paths: ['/ws/live', '/ws/cyber-cell'] });
  return wss;
}

export function broadcastToLiveSession(sessionId, event, payload) {
  const clients = liveSessionClients.get(sessionId);
  if (!clients || clients.size === 0) return;
  const data = JSON.stringify({ event, sessionId, payload, timestamp: new Date().toISOString() });
  for (const ws of clients) {
    if (ws.readyState === 1) ws.send(data);
  }
}

export function broadcastToCyberCell(event, payload) {
  if (cyberCellClients.size === 0) return;
  const data = JSON.stringify({ event, payload, timestamp: new Date().toISOString() });
  for (const ws of cyberCellClients) {
    if (ws.readyState === 1) ws.send(data);
  }
}
