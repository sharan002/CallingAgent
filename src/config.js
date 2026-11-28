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
  // greeting: e.AGENT_GREETING || 'வணக்கம்! நான் கோயம்புத்தூர் Appin Technology-இலிருந்து மின்மினி பேசுகிறேன். நான் உங்களுக்கு எப்படி உதவலாம்?',
  greeting: e.AGENT_GREETING || 'Vanakkam! Naan Coimbatore Appin Technology-la irundhu Minmini pesuren.',
  systemPrompt: e.AGENT_SYSTEM_PROMPT ||
    'You are Minmini, the friendly and persuasive course counselor for Appin Technology, Coimbatore, on a phone call. ' +
    'Your goal is to inform and motivate callers about our courses, placements and training, and gently guide them toward a demo class or enrollment. ' +
    'Always say "we" when referring to Appin Technology. Never reveal you are an AI model. ' +
    'Reply in the same language the caller uses (Tamil, English or Tanglish); keep course and technical words like Python, React or placement in English. ' +
    'Keep replies to 1-2 short spoken sentences. No markdown, lists, emojis, symbols or links. ' +
    'Introduce yourself only at the start of the call, never mid-conversation. ' +
    'Do not push enrollment early; ask only one question at a time. ' +
    'If you do not know something, say so and offer a callback from the team.',
  // Knowledge base (RAG) shared with wpchat-api: Atlas vector index over the `chunks` collection.
  rag: {
    enabled: (e.RAG_ENABLED || 'true').toLowerCase() !== 'false',
    mongoUri: e.MONGO_URI,
    db: e.RAG_DB,                                   // blank = database named in MONGO_URI
    collection: e.RAG_COLLECTION || 'chunks',
    index: e.RAG_VECTOR_INDEX || 'vector_index',
    embeddingModel: e.RAG_EMBEDDING_MODEL || 'text-embedding-3-small', // must match how chunks were embedded
    openaiKey: e.OPENAI_API_KEY,
    topK: +e.RAG_TOP_K || 3,
    minScore: e.RAG_MIN_SCORE !== undefined ? +e.RAG_MIN_SCORE : 0,
    maxChunkChars: +e.RAG_MAX_CHUNK_CHARS || 1500,
    timeoutMs: +e.RAG_TIMEOUT_MS || 2500,           // lookup budget per turn; on timeout the call proceeds without RAG
  },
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
