const http = require('http');
const express = require('express');
const { WebSocketServer } = require('ws');
const cfg = require('./src/config');
const { Session } = require('./src/session');
const { makeCall } = require('./src/exotel');

const app = express();
app.use((req, _res, next) => { console.log(`[http] ${req.method} ${req.originalUrl}`); next(); });
app.use(express.json());
app.get('/', (_, res) => res.send('Calling agent is running'));

// Trigger an outbound call:  POST /call  {"to":"+919876543210"}
app.post('/call', async (req, res) => {
  try { res.json(await makeCall(req.body.to)); }
  catch (e) { console.error(e.message); res.status(500).json({ error: e.message }); }
});

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true }); // Exotel Voicebot connects here
server.on('upgrade', (req, socket, head) => {
  console.log(`[ws] upgrade request ${req.url} from ${req.socket.remoteAddress}`);
  if (!req.url.startsWith('/media')) { console.warn('[ws] rejected: path must start with /media'); return socket.destroy(); }
  wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, req));
});
wss.on('connection', ws => {
  console.log('[ws] Exotel connected');
  const s = new Session(ws);
  ws.on('message', d => { try { s.onMessage(JSON.parse(d)); } catch (e) { console.error('[ws]', e.message); } });
  ws.on('close', (code) => { console.log('[ws] closed', code); s.close(); });
  ws.on('error', e => console.error('[ws error]', e.message));
});

const missing = [['SARVAM_API_KEY', cfg.sarvam.key], ['CARTESIA_API_KEY', cfg.cartesia.key], ['EXOTEL_ACCOUNT_SID', cfg.exotel.sid],
  ['EXOTEL_API_KEY', cfg.exotel.key], ['EXOTEL_API_TOKEN', cfg.exotel.token], ['EXOTEL_CALLER_ID', cfg.exotel.callerId], ['EXOTEL_APP_ID', cfg.exotel.appId]]
  .filter(([, v]) => !v).map(([k]) => k);
if (missing.length) console.warn('[config] missing in .env:', missing.join(', '));
process.on('unhandledRejection', e => console.error('[unhandledRejection]', e));
process.on('uncaughtException', e => console.error('[uncaughtException]', e));
server.listen(cfg.port, () => console.log(`Listening on :${cfg.port}  (websocket path /media)`));
