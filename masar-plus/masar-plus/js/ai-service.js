// ai-service.js — Dual AI: DeepSeek (via proxy) + Gemini (direct) fallback

export class AIService {
  constructor(apiKey) {
    this.apiKey = apiKey;
    this.history = [];
    this.activeProvider = null;
    this.proxyUrl = '/.netlify/functions/chat';
    this.geminiKey = 'AIzaSyDXV_7_3CL5I2MyLR80I4UcZj8SoGJ9lFU';
    this.geminiModel = null;
  }

  async findWorkingModel() {
    // Try 1: DeepSeek via Netlify proxy
    try {
      console.log('🔍 Testing DeepSeek via proxy...');
      const res = await fetch(this.proxyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'deepseek-chat',
          messages: [{ role: 'user', content: 'Hi' }],
          max_tokens: 5
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.choices?.[0]?.message?.content) {
          this.activeProvider = 'deepseek';
          console.log('✅ DeepSeek connected!');
          return 'deepseek-chat';
        }
      }
    } catch (e) {
      console.log('❌ DeepSeek proxy unavailable');
    }

    // Try 2: Gemini direct (CORS-friendly)
    const geminiModels = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
    for (const model of geminiModels) {
      try {
        console.log(`🔍 Testing Gemini ${model}...`);
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-goog-api-key': this.geminiKey },
          body: JSON.stringify({
            contents: [{ parts: [{ text: 'Hi' }] }],
            generationConfig: { maxOutputTokens: 5 }
          })
        });
        if (res.ok) {
          const data = await res.json();
          if (data.candidates?.[0]?.content?.parts?.[0]?.text) {
            this.activeProvider = 'gemini';
            this.geminiModel = model;
            console.log(`✅ Gemini connected: ${model}`);
            return model;
          }
        }
      } catch (e) { /* try next */ }
    }

    console.warn('❌ No AI provider available. Using local mode.');
    return null;
  }

  async chat(userMessage, systemContext) {
    // Try active provider first, fallback to other
    let response = null;

    if (this.activeProvider === 'deepseek') {
      response = await this._chatDeepSeek(userMessage, systemContext);
      if (!response) {
        // DeepSeek failed mid-chat, try Gemini
        response = await this._chatGemini(userMessage, systemContext);
      }
    } else if (this.activeProvider === 'gemini') {
      response = await this._chatGemini(userMessage, systemContext);
    }

    if (response) {
      this.history.push({ role: 'user', content: userMessage });
      this.history.push({ role: 'assistant', content: response });
    }
    return response;
  }

  async _chatDeepSeek(userMessage, systemContext) {
    try {
      const messages = [
        { role: 'system', content: systemContext },
        ...this.history.slice(-6),
        { role: 'user', content: userMessage }
      ];
      const res = await fetch(this.proxyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'deepseek-chat', messages, max_tokens: 1024, temperature: 0.75 })
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data.choices?.[0]?.message?.content || null;
    } catch (e) {
      console.error('DeepSeek error:', e.message);
      return null;
    }
  }

  async _chatGemini(userMessage, systemContext) {
    const model = this.geminiModel || 'gemini-flash-latest';
    try {
      const contents = [
        { role: 'user', parts: [{ text: systemContext }] },
        { role: 'model', parts: [{ text: 'مفهوم، أنا جاهز.' }] },
        ...this.history.slice(-6).map(h => ({
          role: h.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: h.content }]
        })),
        { role: 'user', parts: [{ text: userMessage }] }
      ];
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-goog-api-key': this.geminiKey },
        body: JSON.stringify({ contents, generationConfig: { maxOutputTokens: 1024, temperature: 0.75 } })
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data.candidates?.[0]?.content?.parts?.[0]?.text || null;
    } catch (e) {
      console.error('Gemini error:', e.message);
      return null;
    }
  }
}
