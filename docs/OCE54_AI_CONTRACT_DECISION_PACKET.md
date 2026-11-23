# OCE-54 — AI Production Contract, Privacy and Audit Decision Packet

**Status:** production endpoints implemented on the recommended options (D-A/A, D-B/A, D-C/A). Provider selection, DPAs and legal/privacy sign-off remain owner/external decisions. No commercial provider or credentials are configured.

**Implemented (OCE-54 follow-up):**
- `POST /api/v1/ai/questions/` — MCQ (`type=mcq`) and short-answer (`type=short_answer`).
- `POST /api/v1/ai/notes/analyze/` — lesson-note analysis.
- Institution mirrors: `/institutions/<id>/ai/questions/` and `/institutions/<id>/ai/notes/analyze/`.
- Premium `ai_tools` entitlement and `ai.tools.use` permission enforced server-side; Basic/Standard/Coaching receive `403 ENTITLEMENT_REQUIRED`.
- Obvious phone/email/UUID/`ST-####` identifiers are rejected in prompts; prompts and responses are never persisted or logged.
- Audit events: `ai.questions.generated`, `ai.short_answers.generated`, `ai.note_analyzed`, `ai.entitlement_denied`, `ai.request.failed` (metadata only; no prompt text).
- Provider remains the deterministic mock/factory; production provider selection is still open.
- Legal review, DPAs, consent and retention policy remain owner/external blockers.

## 1. Implemented and verified

- D60 `403 ENTITLEMENT_REQUIRED` contract with `details.required_entitlement = "ai_tools"`.
- Provider-neutral `AIService` for:
  - MCQ generation (`generate_questions`),
  - short-answer generation (`generate_short_answers`),
  - note analysis (`analyze_note`).
- Premium `ai_tools` entitlement plus `ai.tools.use` role permission; Basic/Standard/Coaching denied.
- Deterministic mock provider; no commercial provider selected.
- Validation, safe provider-failure handling, content-free errors, no prompt logging.
- Tests: 24 AI tests; full backend suite passes.

## 2. Decisions required

### D-A: Production HTTP contract

Options:

- **A (recommended):** two REST endpoints:
  - `POST /api/v1/ai/questions/` with `{type: "mcq"|"short_answer", topic, class_level, count, difficulty}`
  - `POST /api/v1/ai/notes/analyze/` with `{note_text, subject?}`
  - Response mirrors the existing typed frontend models; id is local to the response.
- **B:** one `/api/v1/ai/` action endpoint (existing dev pattern), simpler but less cacheable/typed.
- **C:** keep only `/api/v1/dev/ai/` until provider selection; no production AI in Release One.

Recommendation A for Release One; it matches the existing frontend data shapes and keeps entitlement/error handling consistent. This is a contract decision, not a provider decision.

### D-B: Privacy and retention

Options:

- **A (recommended):** permit only teacher-authored `topic`, `class_level`, and optional note text/subject. Prohibit names, phone numbers, student IDs, guardian data, and free-form student records in prompts. No prompt/content persistence; provider must not retain prompts. Document legal review as open.
- **B:** allow note text that may contain student data after manual redaction; requires a redaction workflow.
- **C:** disable note analysis until a legal/privacy decision is approved.

Recommendation A, with a content filter/denylist and no content logging. Do not claim legal compliance.

### D-C: Audit events

Options:

- **A (recommended):** add `ai.questions.generated`, `ai.short_answers.generated`, `ai.note_analyzed`, `ai.entitlement_denied`, `ai.request.failed`. Metadata: actor, institution, tool, provider, duration, success/error code, counts. Never prompt/response text.
- **B:** audit only entitlement denials and failures.
- **C:** no AI audit events in Release One (not recommended; conflicts with audit expectations).

Recommendation A; add entries to the OCE-56 catalogue and coverage tests.

### D-D: Provider

No production provider or credentials in OCE-54. Keep the mock/factory. Provider selection, data-processing terms and credentials remain an M9/owner decision.

## 3. Remaining implementation tasks after approval

1. Add production endpoints with the approved contract.
2. Wire D-C audit events and catalogue tests.
3. Implement D-B input filtering and confirm no content logging.
4. Add endpoint-level entitlement/tenant/failure tests.
5. Update the frontend API client from `/dev/ai/` to the approved production paths.
6. Keep provider unselected; production calls fail safely if unconfigured.

## 4. Blocking decisions

- D-A contract (A/B/C)
- D-B privacy/retention (A/B/C)
- D-C audit events (A/B/C)
- D-D is not blocking until deployment.

No code in this packet; OCE-54 remains partially complete at the service layer.
