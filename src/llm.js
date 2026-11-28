const cfg = require('./config');
const { getContext } = require('./rag');

// Appended to the system prompt only when retrieval found something for this turn.
function withKnowledge(prompt, knowledge) {
  if (!knowledge) return prompt;
  return `${prompt}\n\nCompany knowledge base for Appin Technology, Coimbatore (the company you represent on this call). ` +
    'Answer company, course, fee, placement, trainer and location questions using ONLY these facts. ' +
    'If the answer is not here, say you are not sure and offer a callback from the team. ' +
    'Speak the answer naturally in 1-2 short sentences; never read out links or lists.\n\n' + knowledge;
}

async function chat(history) {
  const knowledge = await getContext(history); // '' on any failure -> behaves exactly as before
  const messages = [{ role: 'system', content: withKnowledge(cfg.systemPrompt, knowledge) }, ...history];
  const useOpenAI = cfg.llmProvider === 'openai';
  const res = await fetch(useOpenAI ? 'https://api.openai.com/v1/chat/completions' : 'https://api.sarvam.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${useOpenAI ? cfg.openai.key : cfg.sarvam.key}`,
      ...(useOpenAI ? {} : { 'api-subscription-key': cfg.sarvam.key }),
    },
    body: JSON.stringify({ model: useOpenAI ? cfg.openai.model : cfg.sarvam.chatModel, messages, temperature: 0.5, max_tokens: 300 }),
  });
  if (!res.ok) throw new Error(`LLM ${res.status}: ${await res.text()}`);
  const j = await res.json();
  let text = j.choices?.[0]?.message?.content || '';
  text = text.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/[*#_`]/g, '').trim();
  return text;
}
module.exports = { chat };
