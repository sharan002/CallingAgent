const cfg = require('./config');

const ENV_NAMES = { authId: 'PLIVO_AUTH_ID', authToken: 'PLIVO_AUTH_TOKEN', callerId: 'PLIVO_CALLER_ID', publicUrl: 'PUBLIC_URL' };

// Audio we ask Plivo to stream. L16 @ 8kHz = raw 16-bit PCM, the same format the
// rest of the pipeline (VAD / STT / TTS) already uses, so no codec conversion is needed.
const STREAM_CONTENT_TYPE = 'audio/x-l16;rate=8000';

// Plivo XML returned by the Answer URL. Tells Plivo to open a bidirectional
// WebSocket to this server and keep the call alive while it is connected.
function answerXml(wsUrl) {
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return '<?xml version="1.0" encoding="UTF-8"?>\n<Response>' +
    `<Stream bidirectional="true" keepCallAlive="true" contentType="${STREAM_CONTENT_TYPE}">${esc(wsUrl)}</Stream>` +
    '</Response>';
}

// wss:// URL Plivo should connect to. PUBLIC_URL wins; otherwise derive from the request
// (works behind ngrok/reverse proxies that forward the Host header).
function wsUrlFor(req) {
  const base = cfg.plivo.publicUrl
    ? cfg.plivo.publicUrl.replace(/\/+$/, '')
    : `https://${req.get('x-forwarded-host') || req.get('host')}`;
  return base.replace(/^http/i, 'ws') + '/media';
}

// Plivo calls `to` first; when they answer it requests answer_url, which returns the <Stream> XML.
async function makeCall(to) {
  const p = cfg.plivo;
  if (!to) throw new Error('"to" phone number required');
  for (const k of Object.keys(ENV_NAMES))
    if (!p[k]) throw new Error(`Missing ${ENV_NAMES[k]} in .env`);
  const res = await fetch(`https://api.plivo.com/v1/Account/${p.authId}/Call/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Basic ' + Buffer.from(`${p.authId}:${p.authToken}`).toString('base64'),
    },
    body: JSON.stringify({
      from: p.callerId,
      to: to.replace(/^\+/, ''),
      answer_url: p.publicUrl.replace(/\/+$/, '') + '/answer',
      answer_method: 'POST',
    }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Plivo ${res.status}: ${text}`);
  return JSON.parse(text);
}

module.exports = { makeCall, answerXml, wsUrlFor, STREAM_CONTENT_TYPE };
