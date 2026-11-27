const cfg = require('./config');
const { rms } = require('./audio');
const { transcribe } = require('./stt');
const { chat } = require('./llm');
const { synthesize } = require('./tts');

const FRAME = 320;      // 20ms @ 8kHz PCM16
const FRAME_MS = 20;
const OUT_CHUNK = 3200; // 200ms; multiple of 320 as Exotel requires

// One Session per phone call (one websocket).
class Session {
  constructor(ws, provider = cfg.telephony) {
    this.ws = ws;
    this.plivo = provider === 'plivo';
    this.streamSid = null;
    this.callSid = null;
    this.history = [];
    this.pending = Buffer.alloc(0); // partial-frame carry
    this.utter = [];                // frames of current utterance
    this.speechMs = 0; this.silenceMs = 0; this.inSpeech = false;
    this.gen = 0;                   // bumped to cancel an in-flight reply
    this.playUntil = 0;             // when queued agent audio finishes playing
    this.bargeMs = 0;
    this.busy = false;
    this.closed = false;
    this.started = false;
  }

  onMessage(msg) {
    // Inbound flows can omit stream_sid on some events; pick it up wherever it appears.
    if (!this.streamSid) this.streamSid = msg.stream_sid || msg.streamSid || msg.streamId || msg.start?.stream_sid || msg.start?.streamId || null;
    switch (msg.event) {
      case 'connected': console.log('[call] connected event'); break;
      case 'start':
        if (this.started) break; // ignore duplicate start events
        this.started = true;
        if (this.plivo) { // Plivo: {event:'start', start:{callId, streamId, ...}}
          this.streamSid = msg.start?.streamId || msg.streamId || this.streamSid;
          this.callSid = msg.start?.callId;
          console.log(`[call] start ${this.callSid} stream=${this.streamSid} format=${JSON.stringify(msg.start?.mediaFormat)}`);
        } else {
          this.streamSid = msg.stream_sid || msg.start?.stream_sid || this.streamSid;
          this.callSid = msg.start?.call_sid;
          console.log(`[call] start ${this.callSid} from=${msg.start?.from} to=${msg.start?.to} stream=${this.streamSid}`);
        }
        this.speak(cfg.greeting, this.gen).catch(e => console.error('[greeting error]', e.message));
        break;
      case 'media':
        if (!this.started) { // 'start' never arrived (seen on some inbound setups): begin anyway
          this.started = true;
          console.warn('[call] media before start; greeting anyway');
          this.speak(cfg.greeting, this.gen).catch(e => console.error('[greeting error]', e.message));
        }
        this.onAudio(Buffer.from(msg.media.payload, 'base64'));
        break;
      case 'dtmf': console.log('[call] dtmf', msg.dtmf?.digit); break;
      case 'clearedAudio': case 'playedStream': break; // Plivo acks for clearAudio / checkpoint
      case 'stop': console.log('[call] stop', this.callSid); this.close(); break;
    }
  }

  get agentSpeaking() { return Date.now() < this.playUntil; }

  onAudio(buf) {
    this.pending = Buffer.concat([this.pending, buf]);
    while (this.pending.length >= FRAME) {
      const frame = this.pending.subarray(0, FRAME);
      this.pending = this.pending.subarray(FRAME);
      this.onFrame(Buffer.from(frame));
    }
  }

  onFrame(frame) {
    const voiced = rms(frame) > cfg.vad.threshold;

    // Barge-in: caller talks over the agent (or while it is still thinking)
    if (this.agentSpeaking || this.busy) {
      this.bargeMs = voiced ? this.bargeMs + FRAME_MS : 0;
      if (this.bargeMs >= 300) { this.interrupt(); this.bargeMs = 0; }
      else if (this.agentSpeaking) return;
    }

    if (voiced) {
      this.utter.push(frame); this.speechMs += FRAME_MS; this.silenceMs = 0; this.inSpeech = true;
    } else if (this.inSpeech) {
      this.utter.push(frame); this.silenceMs += FRAME_MS;
      if (this.silenceMs >= cfg.vad.endSilenceMs) this.endUtterance();
    }
  }

  endUtterance() {
    const pcm = Buffer.concat(this.utter);
    const long = this.speechMs >= cfg.vad.minSpeechMs;
    this.utter = []; this.speechMs = 0; this.silenceMs = 0; this.inSpeech = false;
    if (long) this.respond(pcm);
  }

  interrupt() {
    this.gen++;
    this.busy = false;
    this.playUntil = 0;
    this.send(this.plivo
      ? { event: 'clearAudio', streamId: this.streamSid }
      : { event: 'clear', stream_sid: this.streamSid });
  }

  async respond(pcm) {
    const gen = ++this.gen;
    this.busy = true;
    try {
      const t0 = Date.now();
      const text = await transcribe(pcm);
      if (gen !== this.gen) return;
      console.log(`[user] ${text}  (stt ${Date.now() - t0}ms)`);
      if (!text) return;
      this.history.push({ role: 'user', content: text });
      const t1 = Date.now();
      const reply = await chat(this.history.slice(-12));
      if (gen !== this.gen) return;
      console.log(`[agent] ${reply}  (llm ${Date.now() - t1}ms)`);
      if (!reply) return;
      this.history.push({ role: 'assistant', content: reply });
      await this.speak(reply, gen);
    } catch (e) {
      console.error('[turn error]', e.message);
    } finally {
      if (gen === this.gen) this.busy = false;
    }
  }

  // Synthesize sentence-by-sentence so the caller hears the first sentence sooner.
  async speak(text, gen) {
    const parts = text.match(/[^.!?।]+[.!?।]*/g) || [text];
    for (const p of parts.map(s => s.trim()).filter(Boolean)) {
      if (gen !== this.gen || this.closed) return;
      const pcm = await synthesize(p);
      if (gen !== this.gen || this.closed) return;
      this.play(pcm);
    }
  }

  play(pcm) {
    for (let i = 0; i < pcm.length; i += OUT_CHUNK) {
      let chunk = pcm.subarray(i, i + OUT_CHUNK);
      if (chunk.length % FRAME) chunk = Buffer.concat([chunk, Buffer.alloc(FRAME - (chunk.length % FRAME))]);
      const payload = chunk.toString('base64');
      this.send(this.plivo
        ? { event: 'playAudio', media: { contentType: 'audio/x-l16', sampleRate: cfg.sampleRate, payload } }
        : { event: 'media', stream_sid: this.streamSid, media: { payload } });
    }
    const dur = (pcm.length / 2 / cfg.sampleRate) * 1000;
    this.playUntil = Math.max(this.playUntil, Date.now()) + dur;
  }

  send(obj) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(obj)); }
  close() { this.closed = true; this.gen++; }
}
module.exports = { Session };
