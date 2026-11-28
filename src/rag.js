// Retrieval for the voice agent: embeds the caller's question and runs an Atlas $vectorSearch
// over the same `chunks` collection / `vector_index` that wpchat-api's text chatbot uses
// (OpenAI text-embedding-3-small, field `embedding`). Read-only: this service never writes to it.
//
// Fail-open by design: any problem (disabled, no creds, Mongo/OpenAI down, timeout) returns []
// so the call carries on exactly as it did before RAG existed.
const { MongoClient } = require('mongodb');
const dns = require('dns');
const cfg = require('./config');

// mongodb+srv:// needs SRV lookups, which the local resolver refuses here; wpchat-api pins the same
// public resolvers. This only affects dns.resolve*() (SRV/TXT), not normal hostname lookups.
dns.setServers(['1.1.1.1', '8.8.8.8']);

const r = cfg.rag;
let clientPromise = null;

function enabled() { return r.enabled && !!r.mongoUri && !!r.openaiKey; }

function getCollection() {
  if (!clientPromise) {
    clientPromise = new MongoClient(r.mongoUri, { serverSelectionTimeoutMS: 5000, maxPoolSize: 5 })
      .connect()
      .catch(e => { clientPromise = null; throw e; }); // allow a retry on the next turn
  }
  return clientPromise.then(c => c.db(r.db || undefined).collection(r.collection));
}

async function embed(text, signal) {
  const res = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${r.openaiKey}` },
    body: JSON.stringify({ model: r.embeddingModel, input: text }),
    signal,
  });
  if (!res.ok) throw new Error(`embeddings ${res.status}: ${await res.text()}`);
  return (await res.json()).data[0].embedding;
}

// Short follow-ups ("and the fees?") embed poorly on their own, so prepend the previous caller turn.
function buildQuery(history) {
  const users = history.filter(m => m.role === 'user').map(m => m.content);
  const last = users[users.length - 1] || '';
  if (last.trim().split(/\s+/).length < 4 && users.length > 1) return `${users[users.length - 2]} ${last}`.trim();
  return last.trim();
}

async function search(query) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), r.timeoutMs);
  try {
    const queryVector = await embed(query, ctrl.signal);
    const col = await getCollection();
    const docs = await col.aggregate([
      { $vectorSearch: { index: r.index, path: 'embedding', queryVector, numCandidates: 100, limit: r.topK } },
      { $project: { _id: 0, text: 1, score: { $meta: 'vectorSearchScore' } } },
    ], { maxTimeMS: r.timeoutMs }).toArray();
    return docs.filter(d => d.text && d.score >= r.minScore);
  } finally {
    clearTimeout(timer);
  }
}

// Returns the knowledge text for this turn ('' when nothing relevant / RAG unavailable).
async function getContext(history) {
  if (!enabled()) return '';
  const query = buildQuery(history);
  if (query.length < 3) return '';
  const t0 = Date.now();
  try {
    // Hard cap on the whole lookup so a slow Mongo/OpenAI can never stall the call.
    const docs = await Promise.race([
      search(query),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), r.timeoutMs + 200)),
    ]);
    console.log(`[rag] "${query.slice(0, 60)}" -> ${docs.length} chunk(s) top=${docs[0]?.score?.toFixed(3) ?? '-'} (${Date.now() - t0}ms)`);
    return docs.map(d => d.text.slice(0, r.maxChunkChars)).join('\n---\n');
  } catch (e) {
    console.warn(`[rag] skipped (${Date.now() - t0}ms): ${e.message}`);
    return '';
  }
}

// Open the Mongo connection at startup so the first caller question doesn't pay for it.
function warmup() {
  if (!enabled()) { console.log('[rag] disabled (RAG_ENABLED=false or MONGO_URI/OPENAI_API_KEY missing)'); return; }
  getCollection()
    .then(c => c.estimatedDocumentCount())
    .then(n => console.log(`[rag] ready: ${n} chunks in ${r.collection} (index ${r.index}, topK ${r.topK})`))
    .catch(e => console.warn('[rag] warmup failed, will retry per call:', e.message));
}

module.exports = { getContext, warmup, enabled };
