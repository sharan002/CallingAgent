require('dotenv').config();
const e = process.env;
module.exports = {
  port: +e.PORT || 7000,
  sampleRate: 8000, // Exotel voicebot / Plivo L16 stream is 8kHz 16-bit mono PCM
  telephony: (e.TELEPHONY_PROVIDER || 'plivo').toLowerCase(), // plivo | exotel
  llmProvider: (e.LLM_PROVIDER || 'sarvam').toLowerCase(), // sarvam | openai
  sarvam: {
    key: e.SARVAM_API_KEY,
    chatModel: e.SARVAM_CHAT_MODEL || 'sarvam-105b-conversations',
    sttModel: e.SARVAM_STT_MODEL || 'saaras:v3',
    sttLanguage: e.SARVAM_STT_LANGUAGE || 'unknown',
    sttMode: e.SARVAM_STT_MODE || 'transcribe',
    ttsModel: e.SARVAM_TTS_MODEL || 'bulbul:v3',
    ttsSpeaker: e.SARVAM_TTS_SPEAKER || 'kavya',
  },
  openai: { key: e.OPENAI_API_KEY, model: e.OPENAI_CHAT_MODEL || 'gpt-4o-mini' },
  ttsProvider: (e.TTS_PROVIDER || 'cartesia').toLowerCase(),
  cartesia: {
    key: e.CARTESIA_API_KEY,
    model: e.CARTESIA_MODEL || 'sonic-3',
    voiceId: e.CARTESIA_VOICE_ID,
    voiceName: e.CARTESIA_VOICE_NAME,
    language: e.CARTESIA_LANGUAGE || 'en',
  },
  // Agent behaviour
  language: e.AGENT_LANGUAGE || 'ta-IN', // BCP-47 code used for Sarvam TTS
  greeting: e.AGENT_GREETING || 'வணக்கம்! நான் Ether Services-இலிருந்து பேசுகிறேன். நான் உங்களுக்கு எப்படி உதவலாம்?',
  systemPrompt: e.AGENT_SYSTEM_PROMPT ||
    'You are a friendly voice assistant for Ether Services on a phone call. ' +
    'Reply in the same language the caller uses (Tamil, English or Tanglish). ' +
    'Keep replies to 1-2 short spoken sentences. No markdown, lists, emojis or symbols. ' +
    'If you do not know something, say so and offer a callback from the team.',
  vad: {
    threshold: +e.VAD_THRESHOLD || 600, // RMS level counted as speech; raise if line is noisy
    endSilenceMs: +e.VAD_END_SILENCE_MS || 800,
    minSpeechMs: +e.VAD_MIN_SPEECH_MS || 300,
  },
  plivo: {
    authId: e.PLIVO_AUTH_ID,
    authToken: e.PLIVO_AUTH_TOKEN,
    callerId: e.PLIVO_CALLER_ID, // your Plivo number in E.164 without '+', e.g. 9118XXXXXXXX
    publicUrl: e.PUBLIC_URL,     // public https URL of this server (ngrok / domain), no trailing slash
  },
  exotel: {
    sid: e.EXOTEL_ACCOUNT_SID,
    key: e.EXOTEL_API_KEY,
    token: e.EXOTEL_API_TOKEN,
    subdomain: e.EXOTEL_SUBDOMAIN || 'api.exotel.com', // api.in.exotel.com for Mumbai cluster
    callerId: e.EXOTEL_CALLER_ID, // your ExoPhone
    appId: e.EXOTEL_APP_ID,       // flow/app id containing the Voicebot applet
  },
};
