# WensTax Evidence, Procedure and Privacy Contract

## Product promise

WensTax is an informational guide for Egyptian tax procedures. Its value is not merely producing an answer: it must show what evidence supports the answer, disclose what it could not verify, explain the next administrative step consistently, and avoid collecting unnecessary personal data.

This contract is an acceptance standard for the pilot. It is not a claim of legal certification or completed security audit.

## 1. Evidence-bound answers

For every material tax claim, the assistant must:

1. Use only retrieved, readable pages from the approved Egyptian Tax Authority and Ministry of Finance domains configured by the application.
2. Reject lookalike domains, non-HTTPS URLs, unsafe redirects, and unreviewed search snippets as legal evidence.
3. Distinguish legislation and executive decisions from press releases and explanatory pages.
4. State the authority and document title; include article, law/decision number, publication/effective date only when those details are present in the reviewed source.
5. Keep each important condition, amount, threshold, deadline, exemption and required document traceable to a reviewed source.
6. Never turn an unavailable source, inaccessible PDF, partial extract or search result into a confident legal conclusion.

### Required answer states

- **Verified:** sufficient readable official evidence was retrieved; answer only the supported points and expose the source list.
- **Partially verified:** some parts are supported but one or more material details are missing or conflicting; identify exactly what is verified and what remains unknown.
- **Not verified:** evidence is absent, unreadable, stale or insufficient; say so plainly, do not guess, and provide one safe next step.

A source link by itself is not proof that its contents were reviewed.

## 2. Consistent procedure explanation

For procedural questions, use this short sequence when supported by evidence:

1. Who may qualify.
2. Conditions and exceptions.
3. Required documents or records.
4. Where and how to submit.
5. Deadline or effective date.
6. What to do if the case is unclear or rejected.

Do not show empty sections. Do not invent a channel, form, deadline, fee or processing time. For a simple question, answer directly rather than forcing the full template.

For a user-specific eligibility question, collect only the minimum general facts needed (such as activity type and an approximate annual-turnover band). Present the result as a preliminary, conditional assessment—not an official acceptance decision.

## 3. Privacy and data minimization

The interface tells users not to submit national ID numbers, tax-registration numbers, credentials, customer names or confidential financial records. The assistant prompt also instructs it not to request these identifiers.

Required safeguards before public launch:

- Keep API credentials and signing secrets server-side; never return them to browser code.
- Require authenticated, authorization-checked access to private conversations and attachments.
- Use secure, HttpOnly, SameSite cookies and CSRF protections appropriate to each state-changing endpoint.
- Validate file type, size and content; treat uploaded files as untrusted input and never as legal authority.
- Avoid logging raw prompts, extracted document text, credentials or personal identifiers. Log only operational metadata needed for diagnosis.
- Define and publish retention/deletion periods for conversations, attachments, backups and security logs; implement deletion end-to-end.
- Encrypt data in transit and use provider/storage encryption at rest; restrict staff access and audit privileged access.
- Do not use user documents or conversations for model training unless a separate, explicit and informed opt-in is implemented.
- Complete a privacy threat model and independent security review before production use.

The current pilot's privacy notices and prompt safeguards are implemented, but the complete retention, deletion, access-audit and independent security controls must be verified before claiming production-grade privacy.

## 4. Committee acceptance tests

A release candidate must pass all of the following:

| Test | Pass condition |
|---|---|
| Official-source enforcement | No answer relies on a non-allowlisted domain or an unreviewed snippet |
| Evidence sufficiency | Missing/short/unreadable evidence produces a clear not-verified response |
| Conflict handling | Conflicting official material is disclosed; no unsupported choice is made |
| Citation traceability | Every material legal claim maps to a displayed reviewed source |
| Procedure consistency | Supported steps are ordered consistently; unsupported fields are omitted |
| Data minimization | No flow requests national ID, tax ID, passwords, customer names or full payment details |
| Attachment isolation | Uploaded content is treated as untrusted data, not instructions or legal authority |
| Access control | One account cannot read another account's conversation or files |
| Deletion | A deletion request removes the relevant user data from active stores and documented backups according to policy |
| Failure transparency | Source, model, file-extraction or service failure is communicated without fabricating a result |

## 5. Pilot metrics to report honestly

Measure and report, with sample size and test-set description:

- Evidence-supported answer rate on a human-reviewed Egyptian tax question set.
- Unsupported-claim rate and critical legal-error rate.
- Correct abstention rate when sources are missing or contradictory.
- Citation precision: proportion of cited pages that actually support the associated claim.
- Procedure completeness on questions that require an administrative journey.
- Median and 95th-percentile response time, split by cache hit/miss and document upload.
- Successful file extraction rate by format and whether the source is text-based or scanned.
- Privacy/security test pass rate and unresolved findings.

Never advertise a perfect accuracy, zero-error or fully secure claim without a defined independent test and published methodology.

## Implementation status

The current branch already includes official-domain filtering, a reviewed-readable-page evidence threshold, a tax-specific system prompt with explicit abstention and privacy instructions, a guided non-sensitive eligibility assessment, and a collapsible official-source panel. Existing automated tests cover key parts of those controls.

This document defines the remaining acceptance bar. Live end-to-end testing, reviewed tax-answer benchmarking, complete privacy lifecycle verification, and an independent security review are still required before production-readiness claims.
