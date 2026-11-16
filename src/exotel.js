const cfg = require('./config');

const ENV_NAMES = { sid: 'ACCOUNT_SID', key: 'API_KEY', token: 'API_TOKEN', callerId: 'CALLER_ID', appId: 'APP_ID' };

// Exotel calls `to` first, and when they answer runs your flow (the one with the Voicebot applet).
async function makeCall(to) {
  const x = cfg.exotel;
  if (!to) throw new Error('"to" phone number required');
  for (const k of Object.keys(ENV_NAMES))
    if (!x[k]) throw new Error(`Missing EXOTEL_${ENV_NAMES[k]} in .env`);
  const url = `https://${x.subdomain}/v1/Accounts/${x.sid}/Calls/connect.json`;
  const body = new URLSearchParams({
    From: to,
    CallerId: x.callerId,
    Url: `http://my.exotel.com/${x.sid}/exoml/start_voice/${x.appId}`,
  });
  const res = await fetch(url, {
    method: 'POST', body,
    headers: { Authorization: 'Basic ' + Buffer.from(`${x.key}:${x.token}`).toString('base64') },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Exotel ${res.status}: ${text}`);
  return JSON.parse(text);
}
module.exports = { makeCall };
