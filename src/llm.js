const cfg = require('./config');

async function chat(history) {
  const messages = [{ role: 'system', content: cfg.systemPrompt }, ...history];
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
