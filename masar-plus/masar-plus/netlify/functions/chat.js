// Netlify Serverless Function — Proxy for DeepSeek API
// This runs on the server so there's no CORS issue

exports.handler = async (event) => {
  // Only allow POST
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method not allowed' };
  }

  const DEEPSEEK_KEY = 'sk-6d68aa34a3984ed1b3124f22d64e9252';

  try {
    const { messages, model, max_tokens, temperature } = JSON.parse(event.body);

    const response = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${DEEPSEEK_KEY}`
      },
      body: JSON.stringify({
        model: model || 'deepseek-chat',
        messages: messages || [],
        max_tokens: max_tokens || 1024,
        temperature: temperature || 0.75
      })
    });

    const data = await response.json();

    return {
      statusCode: response.ok ? 200 : response.status,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      },
      body: JSON.stringify(data)
    };
  } catch (error) {
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: { message: error.message } })
    };
  }
};
