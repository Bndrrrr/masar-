// chat-engine.js — Handles the Live Conversational AI survey with Official Google Generative AI SDK
import { GoogleGenerativeAI } from "https://esm.run/@google/generative-ai";

export class ChatEngine {
  constructor(container, questions, phaseName, onComplete, lang, translations, scoringEngine, specData) {
    this.container = container;
    this.questions = questions;
    this.phaseName = phaseName;
    this.onComplete = onComplete;
    this.lang = lang;
    this.translations = translations;
    this.scoringEngine = scoringEngine;
    this.specData = specData;
    this.currentIndex = 0;
    this.answers = {};
    this.tempSelection = [];
    this.isTextMode = true;
    
    this.genAI = null;
    this.model = null;
    this._initAI();
  }

  _initAI() {
    const key = localStorage.getItem('masar-api-key');
    if (key && key.startsWith('AIza')) {
      this.genAI = new GoogleGenerativeAI(key);
      this.model = this.genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
    }
  }

  t(key) { return this.translations[this.lang]?.[key] || key; }

  txt(obj) {
    if (!obj) return '';
    if (typeof obj === 'string') return obj;
    return obj[this.lang] || obj['ar'] || '';
  }

  start() {
    this.container.innerHTML = `
      <div class="progress-header">
        <div class="progress-header__inner">
          <div class="progress-header__top">
            <span class="progress-header__phase">${this.phaseName}</span>
            <span class="progress-header__count" id="chatCount">0 / ${this.questions.length}</span>
          </div>
          <div class="progress-bar"><div class="progress-bar__fill" id="chatProgress" style="width:0%"></div></div>
        </div>
      </div>
      <div class="page" style="padding: 20px 0;">
        <div class="chat-container">
          <div class="chat-messages" id="chatMessages"></div>
          <div class="chat-options" id="chatOptions"></div>
          <div class="ai-qa__input-area">
            <input type="text" class="ai-qa__input" id="chatInput" placeholder="${this.lang === 'ar' ? 'تحدث معي، أو اختر من الخيارات...' : 'Talk to me, or choose an option...'}">
            <button class="ai-qa__btn" id="chatSend">↑</button>
          </div>
        </div>
      </div>`;
    
    this.msgContainer = document.getElementById('chatMessages');
    this.optContainer = document.getElementById('chatOptions');
    this.input = document.getElementById('chatInput');
    this.sendBtn = document.getElementById('chatSend');
    
    const welcome = this.lang === 'ar' ? 'أهلاً بك! أنا مسار AI، كيف حالك؟ أنا هنا لأدردش معك وأساعدك في اختيار تخصصك الجامعي. أخبرني، ماذا تحب؟' : "Hello! I'm Masar AI. How are you? I'm here to chat and help you choose your university major. Tell me, what do you like?";
    this.addAiMessage(welcome);
    
    this._setupInput();
    setTimeout(() => this.askNextQuestion(), 1000);
  }

  _setupInput() {
    const handleSend = () => {
      const text = this.input.value.trim();
      if (!text) return;
      this.input.value = '';
      this.handleTextAnswer(text);
    };
    this.sendBtn.addEventListener('click', handleSend);
    this.input.addEventListener('keypress', (e) => { if(e.key === 'Enter') handleSend(); });
  }

  addAiMessage(text) {
    const msg = document.createElement('div');
    msg.className = 'chat-bubble chat-bubble--ai';
    msg.innerHTML = `<span class="chat-bubble__meta">Masar AI</span>${text}`;
    this.msgContainer.appendChild(msg);
    this.scrollToBottom();
  }

  addUserMessage(text) {
    const msg = document.createElement('div');
    msg.className = 'chat-bubble chat-bubble--user';
    msg.innerHTML = text;
    this.msgContainer.appendChild(msg);
    this.scrollToBottom();
  }

  showTyping(callback) {
    const typing = document.createElement('div');
    typing.className = 'chat-bubble chat-bubble--ai';
    typing.id = 'typing';
    typing.innerHTML = `<div class="typing"><span></span><span></span><span></span></div>`;
    this.msgContainer.appendChild(typing);
    this.scrollToBottom();
    setTimeout(() => { typing.remove(); callback(); }, 1200);
  }

  scrollToBottom() { this.msgContainer.scrollTop = this.msgContainer.scrollHeight; }

  async handleTextAnswer(text) {
    this.addUserMessage(text);
    this.optContainer.innerHTML = '';
    
    if (this.model) {
      this.showTyping(async () => {
        try {
          const systemPrompt = `You are Masar AI, a career consultant. Help the user choose a major. Keep responses concise. Language: ${this.lang === 'ar' ? 'Arabic' : 'English'}.`;
          const result = await this.model.generateContent(systemPrompt + "\n\nUser: " + text);
          const response = await result.response;
          const aiResponse = response.text();
            
          this.addAiMessage(aiResponse);
          this._processKeywords(text);
          setTimeout(() => this.askNextQuestion(), 1500);
        } catch (e) {
          console.error('AI Error:', e);
          this.addAiMessage("Sorry, I'm having trouble connecting to Gemini. Switching to local mode...");
          this._processLegacyText(text);
        }
      });
    } else {
      this._processLegacyText(text);
    }
  }

  _processLegacyText(text) {
    this.showTyping(() => {
      this._processKeywords(text);
      const resp = this.lang === 'ar' ? 'جميل جداً! لنتعمق أكثر.' : "That's very interesting! Let's dive deeper.";
      this.addAiMessage(resp);
      setTimeout(() => this.askNextQuestion(), 1000);
    });
  }

  _processKeywords(text) {
    const lowerText = text.toLowerCase();
    for (const [id, field] of Object.entries(this.specData.fields)) {
      for (const kw of field.keywords || []) {
        if (lowerText.includes(kw.toLowerCase())) {
          const q = this.questions[this.currentIndex];
          if (q && q.options) {
             const matchedIdx = q.options.findIndex(opt => this.txt(opt.text).toLowerCase().includes(kw.toLowerCase()));
             if (matchedIdx >= 0) this.answers[q.id] = matchedIdx;
          }
        }
      }
    }
  }

  _getNextVisibleIndex(startIndex) {
    let idx = startIndex;
    while (idx < this.questions.length) {
      const q = this.questions[idx];
      if (!q.showIf) return idx;
      const targetAns = this.answers[q.showIf.questionId];
      const isMet = Array.isArray(targetAns) ? targetAns.includes(q.showIf.value) : targetAns === q.showIf.value;
      if (isMet) return idx;
      idx++;
    }
    return idx;
  }

  askNextQuestion() {
    const answeredCount = Object.keys(this.answers).length;
    if (answeredCount >= 3) {
      const currentScores = this.scoringEngine.scorePhase1(this.questions, this.answers);
      if (this.scoringEngine.checkCertainty(currentScores, 3, 40)) {
        this.finishSurvey(); return;
      }
    }
    this.currentIndex = this._getNextVisibleIndex(this.currentIndex);
    if (this.currentIndex >= this.questions.length) {
      this.finishSurvey(); return;
    }
    const q = this.questions[this.currentIndex];
    const pct = ((this.currentIndex + 1) / this.questions.length) * 100;
    document.getElementById('chatProgress').style.width = pct + '%';
    document.getElementById('chatCount').innerText = `${this.currentIndex + 1} / ${this.questions.length}`;
    this.showTyping(() => {
      this.addAiMessage(this.txt(q.text));
      this.renderOptions(q);
    });
  }

  finishSurvey() {
    this.showTyping(() => {
      this.addAiMessage(this.lang === 'ar' ? 'رائع! لقد جمعت معلومات كافية. جاري تحليل النتائج...' : "Great! I've gathered enough information. Analyzing your results now...");
      setTimeout(() => this.onComplete(this.answers), 1500);
    });
  }

  renderOptions(q) {
    this.optContainer.innerHTML = '';
    if (q.type === 'likert') {
      const labels = this.txt(q.labels);
      const div = document.createElement('div');
      div.className = 'likert-chat';
      div.innerHTML = `<div class="likert-chat__scale">${labels.map((l, i) => `<button class="likert-chat__btn" data-idx="${i}">${l}</button>`).join('')}</div>`;
      this.optContainer.appendChild(div);
      div.querySelectorAll('button').forEach(btn => {
        btn.addEventListener('click', () => this.handleAnswer(q, parseInt(btn.dataset.idx), btn.innerText));
      });
    } else {
      const isMulti = q.type === 'multi-select';
      q.options.forEach((opt, i) => {
        const btn = document.createElement('button');
        btn.className = 'btn btn--secondary';
        btn.innerText = this.txt(opt.text);
        btn.addEventListener('click', () => {
          if (isMulti) {
            const idx = i;
            if (this.tempSelection.includes(idx)) {
              this.tempSelection = this.tempSelection.filter(item => item !== idx);
              btn.classList.remove('btn--primary'); btn.classList.add('btn--secondary');
            } else {
              this.tempSelection.push(idx);
              btn.classList.remove('btn--secondary'); btn.classList.add('btn--primary');
            }
            this.updateDoneBtn(q);
          } else {
            this.handleAnswer(q, i, this.txt(opt.text));
          }
        });
        this.optContainer.appendChild(btn);
      });
      if (isMulti) {
        const doneBtn = document.createElement('button');
        doneBtn.className = 'btn btn--primary';
        doneBtn.id = 'doneBtn';
        doneBtn.style.display = 'none';
        doneBtn.innerText = this.lang === 'ar' ? 'تم الاختيار' : 'Done Selection';
        doneBtn.addEventListener('click', () => {
          const selectedTexts = this.tempSelection.map(idx => this.txt(q.options[idx].text)).join(', ');
          this.handleAnswer(q, [...this.tempSelection], selectedTexts);
        });
        this.optContainer.appendChild(doneBtn);
      }
    }
  }

  updateDoneBtn(q) {
    const doneBtn = document.getElementById('doneBtn');
    if (this.tempSelection.length > 0) doneBtn.style.display = 'block'; else doneBtn.style.display = 'none';
  }

  handleAnswer(q, value, text) {
    this.optContainer.innerHTML = '';
    this.answers[q.id] = value;
    this.addUserMessage(text);
    this.currentIndex++;
    setTimeout(() => this.askNextQuestion(), 600);
  }
}
