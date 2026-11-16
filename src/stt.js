const cfg = require('./config');
const { pcmToWav } = require('./audio');

async function transcribe(pcm) {
  const form = new FormData();
  form.append('file', new Blob([pcmToWav(pcm, cfg.sampleRate)], { type: 'audio/wav' }), 'audio.wav');
  form.append('model', cfg.sarvam.sttModel);
  form.append('language_code', cfg.sarvam.sttLanguage);
  if (cfg.sarvam.sttModel.startsWith('saaras')) form.append('mode', cfg.sarvam.sttMode);
  const res = await fetch('https://api.sarvam.ai/speech-to-text', {
    method: 'POST', headers: { 'api-subscription-key': cfg.sarvam.key }, body: form,
  });
  if (!res.ok) throw new Error(`Sarvam STT ${res.status}: ${await res.text()}`);
  const j = await res.json();
  return (j.transcript || '').trim();
}
module.exports = { transcribe };
