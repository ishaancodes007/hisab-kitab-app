// Reads a notebook photo or spoken words with Claude. The API key stays on the server.
import Anthropic from '@anthropic-ai/sdk';
import { createHash, timingSafeEqual } from 'node:crypto';

export const maxDuration = 60;

const hash = s => createHash('sha256').update(String(s)).digest();

export default async function handler(req, res) {
  const { ANTHROPIC_API_KEY, SHOP_PIN } = process.env;
  // Both are required, so a public link can never spend the key without the PIN.
  const ready = Boolean(ANTHROPIC_API_KEY && SHOP_PIN);
  if (req.method === 'GET') return res.status(200).json({ ready });
  if (req.method !== 'POST') return res.status(405).json({ code: 'method' });
  if (!ready) return res.status(503).json({ code: 'off' });
  if (!timingSafeEqual(hash(req.headers['x-shop-pin'] ?? ''), hash(SHOP_PIN))) {
    return res.status(401).json({ code: 'pin' });
  }

  const { prompt, image } = req.body ?? {};
  if (typeof prompt !== 'string' || !prompt || prompt.length > 20000 ||
      (image !== undefined && (typeof image !== 'string' || image.length > 3_000_000))) {
    return res.status(400).json({ code: 'bad_request' });
  }

  const content = [];
  if (image) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } });
  content.push({ type: 'text', text: prompt });

  try {
    const client = new Anthropic({ timeout: 55_000, maxRetries: 0 });
    const message = await client.beta.messages.stream({
      model: 'claude-opus-5-6',
      max_tokens: 16000,
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      messages: [{ role: 'user', content }],
    }).finalMessage();

    if (message.stop_reason !== 'end_turn') return res.status(502).json({ code: 'invalid_json' });
    const text = message.content.filter(b => b.type === 'text').map(b => b.text).join('');
    try {
      return res.status(200).json(JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)));
    } catch {
      return res.status(502).json({ code: 'invalid_json' });
    }
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return res.status(429).json({ code: 'rate_limited' });
    console.error(error instanceof Anthropic.APIError ? `API ${error.status}: ${error.message}` : error);
    return res.status(502).json({ code: 'upstream_error' });
  }
}
