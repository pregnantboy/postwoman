// Public interface of the delivery module. Other modules import only this file (lint rule postwoman/module-boundaries).
export { classifySendError, type SendClass } from './classify.js';
export { applyStatusDeltas, statusDeltas, type StatusChange } from './stats.js';
export { createCampaignSes, finishIfDone, finishRun, sendChunk, type ChunkResult, type ChunkStop, type SendDeps } from './send.js';
export { reconcile, RECONCILE_JOB, unconfirmedPct, type ReconcileDeps, type ReconcileResult } from './reconcile.js';
export { createRun, enqueueChunks, enqueueMaterialise, materialise, MATERIALISE_JOB, SEND_JOB, type MaterialiseDeps } from './materialise.js';
export { applyEvents, nextStatus, parseSesEvent, type ApplyResult, type SesEvent } from './events.js';
export { problemsSql, runHasProblems, runStatus } from './run-status.js';
export { enqueueStop, haltIfOver, HALT_HARD_BOUNCE_ONE_IN, HALT_MIN_HARD_BOUNCES, resumeCampaign, STOP_JOB, stopCampaign, stopRun, type StopDeps } from './control.js';
export { report, REPORT_COLUMNS, reportCells, type ReportRow } from './report.js';
export { redact, REDACTION_JOB } from './retention.js';
export { REPORT_DIGEST_JOB, sendReportDigest } from './digest.js';
