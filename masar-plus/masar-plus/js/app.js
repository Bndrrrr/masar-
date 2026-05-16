// app.js — Main application controller with Onboarding flow
import { SurveyEngine } from './survey-engine.js';
import { ScoringEngine } from './scoring-engine.js';
import { ResultsRenderer } from './results-renderer.js';

class MasarApp {
  constructor() {
    this.app = document.getElementById('app');
    this.lang = localStorage.getItem('masar-lang') || 'ar';
    this.onboardingQuestions = null;
    this.phase1Questions = null;
    this.phase2Questions = null;
    this.specData = null;
    this.translations = null;
    this.scoringEngine = null;
    this.resultsRenderer = null;
    this.fieldResults = null;
    this.studentProfile = {};

    // Gemini Key
    const providedKey = 'sk-6d68aa34a3984ed1b3124f22d64e9252';
    if (providedKey) {
      localStorage.setItem('masar-api-key', providedKey);
    }

    this.init();
    this._setupSettings();
  }

  t(key) { return this.translations?.[this.lang]?.[key] || key; }
  txt(obj) {
    if (!obj) return '';
    if (typeof obj === 'string') return obj;
    return obj[this.lang] || obj['ar'] || '';
  }

  setLang(lang) {
    this.lang = lang;
    localStorage.setItem('masar-lang', lang);
    document.documentElement.lang = lang === 'ar' ? 'ar' : 'en';
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    this.showLanding();
  }

  async init() {
    try {
      const [ob, p1, p2, specs, trans] = await Promise.all([
        fetch('data/onboarding-questions.json').then(r => r.json()),
        fetch('data/phase1-questions.json').then(r => r.json()),
        fetch('data/phase2-questions.json').then(r => r.json()),
        fetch('data/specializations.json').then(r => r.json()),
        fetch('data/translations.json').then(r => r.json())
      ]);
      this.onboardingQuestions = ob;
      this.phase1Questions = p1;
      this.phase2Questions = p2;
      this.specData = specs;
      this.translations = trans;
      this.scoringEngine = new ScoringEngine(specs, trans);
      this.resultsRenderer = new ResultsRenderer();
      document.documentElement.lang = this.lang === 'ar' ? 'ar' : 'en';
      document.documentElement.dir = this.lang === 'ar' ? 'rtl' : 'ltr';
      this.showLanding();
    } catch (e) {
      this.app.innerHTML = `<div class="page"><p style="color:var(--danger)">Error loading data. Run via local server.</p></div>`;
      console.error(e);
    }
  }

  _setupSettings() {
    const modal = document.getElementById('settingsModal');
    const closeBtn = document.getElementById('closeSettings');
    const saveBtn = document.getElementById('saveSettings');
    const input = document.getElementById('apiKeyInput');
    if (!modal) return;
    closeBtn.addEventListener('click', () => modal.classList.remove('modal--active'));
    saveBtn.addEventListener('click', () => {
      const key = input.value.trim();
      if (key) {
        localStorage.setItem('masar-api-key', key);
        alert(this.lang === 'ar' ? 'تم حفظ المفتاح!' : 'Key saved!');
      } else {
        localStorage.removeItem('masar-api-key');
      }
      modal.classList.remove('modal--active');
    });
    window.openSettings = () => {
      input.value = localStorage.getItem('masar-api-key') || '';
      modal.classList.add('modal--active');
    };
  }

  _langBtn() {
    return `
      <div style="position:fixed;top:1.5rem;left:1.5rem;display:flex;gap:0.5rem;z-index:200">
        <button class="lang-toggle" style="position:static" id="langToggle">${this.t('langSwitch')}</button>
        <button class="lang-toggle" style="position:static" onclick="openSettings()">⚙️</button>
      </div>`;
  }

  showLanding() {
    const isEn = this.lang === 'en';
    this.app.innerHTML = `
      <div class="bg-orb bg-orb--1"></div>
      <div class="bg-orb bg-orb--2"></div>
      ${this._langBtn()}
      <div class="page landing">
        <div class="container">
          <h1 class="landing__logo">${isEn ? 'Masar' : 'مسار'}<span>+</span></h1>
          <p class="landing__tagline">${isEn ? 'What would you like to do today?' : 'ماذا تريد أن تفعل اليوم؟'}</p>
          <div class="choice-grid">

            <div class="choice-card choice-card--change" id="choiceChange">
              <span class="choice-card__icon">🔄</span>
              <h3 class="choice-card__title">${isEn ? 'Change My Major' : 'تغيير تخصصي'}</h3>
              <p class="choice-card__desc">${isEn ? 'I\'m a university student and want to switch my current major' : 'أنا طالب جامعي وأريد تغيير تخصصي الحالي'}</p>
            </div>

            <div class="choice-card choice-card--choose" id="choiceChoose">
              <span class="choice-card__icon">🎯</span>
              <h3 class="choice-card__title">${isEn ? 'Choose a Major' : 'اختيار تخصص'}</h3>
              <p class="choice-card__desc">${isEn ? 'I haven\'t decided on a major yet and need help choosing' : 'لم أقرر تخصصي بعد وأحتاج مساعدة في الاختيار'}</p>
            </div>

            <div class="choice-card choice-card--guidance" id="choiceGuidance">
              <span class="choice-card__icon">🧭</span>
              <h3 class="choice-card__title">${isEn ? 'I Need Guidance' : 'أحتاج إرشاد'}</h3>
              <p class="choice-card__desc">${isEn ? 'I\'m not sure what I need — guide me through my options' : 'لست متأكداً مما أحتاج — أرشدني عبر خياراتي'}</p>
            </div>

          </div>
        </div>
      </div>`;

    // Wire up choice cards
    this.app.querySelector('#choiceChange').addEventListener('click', () => {
      this.studentProfile = { type: 'university', intent: 'change' };
      this.startOnboarding();
    });
    this.app.querySelector('#choiceChoose').addEventListener('click', () => {
      this.studentProfile = { type: 'undecided', intent: 'choose' };
      this.startOnboarding();
    });
    this.app.querySelector('#choiceGuidance').addEventListener('click', () => {
      this.showGuidance();
    });

    const langBtn = this.app.querySelector('#langToggle');
    if (langBtn) langBtn.addEventListener('click', () => this.setLang(this.lang === 'ar' ? 'en' : 'ar'));
  }

  // ─── GUIDANCE PAGE ──────────────────────────────────────
  showGuidance() {
    const isEn = this.lang === 'en';
    this.app.innerHTML = `
      <div class="bg-orb bg-orb--1"></div>
      <div class="bg-orb bg-orb--2"></div>
      <div class="bg-orb bg-orb--3"></div>
      ${this._langBtn()}
      <div class="guidance-page">
        <div class="guidance-page__header">
          <span class="guidance-page__icon">🧭</span>
          <h1 class="guidance-page__title">${isEn ? 'Career Guidance' : 'الإرشاد المهني'}</h1>
          <p class="guidance-page__subtitle">${isEn ? 'Find the training courses the market critically needs for your major' : 'اكتشف الدورات التدريبية التي يحتاجها سوق العمل بشدة لتخصصك'}</p>
        </div>
        <div class="guidance-content">

          <!-- Form -->
          <div class="guidance-form" id="guidanceForm">
            <div class="guidance-form__group">
              <label class="guidance-form__label">
                <span class="guidance-form__label-icon">🎓</span>
                ${isEn ? 'What is your major?' : 'ما هو تخصصك؟'}
              </label>
              <input type="text" class="guidance-form__input" id="guidanceMajor"
                placeholder="${isEn ? 'e.g. Computer Science, Business Administration, Law...' : 'مثال: علوم حاسب، إدارة أعمال، قانون...'}" />
            </div>

            <div class="guidance-form__group">
              <label class="guidance-form__label">
                <span class="guidance-form__label-icon">📍</span>
                ${isEn ? 'Where do you prefer to train?' : 'أين تفضل التدريب؟'}
              </label>
              <div class="location-options" id="locationOptions">
                <button class="location-chip" data-location="online">
                  <span class="location-chip__icon">🌐</span>
                  ${isEn ? 'Online' : 'عن بُعد'}
                </button>
                <button class="location-chip" data-location="Riyadh">
                  <span class="location-chip__icon">🏙️</span>
                  ${isEn ? 'Riyadh' : 'الرياض'}
                </button>
                <button class="location-chip" data-location="Jeddah">
                  <span class="location-chip__icon">🏙️</span>
                  ${isEn ? 'Jeddah' : 'جدة'}
                </button>
                <button class="location-chip" data-location="Dammam">
                  <span class="location-chip__icon">🏙️</span>
                  ${isEn ? 'Dammam' : 'الدمام'}
                </button>
                <button class="location-chip" data-location="Bahrain">
                  <span class="location-chip__icon">🏙️</span>
                  ${isEn ? 'Bahrain' : 'البحرين'}
                </button>
                <button class="location-chip" data-location="custom">
                  <span class="location-chip__icon">📌</span>
                  ${isEn ? 'Other' : 'مكان آخر'}
                </button>
              </div>
              <div class="location-custom" id="locationCustom">
                <input type="text" class="guidance-form__input" id="customLocationInput"
                  placeholder="${isEn ? 'Enter your city or country...' : 'أدخل مدينتك أو دولتك...'}" />
              </div>
            </div>

            <button class="btn btn--primary guidance-search-btn" id="guidanceSearchBtn" disabled>
              ${isEn ? '🔍 Search for Courses' : '🔍 ابحث عن الدورات'}
            </button>
          </div>

          <!-- Loading -->
          <div class="guidance-loading" id="guidanceLoading">
            <div class="guidance-spinner"></div>
            <p class="guidance-loading__text">${isEn ? 'Analyzing market demands for your major...' : 'جاري تحليل احتياجات سوق العمل لتخصصك...'}</p>
          </div>

          <!-- Error -->
          <div class="guidance-error" id="guidanceError"></div>

          <!-- Results -->
          <div class="guidance-results" id="guidanceResults"></div>

          <div style="text-align:center" class="guidance-back-btn">
            <button class="btn btn--secondary" id="guidanceBackBtn">${isEn ? '← Back to Home' : 'العودة للرئيسية →'}</button>
          </div>
        </div>
      </div>`;

    this._setupGuidanceForm();
    this.app.querySelector('#guidanceBackBtn').addEventListener('click', () => this.showLanding());
    const langBtn = this.app.querySelector('#langToggle');
    if (langBtn) langBtn.addEventListener('click', () => this.setLang(this.lang === 'ar' ? 'en' : 'ar'));
  }

  _setupGuidanceForm() {
    this._guidanceLocation = '';
    this._bindGuidanceEvents();
  }

  _bindGuidanceEvents() {
    const majorInput = document.getElementById('guidanceMajor');
    const searchBtn = document.getElementById('guidanceSearchBtn');
    const locationChips = document.querySelectorAll('.location-chip');
    const customWrap = document.getElementById('locationCustom');
    const customInput = document.getElementById('customLocationInput');

    // Location chip selection
    locationChips.forEach(chip => {
      chip.addEventListener('click', () => {
        locationChips.forEach(c => c.classList.remove('location-chip--active'));
        chip.classList.add('location-chip--active');
        const loc = chip.dataset.location;

        if (loc === 'custom') {
          customWrap.classList.add('location-custom--visible');
          this._guidanceLocation = customInput.value.trim();
          customInput.focus();
        } else {
          customWrap.classList.remove('location-custom--visible');
          this._guidanceLocation = loc;
        }
        this._updateGuidanceBtn();
      });
    });

    // Custom location input
    customInput.addEventListener('input', () => {
      this._guidanceLocation = customInput.value.trim();
      this._updateGuidanceBtn();
    });

    // Major input
    majorInput.addEventListener('input', () => {
      this._updateGuidanceBtn();
    });

    // Search
    searchBtn.addEventListener('click', () => {
      const major = majorInput.value.trim();
      if (major && this._guidanceLocation) {
        this._searchCourses(major, this._guidanceLocation);
      }
    });

    // Enable button if values already filled (e.g. after Search Again)
    this._updateGuidanceBtn();
  }

  _updateGuidanceBtn() {
    const majorInput = document.getElementById('guidanceMajor');
    const searchBtn = document.getElementById('guidanceSearchBtn');
    if (majorInput && searchBtn) {
      searchBtn.disabled = !(majorInput.value.trim() && this._guidanceLocation);
    }
  }

  _resetGuidanceForm() {
    const form = document.getElementById('guidanceForm');
    const results = document.getElementById('guidanceResults');
    const errorEl = document.getElementById('guidanceError');

    // Hide results, show form
    results.classList.remove('guidance-results--active');
    results.innerHTML = '';
    errorEl.classList.remove('guidance-error--active');
    form.style.display = 'block';

    // Clear previous selections
    this._guidanceLocation = '';
    const majorInput = document.getElementById('guidanceMajor');
    const customInput = document.getElementById('customLocationInput');
    const customWrap = document.getElementById('locationCustom');
    if (majorInput) majorInput.value = '';
    if (customInput) customInput.value = '';
    if (customWrap) customWrap.classList.remove('location-custom--visible');
    document.querySelectorAll('.location-chip').forEach(c => c.classList.remove('location-chip--active'));

    this._updateGuidanceBtn();
  }

  async _searchCourses(major, location) {
    const isEn = this.lang === 'en';
    const form = document.getElementById('guidanceForm');
    const loading = document.getElementById('guidanceLoading');
    const results = document.getElementById('guidanceResults');
    const errorEl = document.getElementById('guidanceError');

    // Show loading
    form.style.display = 'none';
    errorEl.classList.remove('guidance-error--active');
    results.classList.remove('guidance-results--active');
    loading.classList.add('guidance-loading--active');

    const locationLabel = location === 'online'
      ? (isEn ? 'Online' : 'عن بُعد')
      : location;

    try {
      const prompt = isEn
        ? `You are a career market analyst. The user's major is "${major}" and they are located in "${location}" (or prefer online if "online").

Find 5-7 training courses and certifications that are CRITICALLY needed in the current job market for someone with this major. Focus on:
- Skills gaps that employers are struggling to fill
- High-demand certifications that boost employability
- Practical training programs (${location === 'online' ? 'available online' : 'available in ' + location + ' or online'})

Return ONLY a valid JSON array with this exact structure, no other text:
[
  {
    "name": "Course/Certification Name",
    "description": "Brief description of what it covers and why it's in demand",
    "demand": "high" or "medium",
    "skills": ["skill1", "skill2", "skill3"],
    "provider": "Platform or Institution name",
    "type": "online" or "in-person" or "hybrid",
    "duration": "estimated duration"
  }
]`
        : `أنت محلل سوق عمل محترف. تخصص المستخدم هو "${major}" ويقيم في "${location}" (أو يفضل التدريب عن بعد إذا كان "online").

اقترح 5-7 دورات تدريبية وشهادات مهنية يحتاجها سوق العمل بشدة لشخص بهذا التخصص. ركّز على:
- الفجوات في المهارات التي يعاني أصحاب العمل من إيجادها
- الشهادات المهنية عالية الطلب التي تزيد فرص التوظيف
- البرامج التدريبية العملية (${location === 'online' ? 'المتاحة عن بعد' : 'المتاحة في ' + location + ' أو عن بعد'})

أرجع فقط مصفوفة JSON صالحة بهذا الهيكل بالضبط، بدون أي نص آخر:
[
  {
    "name": "اسم الدورة/الشهادة",
    "description": "وصف مختصر لمحتواها ولماذا مطلوبة في السوق",
    "demand": "high" أو "medium",
    "skills": ["مهارة1", "مهارة2", "مهارة3"],
    "provider": "اسم المنصة أو المؤسسة",
    "type": "online" أو "in-person" أو "hybrid",
    "duration": "المدة التقديرية"
  }
]`;

      // Try 1: DeepSeek via Netlify proxy (primary)
      let aiResponse = null;
      try {
        console.log('🔍 Guidance: trying DeepSeek via proxy...');
        const dsRes = await fetch('/.netlify/functions/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'deepseek-chat',
            messages: [
              { role: 'system', content: 'You are a career market analyst. Return only valid JSON arrays.' },
              { role: 'user', content: prompt }
            ],
            max_tokens: 2048,
            temperature: 0.7
          })
        });
        if (dsRes.ok) {
          const dsData = await dsRes.json();
          const dsText = dsData.choices?.[0]?.message?.content;
          if (dsText) { aiResponse = dsText; console.log('✅ Guidance: DeepSeek response received'); }
        }
      } catch (e) { console.log('❌ Guidance: DeepSeek unavailable:', e.message); }

      // Try 2: Gemini API direct (fallback)
      if (!aiResponse) {
        const geminiKey = 'AIzaSyDXV_7_3CL5I2MyLR80I4UcZj8SoGJ9lFU';
        const models = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];

        for (const model of models) {
          try {
            console.log(`🔍 Guidance: trying Gemini ${model}...`);
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
            const res = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'X-goog-api-key': geminiKey },
              body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: { maxOutputTokens: 2048, temperature: 0.7 }
              })
            });
            if (res.ok) {
              const data = await res.json();
              const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
              if (text) { aiResponse = text; console.log(`✅ Guidance: Gemini ${model} response received`); break; }
            } else {
              const errData = await res.json().catch(() => ({}));
              console.log(`❌ Guidance: Gemini ${model} failed: ${res.status}`, errData.error?.message);
            }
          } catch (e) { console.log(`❌ Guidance: Gemini ${model} error:`, e.message); }
        }
      }

      let courses;
      if (aiResponse) {
        try {
          let clean = aiResponse.replace(/```(?:json)?\s*/gi, '').replace(/```/g, '');
          const jsonMatch = clean.match(/\[[\s\S]*\]/);
          if (!jsonMatch) throw new Error('No JSON array found');
          courses = JSON.parse(jsonMatch[0]);
          if (!Array.isArray(courses) || courses.length === 0) throw new Error('Empty');
        } catch (parseErr) {
          console.warn('Parse failed, using local fallback:', parseErr.message);
          courses = this._getLocalCourses(major, location, isEn);
        }
      } else {
        courses = this._getLocalCourses(major, location, isEn);
      }

      // Render results
      loading.classList.remove('guidance-loading--active');
      this._renderCourseResults(courses, major, locationLabel);

    } catch (err) {
      console.error('Guidance search error:', err);
      loading.classList.remove('guidance-loading--active');
      form.style.display = 'block';
      errorEl.textContent = isEn
        ? '⚠️ Could not fetch results. Please try again.'
        : '⚠️ تعذر جلب النتائج. يرجى المحاولة مرة أخرى.';
      errorEl.classList.add('guidance-error--active');
    }
  }

  _getLocalCourses(major, location, isEn) {
    const ml = major.toLowerCase();
    const loc = location === 'online' ? 'online' : 'hybrid';
    const db = {
      cs: {
        match: ['computer','حاسب','برمج','software','it','info','تقن','data','بيانات','cyber','أمن','ai','ذكاء'],
        en: [
          {name:'AWS Solutions Architect',description:'Cloud architecture certification — top employer demand worldwide',demand:'high',skills:['AWS','Cloud Architecture','DevOps'],provider:'Amazon Web Services',type:loc,duration:'3-6 months'},
          {name:'Google Professional Data Engineer',description:'Design and build data processing systems on Google Cloud',demand:'high',skills:['BigQuery','Data Pipelines','ML'],provider:'Google Cloud',type:'online',duration:'4-6 months'},
          {name:'CompTIA Security+',description:'Foundational cybersecurity certification required by many employers',demand:'high',skills:['Network Security','Risk Management','Cryptography'],provider:'CompTIA',type:loc,duration:'2-3 months'},
          {name:'Meta Front-End Developer',description:'Modern React and web development professional certificate',demand:'medium',skills:['React','JavaScript','UI/UX'],provider:'Meta / Coursera',type:'online',duration:'7 months'},
          {name:'Certified Kubernetes Administrator',description:'Container orchestration — critical for modern DevOps roles',demand:'high',skills:['Kubernetes','Docker','CI/CD'],provider:'CNCF',type:'online',duration:'2-3 months'},
          {name:'Microsoft Azure AI Engineer',description:'Build AI solutions using Azure cognitive services',demand:'high',skills:['Azure','NLP','Computer Vision'],provider:'Microsoft',type:loc,duration:'3-4 months'}
        ],
        ar: [
          {name:'شهادة AWS Solutions Architect',description:'هندسة الحوسبة السحابية — من أعلى الشهادات طلباً عالمياً',demand:'high',skills:['AWS','الحوسبة السحابية','DevOps'],provider:'Amazon Web Services',type:loc,duration:'3-6 أشهر'},
          {name:'Google Professional Data Engineer',description:'تصميم وبناء أنظمة معالجة البيانات على Google Cloud',demand:'high',skills:['BigQuery','أنابيب البيانات','تعلم الآلة'],provider:'Google Cloud',type:'online',duration:'4-6 أشهر'},
          {name:'CompTIA Security+',description:'شهادة أمن سيبراني أساسية مطلوبة من كثير من أصحاب العمل',demand:'high',skills:['أمن الشبكات','إدارة المخاطر','التشفير'],provider:'CompTIA',type:loc,duration:'2-3 أشهر'},
          {name:'Meta Front-End Developer',description:'تطوير واجهات ويب حديثة باستخدام React',demand:'medium',skills:['React','JavaScript','UI/UX'],provider:'Meta / Coursera',type:'online',duration:'7 أشهر'},
          {name:'Certified Kubernetes Administrator',description:'إدارة الحاويات — مهارة حرجة لأدوار DevOps الحديثة',demand:'high',skills:['Kubernetes','Docker','CI/CD'],provider:'CNCF',type:'online',duration:'2-3 أشهر'},
          {name:'Microsoft Azure AI Engineer',description:'بناء حلول ذكاء اصطناعي باستخدام خدمات Azure',demand:'high',skills:['Azure','معالجة اللغة','الرؤية الحاسوبية'],provider:'Microsoft',type:loc,duration:'3-4 أشهر'}
        ]
      },
      biz: {
        match: ['business','أعمال','إدار','admin','market','تسويق','financ','مالي','محاسب','account','اقتصاد','econ'],
        en: [
          {name:'PMP — Project Management Professional',description:'Gold standard project management certification for all industries',demand:'high',skills:['Project Planning','Risk Management','Agile'],provider:'PMI',type:loc,duration:'3-6 months'},
          {name:'Google Digital Marketing Certificate',description:'Comprehensive digital marketing skills including SEO and analytics',demand:'high',skills:['SEO','Google Ads','Analytics'],provider:'Google',type:'online',duration:'6 months'},
          {name:'CFA Level I',description:'Chartered Financial Analyst — premier credential in finance and investment',demand:'high',skills:['Financial Analysis','Portfolio Management','Ethics'],provider:'CFA Institute',type:loc,duration:'6-12 months'},
          {name:'Salesforce Administrator',description:'CRM platform skills — massive demand across all business sectors',demand:'high',skills:['Salesforce','CRM','Automation'],provider:'Salesforce',type:'online',duration:'2-4 months'},
          {name:'Six Sigma Green Belt',description:'Process improvement methodology valued in operations and consulting',demand:'medium',skills:['Lean','Quality Management','Data Analysis'],provider:'ASQ',type:loc,duration:'2-3 months'},
          {name:'HubSpot Inbound Marketing',description:'Modern marketing automation and content strategy certification',demand:'medium',skills:['Content Marketing','Lead Generation','Email Marketing'],provider:'HubSpot Academy',type:'online',duration:'1-2 months'}
        ],
        ar: [
          {name:'PMP — شهادة إدارة المشاريع الاحترافية',description:'المعيار الذهبي لإدارة المشاريع في جميع القطاعات',demand:'high',skills:['تخطيط المشاريع','إدارة المخاطر','Agile'],provider:'PMI',type:loc,duration:'3-6 أشهر'},
          {name:'شهادة Google للتسويق الرقمي',description:'مهارات التسويق الرقمي الشاملة بما في ذلك SEO والتحليلات',demand:'high',skills:['SEO','إعلانات Google','التحليلات'],provider:'Google',type:'online',duration:'6 أشهر'},
          {name:'CFA المستوى الأول',description:'المحلل المالي المعتمد — أعلى شهادة في التمويل والاستثمار',demand:'high',skills:['التحليل المالي','إدارة المحافظ','الأخلاقيات'],provider:'CFA Institute',type:loc,duration:'6-12 شهر'},
          {name:'Salesforce Administrator',description:'مهارات إدارة علاقات العملاء — طلب ضخم في جميع القطاعات',demand:'high',skills:['Salesforce','CRM','الأتمتة'],provider:'Salesforce',type:'online',duration:'2-4 أشهر'},
          {name:'Six Sigma Green Belt',description:'منهجية تحسين العمليات المطلوبة في العمليات والاستشارات',demand:'medium',skills:['Lean','إدارة الجودة','تحليل البيانات'],provider:'ASQ',type:loc,duration:'2-3 أشهر'},
          {name:'HubSpot Inbound Marketing',description:'أتمتة التسويق الحديث واستراتيجية المحتوى',demand:'medium',skills:['تسويق المحتوى','توليد العملاء','التسويق بالبريد'],provider:'HubSpot Academy',type:'online',duration:'1-2 شهر'}
        ]
      },
      law: {
        match: ['law','قانون','حقوق','legal','شريع','shari'],
        en: [
          {name:'Certified Compliance & Ethics Professional',description:'Regulatory compliance — critical in banking, healthcare, and tech',demand:'high',skills:['Regulatory Compliance','Risk Assessment','Ethics'],provider:'SCCE',type:loc,duration:'3-6 months'},
          {name:'Contract Management Certification',description:'Drafting and managing commercial contracts — high employer demand',demand:'high',skills:['Contract Drafting','Negotiation','Legal Analysis'],provider:'IACCM',type:loc,duration:'2-4 months'},
          {name:'Intellectual Property Law Certificate',description:'IP protection expertise — growing demand in tech and creative industries',demand:'medium',skills:['Patents','Trademarks','Copyright'],provider:'WIPO Academy',type:'online',duration:'3 months'},
          {name:'Legal Tech & AI for Lawyers',description:'Technology tools transforming legal practice — essential modern skill',demand:'high',skills:['Legal AI','E-Discovery','Document Automation'],provider:'Coursera / edX',type:'online',duration:'2-3 months'},
          {name:'Arbitration & Dispute Resolution',description:'Alternative dispute resolution — highly valued in commercial sectors',demand:'medium',skills:['Mediation','Arbitration','Negotiation'],provider:'CIArb',type:loc,duration:'3-6 months'}
        ],
        ar: [
          {name:'شهادة الامتثال والأخلاقيات المهنية',description:'الامتثال التنظيمي — حيوي في البنوك والرعاية الصحية والتقنية',demand:'high',skills:['الامتثال التنظيمي','تقييم المخاطر','الأخلاقيات'],provider:'SCCE',type:loc,duration:'3-6 أشهر'},
          {name:'شهادة إدارة العقود',description:'صياغة وإدارة العقود التجارية — طلب عالي من أصحاب العمل',demand:'high',skills:['صياغة العقود','التفاوض','التحليل القانوني'],provider:'IACCM',type:loc,duration:'2-4 أشهر'},
          {name:'شهادة الملكية الفكرية',description:'حماية الملكية الفكرية — طلب متزايد في التقنية والإبداع',demand:'medium',skills:['براءات الاختراع','العلامات التجارية','حقوق النشر'],provider:'أكاديمية WIPO',type:'online',duration:'3 أشهر'},
          {name:'التقنية القانونية والذكاء الاصطناعي',description:'أدوات تقنية تحول الممارسة القانونية — مهارة عصرية أساسية',demand:'high',skills:['الذكاء الاصطناعي القانوني','الاكتشاف الإلكتروني','أتمتة المستندات'],provider:'Coursera / edX',type:'online',duration:'2-3 أشهر'},
          {name:'التحكيم وحل النزاعات',description:'حل النزاعات البديل — مطلوب جداً في القطاعات التجارية',demand:'medium',skills:['الوساطة','التحكيم','التفاوض'],provider:'CIArb',type:loc,duration:'3-6 أشهر'}
        ]
      },
      eng: {
        match: ['engineer','هندس','mechan','ميكانيك','electric','كهرب','civil','مدني','industr','صناع'],
        en: [
          {name:'AutoCAD & Revit Professional',description:'BIM and CAD skills — essential for modern engineering firms',demand:'high',skills:['AutoCAD','Revit','BIM'],provider:'Autodesk',type:loc,duration:'2-4 months'},
          {name:'PMP for Engineers',description:'Project management certification tailored for engineering projects',demand:'high',skills:['Project Planning','Scheduling','Cost Control'],provider:'PMI',type:loc,duration:'3-6 months'},
          {name:'MATLAB & Simulink Certification',description:'Simulation and modeling — critical for R&D and product development',demand:'medium',skills:['MATLAB','Simulation','Signal Processing'],provider:'MathWorks',type:'online',duration:'2-3 months'},
          {name:'Lean Six Sigma for Manufacturing',description:'Process optimization in manufacturing — high demand in industry',demand:'high',skills:['Lean','Six Sigma','Quality Control'],provider:'ASQ',type:loc,duration:'3-4 months'},
          {name:'Renewable Energy Engineering',description:'Solar and wind energy systems — booming sector globally',demand:'high',skills:['Solar PV','Wind Energy','Energy Storage'],provider:'edX / Coursera',type:'online',duration:'4-6 months'}
        ],
        ar: [
          {name:'AutoCAD & Revit احترافي',description:'مهارات BIM وCAD — أساسية لشركات الهندسة الحديثة',demand:'high',skills:['AutoCAD','Revit','BIM'],provider:'Autodesk',type:loc,duration:'2-4 أشهر'},
          {name:'PMP للمهندسين',description:'إدارة المشاريع الهندسية باحترافية',demand:'high',skills:['تخطيط المشاريع','الجدولة','التحكم بالتكاليف'],provider:'PMI',type:loc,duration:'3-6 أشهر'},
          {name:'شهادة MATLAB & Simulink',description:'المحاكاة والنمذجة — حيوية للبحث والتطوير',demand:'medium',skills:['MATLAB','المحاكاة','معالجة الإشارات'],provider:'MathWorks',type:'online',duration:'2-3 أشهر'},
          {name:'Lean Six Sigma للتصنيع',description:'تحسين العمليات في التصنيع — طلب عالي في الصناعة',demand:'high',skills:['Lean','Six Sigma','ضبط الجودة'],provider:'ASQ',type:loc,duration:'3-4 أشهر'},
          {name:'هندسة الطاقة المتجددة',description:'أنظمة الطاقة الشمسية والرياح — قطاع مزدهر عالمياً',demand:'high',skills:['الطاقة الشمسية','طاقة الرياح','تخزين الطاقة'],provider:'edX / Coursera',type:'online',duration:'4-6 أشهر'}
        ]
      },
      health: {
        match: ['health','صح','medic','طب','pharm','صيدل','nurs','تمريض','dent','أسنان','bio','أحياء'],
        en: [
          {name:'Healthcare Data Analytics',description:'Data-driven decision making in healthcare — rapidly growing field',demand:'high',skills:['Health Informatics','Data Analysis','EHR Systems'],provider:'Coursera / edX',type:'online',duration:'4-6 months'},
          {name:'Clinical Research Certification',description:'Clinical trials management — essential for pharma and biotech',demand:'high',skills:['GCP','Clinical Trials','Regulatory Affairs'],provider:'ACRP',type:loc,duration:'3-6 months'},
          {name:'BLS & ACLS Certification',description:'Life support certifications — mandatory for many healthcare roles',demand:'high',skills:['CPR','Emergency Care','Patient Assessment'],provider:'AHA',type:'in-person',duration:'1-2 weeks'},
          {name:'Healthcare Quality Management',description:'Quality improvement in healthcare organizations',demand:'medium',skills:['Patient Safety','Quality Metrics','Process Improvement'],provider:'NAHQ',type:loc,duration:'3-4 months'},
          {name:'Medical Coding (CPC)',description:'Medical billing and coding — consistent high demand',demand:'high',skills:['ICD-10','CPT Coding','Medical Billing'],provider:'AAPC',type:'online',duration:'4-6 months'}
        ],
        ar: [
          {name:'تحليلات البيانات الصحية',description:'اتخاذ القرارات المبنية على البيانات في الرعاية الصحية',demand:'high',skills:['المعلوماتية الصحية','تحليل البيانات','أنظمة السجلات'],provider:'Coursera / edX',type:'online',duration:'4-6 أشهر'},
          {name:'شهادة البحث السريري',description:'إدارة التجارب السريرية — أساسية لقطاع الأدوية',demand:'high',skills:['GCP','التجارب السريرية','الشؤون التنظيمية'],provider:'ACRP',type:loc,duration:'3-6 أشهر'},
          {name:'شهادة BLS & ACLS',description:'شهادات دعم الحياة — إلزامية لكثير من الأدوار الصحية',demand:'high',skills:['الإنعاش','رعاية الطوارئ','تقييم المريض'],provider:'AHA',type:'in-person',duration:'1-2 أسبوع'},
          {name:'إدارة الجودة الصحية',description:'تحسين الجودة في المنظمات الصحية',demand:'medium',skills:['سلامة المرضى','مقاييس الجودة','تحسين العمليات'],provider:'NAHQ',type:loc,duration:'3-4 أشهر'},
          {name:'الترميز الطبي (CPC)',description:'الفوترة والترميز الطبي — طلب عالي مستمر',demand:'high',skills:['ICD-10','ترميز CPT','الفوترة الطبية'],provider:'AAPC',type:'online',duration:'4-6 أشهر'}
        ]
      },
      general: {
        en: [
          {name:'Google Project Management Certificate',description:'Professional project management skills applicable to any industry',demand:'high',skills:['Agile','Scrum','Stakeholder Management'],provider:'Google / Coursera',type:'online',duration:'6 months'},
          {name:'Microsoft Office Specialist (MOS)',description:'Advanced Excel and Office skills — universal employer requirement',demand:'medium',skills:['Advanced Excel','PowerPoint','Data Analysis'],provider:'Microsoft',type:'online',duration:'1-2 months'},
          {name:'Professional Communication & Leadership',description:'Soft skills that differentiate top candidates in any field',demand:'high',skills:['Public Speaking','Leadership','Critical Thinking'],provider:'LinkedIn Learning',type:'online',duration:'2-3 months'},
          {name:'IELTS / TOEFL Preparation',description:'English proficiency certification — required for international opportunities',demand:'high',skills:['Academic English','Writing','Speaking'],provider:'British Council / ETS',type:loc,duration:'2-4 months'},
          {name:'Power BI Data Visualization',description:'Business intelligence and data visualization — in demand across sectors',demand:'high',skills:['Power BI','DAX','Data Modeling'],provider:'Microsoft',type:'online',duration:'2-3 months'}
        ],
        ar: [
          {name:'شهادة Google لإدارة المشاريع',description:'مهارات إدارة المشاريع الاحترافية لأي مجال',demand:'high',skills:['Agile','Scrum','إدارة أصحاب المصلحة'],provider:'Google / Coursera',type:'online',duration:'6 أشهر'},
          {name:'Microsoft Office Specialist',description:'مهارات Excel والأوفيس المتقدمة — متطلب عالمي من أصحاب العمل',demand:'medium',skills:['Excel متقدم','PowerPoint','تحليل البيانات'],provider:'Microsoft',type:'online',duration:'1-2 شهر'},
          {name:'التواصل المهني والقيادة',description:'المهارات الناعمة التي تميز المرشحين المتفوقين',demand:'high',skills:['الخطابة','القيادة','التفكير النقدي'],provider:'LinkedIn Learning',type:'online',duration:'2-3 أشهر'},
          {name:'تحضير IELTS / TOEFL',description:'شهادة الكفاءة في الإنجليزية — مطلوبة للفرص الدولية',demand:'high',skills:['الإنجليزية الأكاديمية','الكتابة','المحادثة'],provider:'British Council / ETS',type:loc,duration:'2-4 أشهر'},
          {name:'Power BI لتصور البيانات',description:'ذكاء الأعمال وتصور البيانات — مطلوب في جميع القطاعات',demand:'high',skills:['Power BI','DAX','نمذجة البيانات'],provider:'Microsoft',type:'online',duration:'2-3 أشهر'}
        ]
      }
    };

    // Match major to category
    let matched = null;
    for (const [key, cat] of Object.entries(db)) {
      if (key === 'general') continue;
      if (cat.match.some(kw => ml.includes(kw))) { matched = cat; break; }
    }
    const category = matched || db.general;
    const langKey = isEn ? 'en' : 'ar';
    const courses = category[langKey] || db.general[langKey];

    // Add 1-2 general courses if we have a specific match
    if (matched) {
      const extras = db.general[langKey].slice(0, 2);
      return [...courses, ...extras];
    }
    return courses;
  }

  _renderCourseResults(courses, major, location) {
    const isEn = this.lang === 'en';
    const results = document.getElementById('guidanceResults');
    const typeLabels = {
      'online': isEn ? '🌐 Online' : '🌐 عن بُعد',
      'in-person': isEn ? '🏢 In-Person' : '🏢 حضوري',
      'hybrid': isEn ? '🔄 Hybrid' : '🔄 هجين'
    };
    const demandLabels = {
      'high': isEn ? '🔥 High Demand' : '🔥 طلب عالي',
      'medium': isEn ? '⚡ Growing Demand' : '⚡ طلب متزايد'
    };

    let cardsHTML = courses.map((c, i) => `
      <div class="course-card" style="animation-delay: ${i * 0.1}s">
        <div class="course-card__header">
          <h3 class="course-card__name">${c.name}</h3>
          <span class="course-card__badge course-card__badge--${c.demand || 'high'}">
            ${demandLabels[c.demand] || demandLabels['high']}
          </span>
        </div>
        <p class="course-card__desc">${c.description}</p>
        <div class="course-card__tags">
          ${(c.skills || []).map(s => `<span class="course-card__tag">${s}</span>`).join('')}
        </div>
        <div class="course-card__footer">
          <span class="course-card__provider">🏛️ ${c.provider || (isEn ? 'Various' : 'متعدد')}</span>
          <span class="course-card__type">${typeLabels[c.type] || typeLabels['online']}</span>
          ${c.duration ? `<span>⏱️ ${c.duration}</span>` : ''}
        </div>
      </div>
    `).join('');

    results.innerHTML = `
      <div class="guidance-results__header">
        <h2 class="guidance-results__title">${isEn ? '📋 Recommended Courses' : '📋 الدورات الموصى بها'}</h2>
        <p class="guidance-results__meta">${isEn ? `For ${major} · ${location}` : `لتخصص ${major} · ${location}`}</p>
      </div>
      ${cardsHTML}
      <div style="text-align:center;margin-top:1.5rem">
        <button class="btn btn--secondary" id="searchAgainBtn">${isEn ? '🔄 Search Again' : '🔄 بحث جديد'}</button>
      </div>`;

    results.classList.add('guidance-results--active');

    document.getElementById('searchAgainBtn').addEventListener('click', () => {
      this._resetGuidanceForm();
      this._bindGuidanceEvents();
    });
  }

  // ─── ONBOARDING ──────────────────────────────────────
  startOnboarding() {
    const phaseName = this.lang === 'ar' ? 'تعرّف عليك' : 'Getting to Know You';
    let questions = [...this.onboardingQuestions];

    // "Change My Major" is only for university students — skip the level question
    const preAnswers = {};
    if (this.studentProfile.intent === 'change') {
      preAnswers['ob_level'] = 0; // university
      // Remove the level question and all school-only questions
      questions = questions.filter(q => {
        if (q.id === 'ob_level') return false;
        if (q.id === 'ob_school_stage' || q.id === 'ob_middle_track' || q.id === 'ob_high_track') return false;
        return true;
      });
      // Strip showIf that references ob_level (already known to be university)
      questions = questions.map(q => {
        if (q.showIf && q.showIf.questionId === 'ob_level') {
          const { showIf, ...rest } = q;
          return rest;
        }
        return q;
      });
    }

    const engine = new SurveyEngine(
      this.app, questions, phaseName,
      (answers) => this.onOnboardingComplete({ ...preAnswers, ...answers }),
      this.lang, this.translations, this.scoringEngine, this.specData,
      () => this.showLanding()
    );
    engine.start();
  }

  onOnboardingComplete(answers) {
    this.studentProfile = {};

    // Determine student type
    if (answers.ob_level === 0) {
      // University student
      this.studentProfile.type = 'university';
      this.studentProfile.currentMajor = answers.ob_uni_major || '';
      this.studentProfile.changeReason = answers.ob_uni_why;
      this.studentProfile.interests = answers.ob_uni_interests;
    } else {
      // School student
      this.studentProfile.type = 'school';
      if (answers.ob_school_stage === 0) {
        // Middle school
        this.studentProfile.stage = 'middle';
        this.studentProfile.track = ['scientific', 'literary', 'commercial', 'industrial'][answers.ob_middle_track] || 'scientific';
      } else {
        // High school
        this.studentProfile.stage = 'high';
        this.studentProfile.track = ['scientific', 'literary', 'commercial', 'industrial'][answers.ob_high_track] || 'scientific';
      }
    }

    // Show a personalized transition message before Phase 1
    this._showTransition();
  }

  _showTransition() {
    const isEn = this.lang === 'en';
    const profile = this.studentProfile;
    let message = '';

    if (profile.type === 'university') {
      message = isEn
        ? `Great! Since you're a university student looking to explore new paths, let's discover what truly fits your skills and passions.`
        : `ممتاز! بما أنك طالب جامعي تبحث عن مسار جديد، دعنا نكتشف ما يناسب مهاراتك وشغفك الحقيقي.`;
    } else {
      const trackNames = {
        ar: { scientific: 'العلمي', literary: 'الأدبي', commercial: 'التجاري', industrial: 'الصناعي' },
        en: { scientific: 'Scientific', literary: 'Literary', commercial: 'Commercial', industrial: 'Industrial' }
      };
      const trackName = trackNames[this.lang][profile.track];
      if (profile.stage === 'middle') {
        message = isEn
          ? `Awesome! You chose the ${trackName} track for high school. Let's find the perfect university major for you!`
          : `رائع! اخترت المسار ${trackName} للثانوية. دعنا نجد التخصص الجامعي المثالي لك!`;
      } else {
        message = isEn
          ? `Perfect! You're in the ${trackName} track. Let's see which university major fits you best!`
          : `ممتاز! أنت في المسار ${trackName}. دعنا نكتشف التخصص الجامعي الأنسب لك!`;
      }
    }

    this.app.innerHTML = `
      <div class="bg-orb bg-orb--1"></div>
      <div class="bg-orb bg-orb--2"></div>
      <div class="page">
        <div class="container" style="text-align:center">
          <div class="survey-card" style="text-align:center">
            <span style="font-size:4rem;display:block;margin-bottom:1.5rem">🚀</span>
            <h2 class="question-text" style="margin-bottom:1.5rem">${message}</h2>
            <p style="color:var(--text-muted);margin-bottom:2rem">${isEn ? 'We\'ll now ask you a few questions to analyze your personality and interests.' : 'سنطرح عليك بعض الأسئلة لتحليل شخصيتك واهتماماتك.'}</p>
            <button class="btn btn--primary btn--lg" id="continueBtn">${isEn ? 'Let\'s Go! 🎯' : 'يلا نبدأ! 🎯'}</button>
            <div style="margin-top:1rem">
              <button class="btn btn--ghost" id="transBackBtn">${isEn ? '← Back' : 'رجوع →'}</button>
            </div>
          </div>
        </div>
      </div>`;
    this.app.querySelector('#continueBtn').addEventListener('click', () => this.startPhase1());
    this.app.querySelector('#transBackBtn').addEventListener('click', () => this.showLanding());
  }

  // ─── PHASE 1 ──────────────────────────────────────
  startPhase1() {
    let questions = [...this.phase1Questions];

    const engine = new SurveyEngine(
      this.app, questions, this.t('phase1Name'),
      (answers) => this.onPhase1Complete(answers),
      this.lang, this.translations, this.scoringEngine, this.specData,
      () => this._showTransition()
    );
    engine.start();
  }

  onPhase1Complete(answers) {
    this.fieldResults = this.scoringEngine.scorePhase1(this.phase1Questions, answers);
    this.resultsRenderer.renderFieldResults(this.app, this.fieldResults, () => this.startPhase2(), this.lang, this.translations, () => this.startPhase1());
  }

  // ─── PHASE 2 ──────────────────────────────────────
  startPhase2() {
    const topFields = this.fieldResults.filter(f => f.percentage >= 70).map(f => f.field);
    if (topFields.length === 0 && this.fieldResults.length > 0) topFields.push(this.fieldResults[0].field);

    // For school students with a specific track, boost relevant fields
    if (this.studentProfile.track) {
      const trackFieldMap = {
        scientific: ['engineering', 'it', 'science', 'health'],
        literary: ['arts', 'law'],
        commercial: ['business', 'applied'],
        industrial: ['engineering', 'applied', 'it']
      };
      const boostFields = trackFieldMap[this.studentProfile.track] || [];
      for (const f of boostFields) {
        if (!topFields.includes(f)) topFields.push(f);
      }
    }

    let questions = [];
    for (const field of topFields) {
      const fqs = this.phase2Questions[field];
      if (fqs) questions = questions.concat(fqs);
    }

    if (questions.length === 0) {
      questions = this.phase2Questions['it'] || [];
    }

    const engine = new SurveyEngine(
      this.app, questions, this.t('phase2Name'),
      (answers) => this.onPhase2Complete(answers, topFields),
      this.lang, this.translations, this.scoringEngine, this.specData,
      () => this.startPhase1()
    );
    engine.start();
  }

  onPhase2Complete(answers, topFields) {
    const specResults = this.scoringEngine.scorePhase2(this.phase2Questions, answers, topFields);
    const finalResults = this.scoringEngine.combinedScore(this.fieldResults, specResults);
    this.resultsRenderer.renderFinalResults(this.app, finalResults, () => this.showLanding(), this.lang, this.translations, this.studentProfile);
  }
}

document.addEventListener('DOMContentLoaded', () => new MasarApp());
