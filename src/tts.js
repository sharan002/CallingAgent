const cfg = require('./config');
const { wavToPcm } = require('./audio');

let cartesiaVoiceId = cfg.cartesia.voiceId;
async function resolveCartesiaVoice() {
  if (cartesiaVoiceId) return cartesiaVoiceId;
  const res = await fetch(`https://api.cartesia.ai/voices?q=${encodeURIComponent(cfg.cartesia.voiceName || '')}&limit=20`, {
    headers: { 'X-API-Key': cfg.cartesia.key, 'Cartesia-Version': '2025-04-16' },
  });
  if (!res.ok) throw new Error(`Cartesia voices ${res.status}: ${await res.text()}`);
  const list = (await res.json()).data || [];
  const v = list.find(x => x.name?.toLowerCase() === cfg.cartesia.voiceName?.toLowerCase()) || list[0];
  if (!v) throw new Error(`Cartesia voice "${cfg.cartesia.voiceName}" not found; set CARTESIA_VOICE_ID`);
  return (cartesiaVoiceId = v.id);
}

async function cartesia(text) {
  const res = await fetch('https://api.cartesia.ai/tts/bytes', {
    method: 'POST',
    headers: { 'X-API-Key': cfg.cartesia.key, 'Cartesia-Version': '2025-04-16', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model_id: cfg.cartesia.model,
      transcript: text,
      voice: { mode: 'id', id: await resolveCartesiaVoice() },
      language: cfg.cartesia.language,
      output_format: { container: 'raw', encoding: 'pcm_s16le', sample_rate: cfg.sampleRate },
    }),
  });
  if (!res.ok) throw new Error(`Cartesia TTS ${res.status}: ${await res.text()}`);
  return Buffer.from(await res.arrayBuffer());
}

async function sarvam(text) {
  const res = await fetch('https://api.sarvam.ai/text-to-speech', {
    method: 'POST',
    headers: { 'api-subscription-key': cfg.sarvam.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text, target_language_code: cfg.language, speaker: cfg.sarvam.ttsSpeaker,
      model: cfg.sarvam.ttsModel, speech_sample_rate: cfg.sampleRate,
    }),
  });
  if (!res.ok) throw new Error(`Sarvam TTS ${res.status}: ${await res.text()}`);
  const j = await res.json();
  return wavToPcm(Buffer.from(j.audios[0], 'base64'));
}

// returns raw 8kHz PCM16 mono
async function synthesize(text) {
  if (cfg.ttsProvider === 'cartesia') {
    try { return await cartesia(text); }
    catch (e) { console.error('[tts] cartesia failed, falling back to sarvam:', e.message); }
  }
  return sarvam(text);
}
module.exports = { synthesize };
