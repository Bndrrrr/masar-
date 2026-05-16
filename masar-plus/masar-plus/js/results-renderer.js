// results-renderer.js — Renders results with live Gemini AI chat

import { AIService } from './ai-service.js';

export class ResultsRenderer {
  constructor() {
    this.aiService = null;
    this.topSpec = null;
  }

  t(translations, lang, key) { return translations[lang]?.[key] || key; }

  txt(obj, lang) {
    if (!obj) return '';
    if (typeof obj === 'string') return obj;
    return obj[lang] || obj['ar'] || '';
  }

  renderFieldResults(container, fieldResults, onContinue, lang, translations, onBack) {
    const top6 = fieldResults.slice(0, 6);
    const isEn = lang === 'en';
    container.innerHTML = `
      <div class="bg-orb bg-orb--1"></div>
      <div class="bg-orb bg-orb--2"></div>
      <div class="results-page">
        <div class="container">
          <div class="results-header">
            <span class="results-header__icon">📊</span>
            <h1 class="results-header__title">${this.t(translations, lang, 'phase1ResultsTitle')}</h1>
            <p class="results-header__subtitle">${this.t(translations, lang, 'phase1ResultsSubtitle')}</p>
          </div>
          <div class="fields-grid">${top6.map((f, i) => `
            <div class="field-bar" style="animation-delay:${i * 0.1}s">
              <div class="field-bar__top">
                <span class="field-bar__name"><span>${f.icon}</span> ${this.txt(f.name, lang)}</span>
                <span class="field-bar__pct">${f.percentage}%</span>
              </div>
              <div class="field-bar__track">
                <div class="field-bar__fill" data-pct="${f.percentage}"></div>
              </div>
            </div>`).join('')}
          </div>
          <div style="text-align:center;margin-top:2rem">
            <p style="color:var(--text-muted);margin-bottom:1.5rem">${this.t(translations, lang, 'phase2Hint')}</p>
            <button class="btn btn--primary btn--lg" id="continueBtn">${this.t(translations, lang, 'phase2Btn')}</button>
            <div style="margin-top:1rem">
              <button class="btn btn--ghost" id="resultsBackBtn">${isEn ? '← Back' : 'رجوع →'}</button>
            </div>
          </div>
        </div>
      </div>`;
    setTimeout(() => {
      container.querySelectorAll('.field-bar__fill').forEach(el => { el.style.width = el.dataset.pct + '%'; });
    }, 300);
    container.querySelector('#continueBtn').addEventListener('click', onContinue);
    if (onBack) container.querySelector('#resultsBackBtn').addEventListener('click', onBack);
  }

  renderFinalResults(container, specResults, onRestart, lang, translations) {
    this.topSpec = specResults[0];
    this.lang = lang;
    const topSpecs = specResults.slice(0, 5);

    container.innerHTML = `
      <div class="bg-orb bg-orb--1"></div>
      <div class="bg-orb bg-orb--2"></div>
      <div class="bg-orb bg-orb--3"></div>
      <div class="results-page">
        <div class="container">
          <div class="results-header">
            <span class="results-header__icon">🎯</span>
            <h1 class="results-header__title">${this.t(translations, lang, 'finalResultsTitle')}</h1>
            <p class="results-header__subtitle">${this.t(translations, lang, 'finalResultsSubtitle')}</p>
          </div>
          <div class="spec-cards">${topSpecs.map((s, i) => this._renderSpecCard(s, i, lang, translations)).join('')}</div>
          
          <!-- AI Chat Section -->
          <div class="ai-qa">
            <div class="ai-qa__header">
              <span style="font-size:1.5rem">💎</span>
              <div>
                <h4 style="margin:0">${lang === 'ar' ? 'اسأل مسار AI' : 'Ask Masar AI'}</h4>
                <p style="margin:0;font-size:0.8rem;color:var(--text-dim)" id="aiStatus">${lang === 'ar' ? 'جاري الاتصال بالذكاء الاصطناعي...' : 'Connecting to AI...'}</p>
              </div>
            </div>
            <div class="ai-qa__messages" id="qaMessages"></div>
            <div class="ai-qa__input-area">
              <input type="text" class="ai-qa__input" id="qaInput" placeholder="${lang === 'ar' ? 'اكتب سؤالك هنا...' : 'Type your question here...'}" disabled>
              <button class="ai-qa__btn" id="qaBtn" disabled>↑</button>
            </div>
          </div>

          <div class="results-actions" style="margin-top:3rem">
            <button class="btn btn--secondary" id="restartBtn">${this.t(translations, lang, 'restartBtn')}</button>
          </div>
        </div>
      </div>`;
    
    setTimeout(() => {
      container.querySelectorAll('.gauge__fill').forEach(el => {
        const pct = parseInt(el.dataset.pct);
        el.style.strokeDashoffset = 226 - (226 * pct / 100);
      });
    }, 500);
    
    container.querySelector('#restartBtn').addEventListener('click', onRestart);
    this._bootAI(container, lang);
  }

  async _bootAI(container, lang) {
    const statusEl = container.querySelector('#aiStatus');
    const inputEl = container.querySelector('#qaInput');
    const btnEl = container.querySelector('#qaBtn');
    const msgsEl = container.querySelector('#qaMessages');

    const apiKey = localStorage.getItem('masar-api-key');
    if (!apiKey) {
      statusEl.textContent = lang === 'ar' ? 'وضع محلي (بدون مفتاح API)' : 'Local mode (no API key)';
      this._addBubble(msgsEl, 'ai', lang === 'ar'
        ? `تهانينا! تخصص <strong>${this.txt(this.topSpec.name, lang)}</strong> هو الأنسب لك. اسألني عن الوظائف أو المهارات أو خطة الدراسة.`
        : `Congratulations! <strong>${this.txt(this.topSpec.name, lang)}</strong> is your best match. Ask me about careers, skills, or study plans.`);
      inputEl.disabled = false;
      btnEl.disabled = false;
      this._setupLocalChat(container, lang);
      return;
    }

    this.aiService = new AIService(apiKey);
    statusEl.textContent = lang === 'ar' ? 'جاري البحث عن نموذج يعمل...' : 'Finding a working model...';

    const model = await this.aiService.findWorkingModel();

    if (model) {
      statusEl.innerHTML = `<span style="color:var(--success)">● </span>${lang === 'ar' ? `متصل بـ ${model}` : `Connected to ${model}`}`;
      inputEl.disabled = false;
      btnEl.disabled = false;

      // Send first welcome message via AI
      const welcomePrompt = lang === 'ar'
        ? `رحّب بالمستخدم وقله إن تخصص "${this.txt(this.topSpec.name, 'ar')}" هو الأنسب له. اسأله إذا لديه أي استفسار. اجعل الرد قصيراً ودوداً.`
        : `Welcome the user and tell them "${this.txt(this.topSpec.name, 'en')}" is their best match. Ask if they have questions. Keep it short and friendly.`;
      
      const systemCtx = this._systemPrompt(lang);
      const welcome = await this.aiService.chat(welcomePrompt, systemCtx);
      this._addBubble(msgsEl, 'ai', welcome || (lang === 'ar' ? 'أهلاً! كيف أقدر أساعدك؟' : 'Hello! How can I help you?'));
      this._setupLiveChat(container, lang);
    } else {
      statusEl.textContent = lang === 'ar' ? 'وضع محلي (تعذر الاتصال)' : 'Local mode (connection failed)';
      this._addBubble(msgsEl, 'ai', lang === 'ar'
        ? `تهانينا! تخصص <strong>${this.txt(this.topSpec.name, lang)}</strong> هو الأنسب لك. اسألني عن الوظائف أو المهارات.`
        : `Congratulations! <strong>${this.txt(this.topSpec.name, lang)}</strong> is your best match. Ask me about careers or skills.`);
      inputEl.disabled = false;
      btnEl.disabled = false;
      this._setupLocalChat(container, lang);
    }
  }

  _systemPrompt(lang) {
    const majorName = this.txt(this.topSpec.name, lang);
    if (lang === 'ar') {
      return `أنت "مسار AI"، مستشار أكاديمي ومهني ذكي تابع لمنصة "مسار+".
التخصص الموصى به للمستخدم هو: ${majorName}.

الكليات المتاحة: كلية تكنولوجيا المعلومات (برمجة، شبكات، أمن سيبراني، نظم معلومات)، كلية إدارة الأعمال (محاسبة، تسويق، تمويل، ريادة أعمال)، كلية الهندسة (ميكانيكية، مدنية، كهربائية، كيميائية، عمارة)، كلية العلوم (فيزياء، كيمياء، أحياء، رياضيات، علوم بيانات)، كلية الحقوق، كلية العلوم الصحية (تمريض، صيدلة، مختبرات، أشعة)، كلية الآداب (إعلام، لغات، سياحة، تصميم)، كلية الدراسات التطبيقية (دبلوم مشارك).

قواعدك:
1. أجب باللغة العربية دائماً
2. قدم إجابات مفصلة وشاملة
3. عند السؤال عن تخصص: اذكر الوصف + الوظائف (3-5) + الرواتب بالدينار البحريني + المهارات المطلوبة (4-6)
4. عند السؤال عن الفرق بين تخصصين: قارن بينهما بوضوح
5. كن ودوداً ومشجعاً ومحترفاً
6. إذا كان الطالب متحيراً: اسأله عن هواياته ونقاط قوته`;
    }
    return `You are "Masar AI", a professional academic career advisor for the "Masar+" platform.
The user's recommended major is: ${majorName}.

Available colleges: IT (Software Eng, CS, Cybersecurity, Networks), Business (Accounting, Marketing, Finance, Entrepreneurship), Engineering (Mechanical, Civil, Electrical, Chemical, Architecture), Science (Physics, Chemistry, Biology, Math, Data Science), Law, Health Sciences (Nursing, Pharmacy, Lab Science, Radiology), Arts (Media, Languages, Tourism, Design), Applied Studies (Associate Diplomas).

Rules:
1. Always respond in English
2. Give detailed, comprehensive answers
3. When asked about a major: include description + careers (3-5) + salary ranges + required skills (4-6)
4. When comparing majors: compare clearly with specifics
5. Be friendly, encouraging, and professional
6. If student is confused: ask about their hobbies and strengths to narrow down`;
  }

  _setupLiveChat(container, lang) {
    const input = container.querySelector('#qaInput');
    const btn = container.querySelector('#qaBtn');
    const msgs = container.querySelector('#qaMessages');

    const send = async () => {
      const q = input.value.trim();
      if (!q) return;
      input.value = '';
      input.disabled = true;
      btn.disabled = true;

      this._addBubble(msgs, 'user', q);
      const typingEl = this._addBubble(msgs, 'ai', '<div class="typing-dots"><span></span><span></span><span></span></div>');

      const response = await this.aiService.chat(q, this._systemPrompt(lang));
      if (response) {
        typingEl.innerHTML = response;
      } else {
        // Gemini failed — use smart local answer
        typingEl.innerHTML = this._getLocalAnswer(q, lang);
      }
      msgs.scrollTop = msgs.scrollHeight;
      input.disabled = false;
      btn.disabled = false;
      input.focus();
    };

    btn.addEventListener('click', send);
    input.addEventListener('keypress', (e) => { if (e.key === 'Enter') send(); });
  }

  _setupLocalChat(container, lang) {
    const input = container.querySelector('#qaInput');
    const btn = container.querySelector('#qaBtn');
    const msgs = container.querySelector('#qaMessages');

    const send = () => {
      const q = input.value.trim();
      if (!q) return;
      input.value = '';
      this._addBubble(msgs, 'user', q);
      setTimeout(() => {
        this._addBubble(msgs, 'ai', this._getLocalAnswer(q, lang));
      }, 500);
    };

    btn.addEventListener('click', send);
    input.addEventListener('keypress', (e) => { if (e.key === 'Enter') send(); });
  }

  _getLocalAnswer(q, lang) {
    const lower = (q + '').toLowerCase();
    const spec = this.topSpec;
    const name = this.txt(spec.name, lang);
    const isAr = lang === 'ar';

    // Knowledge base
    const kb = {
      'software_eng': {
        careers: ['مطور برمجيات', 'مهندس Full-Stack', 'مطور تطبيقات موبايل', 'مهندس DevOps', 'مطور ويب'],
        skills: ['JavaScript', 'Python', 'Java', 'Git', 'قواعد البيانات', 'React/Angular'],
        salary: '800 - 2000 دينار بحريني',
        plan: 'سنة 1: أساسيات البرمجة + رياضيات، سنة 2: هياكل بيانات + قواعد بيانات، سنة 3: تطوير ويب + موبايل، سنة 4: مشروع تخرج + تدريب'
      },
      'comp_science': {
        careers: ['عالم بيانات', 'باحث ذكاء اصطناعي', 'مهندس تعلم آلة', 'محلل أنظمة'],
        skills: ['Python', 'R', 'خوارزميات', 'رياضيات متقدمة', 'Machine Learning', 'تحليل بيانات'],
        salary: '900 - 2500 دينار بحريني',
        plan: 'سنة 1: رياضيات + منطق، سنة 2: خوارزميات + هياكل بيانات، سنة 3: ذكاء اصطناعي + تعلم آلة، سنة 4: بحث + تخرج'
      },
      'cybersecurity': {
        careers: ['محلل أمن سيبراني', 'مختبر اختراق', 'مهندس أمن معلومات', 'محقق جرائم إلكترونية'],
        skills: ['Kali Linux', 'تحليل تهديدات', 'تشفير', 'SIEM', 'شبكات', 'CEH'],
        salary: '900 - 2200 دينار بحريني',
        plan: 'سنة 1: أساسيات شبكات + لينكس، سنة 2: أمن شبكات + تشفير، سنة 3: اختبار اختراق + تحليل، سنة 4: شهادات مهنية + تدريب'
      },
      'accounting': {
        careers: ['محاسب قانوني CPA', 'مدقق حسابات', 'مراقب مالي', 'محاسب ضرائب'],
        skills: ['IFRS', 'ضرائب', 'Excel متقدم', 'QuickBooks', 'تدقيق', 'تحليل مالي'],
        salary: '600 - 1800 دينار بحريني',
        plan: 'سنة 1: مبادئ محاسبة + اقتصاد، سنة 2: محاسبة متوسطة + قانون تجاري، سنة 3: تدقيق + ضرائب، سنة 4: تدريب عملي + شهادات'
      },
      'management': {
        careers: ['مدير عام', 'مدير موارد بشرية', 'مستشار إداري', 'مدير عمليات'],
        skills: ['قيادة', 'تخطيط استراتيجي', 'إدارة مشاريع', 'تفاوض', 'اتخاذ قرارات'],
        salary: '700 - 2000 دينار بحريني',
        plan: 'سنة 1: مبادئ إدارة + اقتصاد، سنة 2: تسويق + محاسبة، سنة 3: إدارة موارد بشرية + استراتيجية، سنة 4: تدريب + مشروع'
      },
      'mech_eng': {
        careers: ['مهندس ميكانيكي', 'مهندس صيانة', 'مهندس تبريد وتكييف', 'مهندس إنتاج'],
        skills: ['AutoCAD', 'SolidWorks', 'ديناميكا حرارية', 'مقاومة مواد', 'ميكانيكا موائع'],
        salary: '700 - 1800 دينار بحريني',
        plan: 'سنة 1: فيزياء + رياضيات + رسم هندسي، سنة 2: ديناميكا + مقاومة مواد، سنة 3: تصميم آلات + تصنيع، سنة 4: تدريب + مشروع'
      },
      'architecture': {
        careers: ['معماري', 'مصمم حضري', 'مستشار بيئة عمرانية', 'مصمم 3D'],
        skills: ['Revit', 'SketchUp', '3ds Max', 'تصميم مستدام', 'AutoCAD'],
        salary: '700 - 2000 دينار بحريني',
        plan: 'سنة 1: رسم معماري + تاريخ عمارة، سنة 2: تصميم + إنشاءات، سنة 3: مشاريع تصميمية + تقنية، سنة 4: مشروع تخرج'
      },
      'nursing': {
        careers: ['ممرض', 'ممرض متخصص ICU/ER', 'مشرف تمريض', 'ممرض صحة مجتمع'],
        skills: ['إسعافات أولية', 'تمريض سريري', 'أدوية', 'رعاية مرضى', 'تواصل'],
        salary: '500 - 1200 دينار بحريني',
        plan: 'سنة 1: تشريح + فسيولوجيا، سنة 2: تمريض أساسي + أدوية، سنة 3: تمريض متقدم + تدريب سريري، سنة 4: تخصص + تدريب'
      },
      'law': {
        careers: ['محامي', 'مستشار قانوني', 'قاضي', 'كاتب عدل', 'محقق قانوني'],
        skills: ['قانون مدني', 'قانون جنائي', 'صياغة عقود', 'مرافعة', 'بحث قانوني'],
        salary: '600 - 3000+ دينار بحريني',
        plan: 'سنة 1: مدخل قانون + شريعة، سنة 2: قانون مدني + جنائي، سنة 3: قانون تجاري + دولي، سنة 4: تدريب محاماة + بحث'
      }
    };

    const specKb = kb[spec.id] || kb['management'] || {};

    // Match intent
    if (lower.includes('وظيف') || lower.includes('وظائف') || lower.includes('وظيفة') || lower.includes('وظيفه') || lower.includes('career') || lower.includes('job') || lower.includes('شغل') || lower.includes('عمل') || lower.includes('متاح')) {
      const list = specKb.careers || spec.careers || [];
      return isAr
        ? `🎯 <strong>الوظائف المتاحة لتخصص ${name}:</strong><br>• ${(Array.isArray(list) ? list : [list]).join('<br>• ')}<br><br>💡 هذه الوظائف مطلوبة في سوق العمل البحريني والخليجي.`
        : `🎯 <strong>Available careers for ${name}:</strong><br>• ${(Array.isArray(list) ? list : [list]).join('<br>• ')}`;
    }

    if (lower.includes('مهار') || lower.includes('skill') || lower.includes('تعلم') || lower.includes('learn')) {
      const list = specKb.skills || spec.skills || [];
      return isAr
        ? `💪 <strong>المهارات المطلوبة لتخصص ${name}:</strong><br>• ${(Array.isArray(list) ? list : [list]).join('<br>• ')}<br><br>📌 ابدأ بتعلم هذه المهارات من الآن عبر YouTube أو Coursera.`
        : `💪 <strong>Required skills for ${name}:</strong><br>• ${(Array.isArray(list) ? list : [list]).join('<br>• ')}`;
    }

    if (lower.includes('راتب') || lower.includes('salary') || lower.includes('فلوس') || lower.includes('دخل') || lower.includes('money')) {
      return isAr
        ? `💰 <strong>الرواتب المتوقعة لتخصص ${name}:</strong><br>${specKb.salary || '600 - 1500 دينار بحريني'}<br><br>📈 الراتب يزيد مع الخبرة والشهادات المهنية. بعد 5 سنوات خبرة، الراتب يمكن يتضاعف.`
        : `💰 <strong>Expected salary for ${name}:</strong><br>${specKb.salary || '600 - 1500 BHD'}<br><br>📈 Salary increases with experience and professional certifications.`;
    }

    if (lower.includes('خطة') || lower.includes('plan') || lower.includes('دراس') || lower.includes('study') || lower.includes('سنة')) {
      return isAr
        ? `📚 <strong>الخطة الدراسية لتخصص ${name}:</strong><br>${specKb.plan || 'مدة الدراسة 4 سنوات تشمل مواد تخصصية وتدريب عملي ومشروع تخرج.'}<br><br>✅ التدريب العملي في السنة الأخيرة مهم جداً لتجهيزك لسوق العمل.`
        : `📚 <strong>Study plan for ${name}:</strong><br>${specKb.plan || '4-year program with specialized courses, practical training, and a graduation project.'}`;
    }

    if (lower.includes('فرق') || lower.includes('difference') || lower.includes('مقارن') || lower.includes('compare') || lower.includes('أفضل') || lower.includes('better')) {
      return isAr
        ? `🤔 سؤال ممتاز! كل تخصص له ميزاته. <strong>${name}</strong> يناسبك بناءً على إجاباتك.<br><br>💡 لو تبي تقارن بين تخصصين محددين، اكتبلي اسم التخصصين وأعطيك مقارنة مفصلة بالوظائف والرواتب والمهارات.`
        : `🤔 Great question! Each major has its strengths. <strong>${name}</strong> suits you based on your answers.<br><br>💡 If you want to compare two specific majors, tell me their names and I'll give a detailed comparison.`;
    }

    if (lower.includes('صعب') || lower.includes('difficult') || lower.includes('hard') || lower.includes('سهل') || lower.includes('easy')) {
      return isAr
        ? `📖 تخصص <strong>${name}</strong> يحتاج جهد مثل أي تخصص جامعي، لكن إذا كنت شغوف فيه بيكون ممتع وليس صعب.<br><br>💡 نصيحتي: لا تختار التخصص بناءً على السهولة، اختره بناءً على شغفك. النجاح يأتي مع الاهتمام.`
        : `📖 <strong>${name}</strong> requires effort like any major, but if you're passionate about it, it'll be enjoyable not hard.<br><br>💡 Don't choose based on difficulty — choose based on passion. Success follows interest.`;
    }

    // Default
    return isAr
      ? `🎓 تخصص <strong>${name}</strong> من التخصصات المميزة! يمكنك سؤالي عن:<br>• 💼 الوظائف المتاحة<br>• 💰 الرواتب المتوقعة<br>• 💪 المهارات المطلوبة<br>• 📚 الخطة الدراسية<br>• 🤔 المقارنة مع تخصص آخر<br><br>اكتب سؤالك وأنا جاهز! 😊`
      : `🎓 <strong>${name}</strong> is an excellent major! Ask me about:<br>• 💼 Available careers<br>• 💰 Expected salaries<br>• 💪 Required skills<br>• 📚 Study plan<br>• 🤔 Comparison with another major<br><br>Type your question! 😊`;
  }


  _addBubble(container, type, html) {
    const el = document.createElement('div');
    el.className = `qa-bubble qa-bubble--${type}`;
    el.innerHTML = html;
    container.appendChild(el);
    container.scrollTop = container.scrollHeight;
    return el;
  }

  _renderSpecCard(spec, index, lang, translations) {
    const isTop = index === 0;
    const fieldName = translations.fields?.[lang]?.[spec.field] || translations.fields?.ar?.[spec.field] || spec.field;
    return `
      <div class="spec-card ${isTop ? 'spec-card--top' : ''}" style="animation-delay:${index * 0.15}s">
        <div class="spec-card__header">
          <div>
            <h3 class="spec-card__name">${this.txt(spec.name, lang)}</h3>
            <p class="spec-card__field">${fieldName}</p>
          </div>
          <div class="gauge">
            <svg width="80" height="80" viewBox="0 0 80 80">
              <circle class="gauge__bg" cx="40" cy="40" r="36"/>
              <circle class="gauge__fill" cx="40" cy="40" r="36" data-pct="${spec.compatibility}"/>
            </svg>
            <span class="gauge__text">${spec.compatibility}%</span>
          </div>
        </div>
        <p class="spec-card__desc">${this.txt(spec.description, lang)}</p>
      </div>`;
  }
}
