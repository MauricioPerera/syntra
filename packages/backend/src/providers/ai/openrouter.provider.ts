import { env } from '../../env.js';

const BASE_URL = 'https://openrouter.ai/api/v1';

function getHeaders() {
  return {
    Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
    'Content-Type': 'application/json',
    'HTTP-Referer': env.CORS_ORIGINS.split(',')[0]?.trim() ?? 'http://localhost',
  };
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatCompletionOptions {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  max_tokens?: number;
  stream?: boolean;
  system_prompt?: string;
}

/**
 * Chat completion (non-streaming).
 */
export async function chatCompletion(options: ChatCompletionOptions): Promise<{
  content: string;
  usage: { input_tokens: number; output_tokens: number };
  model: string;
}> {
  const messages = options.system_prompt
    ? [{ role: 'system' as const, content: options.system_prompt }, ...options.messages]
    : options.messages;

  const response = await fetch(`${BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({
      model: options.model,
      messages,
      temperature: options.temperature ?? 0.7,
      max_tokens: options.max_tokens,
      stream: false,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`OpenRouter error (${response.status}): ${error}`);
  }

  const data: any = await response.json();
  const choice = data.choices?.[0];

  return {
    content: choice?.message?.content ?? '',
    usage: {
      input_tokens: data.usage?.prompt_tokens ?? 0,
      output_tokens: data.usage?.completion_tokens ?? 0,
    },
    model: data.model ?? options.model,
  };
}

/**
 * Chat completion with SSE streaming.
 * Returns a ReadableStream of SSE-formatted chunks.
 */
export function chatCompletionStream(options: ChatCompletionOptions): ReadableStream {
  const messages = options.system_prompt
    ? [{ role: 'system' as const, content: options.system_prompt }, ...options.messages]
    : options.messages;

  return new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();

      try {
        const response = await fetch(`${BASE_URL}/chat/completions`, {
          method: 'POST',
          headers: getHeaders(),
          body: JSON.stringify({
            model: options.model,
            messages,
            temperature: options.temperature ?? 0.7,
            max_tokens: options.max_tokens,
            stream: true,
          }),
        });

        if (!response.ok) {
          const error = await response.text();
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: `OpenRouter error: ${error}` })}\n\n`));
          controller.close();
          return;
        }

        const reader = response.body!.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed || trimmed === 'data: [DONE]') continue;
            if (trimmed.startsWith('data: ')) {
              controller.enqueue(encoder.encode(`${trimmed}\n\n`));
            }
          }
        }

        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      } catch (err: any) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: err.message })}\n\n`));
      } finally {
        controller.close();
      }
    },
  });
}

/**
 * Generate embeddings via OpenRouter.
 */
export async function generateEmbedding(model: string, input: string | string[]): Promise<{
  embeddings: number[][];
  usage: { input_tokens: number };
}> {
  const response = await fetch(`${BASE_URL}/embeddings`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ model, input }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`OpenRouter embeddings error (${response.status}): ${error}`);
  }

  const data: any = await response.json();

  return {
    embeddings: data.data?.map((d: any) => d.embedding) ?? [],
    usage: { input_tokens: data.usage?.prompt_tokens ?? 0 },
  };
}

/**
 * Generate images via OpenRouter (uses OpenAI-compatible endpoint).
 */
export async function generateImage(options: {
  model: string;
  prompt: string;
  n?: number;
  size?: string;
}): Promise<{ images: Array<{ url?: string; b64_json?: string }>; model: string }> {
  const response = await fetch(`${BASE_URL}/images/generations`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({
      model: options.model,
      prompt: options.prompt,
      n: options.n ?? 1,
      size: options.size ?? '1024x1024',
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`OpenRouter image error (${response.status}): ${error}`);
  }

  const data: any = await response.json();
  return {
    images: data.data ?? [],
    model: options.model,
  };
}
