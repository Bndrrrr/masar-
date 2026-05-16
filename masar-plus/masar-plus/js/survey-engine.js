// survey-engine.js — Beautiful card survey with onboarding, text input, and Akinator logic

export class SurveyEngine {
  constructor(container, questions, phaseName, onComplete, lang, translations, scoringEngine, specData, onBack) {
    this.container = container;
    this.questions = questions;
    this.phaseName = phaseName;
    this.onComplete = onComplete;
    this.onBack = onBack || null;
    this.lang = lang;
    this.translations = translations;
    this.scoringEngine = scoringEngine;
    this.specData = specData;
    this.currentIndex = 0;
    this.answers = {};
    this.tempSelection = [];
    this.history = [];
  }

  t(key) { return this.translations[this.lang]?.[key] || key; }

  txt(obj) {
    if (!obj) return '';
    if (typeof obj === 'string') return obj;
    return obj[this.lang] || obj['ar'] || '';
  }

  start() {
    this.renderQuestion();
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

  _canDoAkinator() {
    return this.questions.some(q => q.field_weights || (q.options && q.options[0]?.weights));
  }

  renderQuestion() {
    // Akinator Check — only for Phase 1 with field_weights
    const answeredCount = Object.keys(this.answers).length;
    if (answeredCount >= 3 && this._canDoAkinator()) {
      try {
        const currentScores = this.scoringEngine.scorePhase1(this.questions, this.answers);
        if (currentScores.length >= 2 && this.scoringEngine.checkCertainty(currentScores, 3, 40)) {
          this.onComplete(this.answers);
          return;
        }
      } catch (e) { /* skip for non-phase1 */ }
    }

    this.currentIndex = this._getNextVisibleIndex(this.currentIndex);
    if (this.currentIndex >= this.questions.length) {
      this.onComplete(this.answers);
      return;
    }

    const q = this.questions[this.currentIndex];
    const total = this.questions.length;
    const pct = ((this.currentIndex + 1) / total) * 100;

    this.container.innerHTML = `
      <div class="progress-header">
        <div class="progress-header__inner">
          <div class="progress-header__top">
            <span class="progress-header__phase">${this.phaseName}</span>
            <span class="progress-header__count">${this.currentIndex + 1} / ${total}</span>
          </div>
          <div class="progress-bar"><div class="progress-bar__fill" style="width:${pct}%"></div></div>
        </div>
      </div>
      <div class="page">
        <div class="container">
          <div class="survey-card">
            <div class="question-meta">
              <span class="question-category">${this.txt(q.category)}</span>
              <span style="font-size:1.5rem">✨</span>
            </div>
            <h2 class="question-text">${this.txt(q.text)}</h2>
            <div class="options-grid" id="optionsGrid"></div>
            <div id="multiControls" style="display:none;margin-top:2rem;text-align:center;flex-direction:column;gap:0.75rem;align-items:center;">
               <button class="btn btn--primary btn--lg" id="doneBtn">${this.lang === 'ar' ? 'تأكيد الاختيار ✓' : 'Confirm Selection ✓'}</button>
               <button class="btn btn--ghost" id="noneBtn">${this.lang === 'ar' ? 'لا شيء مما سبق' : 'None of the above'}</button>
            </div>
            <div style="margin-top:2rem;text-align:center;">
              <button class="btn btn--ghost" id="surveyBackBtn">${this.lang === 'ar' ? '→ رجوع' : '← Back'}</button>
            </div>
          </div>
        </div>
      </div>`;

    this._renderOptions(q);

    // Back button
    document.getElementById('surveyBackBtn').addEventListener('click', () => {
      if (this.history.length > 0) {
        const prevIndex = this.history.pop();
        const prevQ = this.questions[prevIndex];
        if (prevQ) delete this.answers[prevQ.id];
        this.currentIndex = prevIndex;
        this.renderQuestion();
      } else if (this.onBack) {
        this.onBack();
      }
    });
  }

  _renderOptions(q) {
    const grid = document.getElementById('optionsGrid');
    this.tempSelection = [];

    if (q.type === 'text') {
      // Free text input
      const wrapper = document.createElement('div');
      wrapper.style.cssText = 'display:flex;gap:0.75rem;align-items:center;';
      wrapper.innerHTML = `
        <input type="text" class="ai-qa__input" id="textAnswer" style="flex:1;font-size:var(--fs-body);padding:1rem 1.5rem;" 
               placeholder="${this.lang === 'ar' ? 'اكتب إجابتك هنا...' : 'Type your answer here...'}">
        <button class="btn btn--primary" id="textSubmit" style="padding:1rem 2rem;">${this.lang === 'ar' ? 'إرسال' : 'Submit'}</button>
      `;
      grid.appendChild(wrapper);
      const input = document.getElementById('textAnswer');
      const submitBtn = document.getElementById('textSubmit');
      const submit = () => {
        const val = input.value.trim();
        if (val) this.handleAnswer(q, val);
      };
      submitBtn.addEventListener('click', submit);
      input.addEventListener('keypress', (e) => { if (e.key === 'Enter') submit(); });
      input.focus();

    } else if (q.type === 'likert') {
      const labels = this.txt(q.labels);
      const div = document.createElement('div');
      div.className = 'likert-scale';
      div.innerHTML = labels.map((l, i) => `<button class="likert-btn" data-idx="${i}">${l}</button>`).join('');
      grid.appendChild(div);
      div.querySelectorAll('button').forEach(btn => {
        btn.addEventListener('click', () => {
          this.handleAnswer(q, parseInt(btn.dataset.idx));
        });
      });

    } else {
      const isMulti = q.type === 'multi-select';
      q.options.forEach((opt, i) => {
        const btn = document.createElement('button');
        btn.className = 'option-btn';
        btn.innerHTML = `<span>${this.txt(opt.text)}</span>`;
        btn.addEventListener('click', () => {
          if (isMulti) {
            btn.classList.toggle('option-btn--selected');
            if (this.tempSelection.includes(i)) {
              this.tempSelection = this.tempSelection.filter(x => x !== i);
            } else {
              this.tempSelection.push(i);
            }
            document.getElementById('multiControls').style.display = this.tempSelection.length > 0 ? 'block' : 'none';
          } else {
            this.handleAnswer(q, i);
          }
        });
        grid.appendChild(btn);
      });

      if (isMulti) {
        const multiCtrl = document.getElementById('multiControls');
        multiCtrl.style.display = 'flex';
        document.getElementById('doneBtn').addEventListener('click', () => {
          if (this.tempSelection.length > 0) {
            this.handleAnswer(q, [...this.tempSelection]);
          }
        });
        document.getElementById('noneBtn').addEventListener('click', () => {
          grid.querySelectorAll('.option-btn--selected').forEach(b => b.classList.remove('option-btn--selected'));
          this.tempSelection = [];
          this.handleAnswer(q, []);
        });
      }
    }
  }

  handleAnswer(q, value) {
    this.history.push(this.currentIndex);
    this.answers[q.id] = value;
    this.currentIndex++;
    this.renderQuestion();
  }
}
