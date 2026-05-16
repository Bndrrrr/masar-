// scoring-engine.js — Weighted scoring algorithm with confidence logic

export class ScoringEngine {
  constructor(specializationsData, translations) {
    this.specData = specializationsData;
    this.translations = translations;
  }

  /** Phase 1: aggregate answers → field scores */
  scorePhase1(questions, answers) {
    const fieldScores = {};
    for (const q of questions) {
      const selected = answers[q.id];
      if (selected == null) continue;
      const indices = Array.isArray(selected) ? selected : [selected];
      
      if (q.type === 'likert') {
        const val = indices[0];
        for (const [field, weights] of Object.entries(q.field_weights)) {
          fieldScores[field] = (fieldScores[field] || 0) + weights[val];
        }
      } else {
        for (const idx of indices) {
          const opt = q.options[idx];
          if (!opt) continue;
          for (const [field, w] of Object.entries(opt.weights)) {
            fieldScores[field] = (fieldScores[field] || 0) + w;
          }
        }
      }
    }

    const results = Object.entries(fieldScores)
      .map(([field, score]) => {
        const fieldMeta = this.specData.fields[field];
        return {
          field,
          score,
          name: { ar: fieldMeta?.name || field, en: this.translations.fields?.en?.[field] || field },
          icon: fieldMeta?.icon || '📌'
        };
      })
      .sort((a, b) => b.score - a.score);

    if (results.length > 0) {
      const maxScore = results[0].score;
      for (const r of results) {
        r.percentage = maxScore > 0 ? Math.round((r.score / maxScore) * 100) : 0;
      }
    }
    return results;
  }

  /** Phase 2: specialization scores */
  scorePhase2(phase2Questions, answers, topFields) {
    const specScores = {};
    for (const field of topFields) {
      const questions = phase2Questions[field] || [];
      for (const q of questions) {
        const selected = answers[q.id];
        if (selected == null) continue;
        const indices = Array.isArray(selected) ? selected : [selected];

        if (q.type === 'likert') {
          const val = indices[0];
          for (const [spec, weights] of Object.entries(q.spec_weights)) {
            specScores[spec] = (specScores[spec] || 0) + weights[val];
          }
        } else {
          for (const idx of indices) {
            const opt = q.options[idx];
            if (!opt) continue;
            for (const [spec, w] of Object.entries(opt.weights)) {
              specScores[spec] = (specScores[spec] || 0) + w;
            }
          }
        }
      }
    }

    const results = Object.entries(specScores)
      .map(([specId, score]) => {
        const meta = this.specData.specializations[specId];
        if (!meta) return null;
        const trans = this.translations.specializations?.en?.[specId];
        return {
          id: specId,
          score,
          field: meta.field,
          name: { ar: meta.name, en: trans?.name || meta.name },
          description: { ar: meta.description, en: trans?.description || meta.description },
          careers: { ar: meta.careers, en: trans?.careers || meta.careers },
          skills: { ar: meta.skills, en: trans?.skills || meta.skills },
          plan: { ar: meta.plan, en: trans?.plan || meta.plan }
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score);

    if (results.length > 0) {
      const maxScore = results[0].score;
      for (const r of results) {
        r.percentage = maxScore > 0 ? Math.round((r.score / maxScore) * 100) : 0;
      }
    }
    return results;
  }

  /** Akinator logic: check if we are 'sure' enough to stop */
  checkCertainty(results, minQuestions = 4, threshold = 35) {
    if (results.length < 2) return false;
    // If top result is 35% ahead of the second one, we are fairly sure
    const lead = results[0].percentage - results[1].percentage;
    return lead >= threshold;
  }

  combinedScore(fieldResults, specResults, phase1Weight = 0.3, phase2Weight = 0.7) {
    const fieldMap = {};
    for (const f of fieldResults) fieldMap[f.field] = f.percentage;
    for (const spec of specResults) {
      const fieldPct = fieldMap[spec.field] || 50;
      spec.finalScore = Math.round(fieldPct * phase1Weight + spec.percentage * phase2Weight);
    }
    specResults.sort((a, b) => b.finalScore - a.finalScore);
    if (specResults.length > 0) {
      const topFinal = specResults[0].finalScore;
      for (const s of specResults) {
        s.compatibility = topFinal > 0 ? Math.min(99, Math.round((s.finalScore / topFinal) * 97) + (s === specResults[0] ? 2 : 0)) : 0;
      }
    }
    return specResults;
  }

  /** Helper: get top N field IDs */
  getTopFields(fieldResults, n = 3) {
    return fieldResults.slice(0, n).map(f => f.field);
  }
}
