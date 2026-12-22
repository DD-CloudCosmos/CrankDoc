# Diagnostic experience — implementation plan

David approved the product audit's first delivery sequence on 22 Dec 2026. Work on an isolated branch; no production DB changes, manual redistribution, or live deployment in this phase.

1. Core experience: honest exact-model and general coverage; distinguish generations throughout selection; symptom search and safe general fallbacks; query tokens across fields; VIN validation and error display; recall region/date trust; avoid unsupported offline/coverage claims and misleading success labels; prioritize diagnosis/navigation.
2. Local diagnostic job card: auto-save a validated path for each guide and bike context, capture observations with units and an outcome, allow editing/starting a new case with confirmation, export a plain-text report. Never infer a repair or safe-to-ride state; no server or account requirement. Keep model/variant context when a general guide is opened from a specific bike.
3. Circuit explorer: add an explicitly virtual, limited brake-light fault exercise using existing checked circuit topology; no new model-specific technical claims; show why a path is incomplete. Keep full factory reference untouched pending rights review.
4. Verification: lint, full unit tests, coverage/type check/build, representative browser test with synthetic data or preview. Draft PR only if validation passes. Prepare five-mechanic beta scenario/questions, no outreach without David's additional approval.
