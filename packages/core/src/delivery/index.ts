// Public interface of the delivery module. Other modules import only this file (lint rule postwoman/module-boundaries).
export { classifySendError, type SendClass } from './classify.js';
export { applyStatusDeltas, statusDeltas, type StatusChange } from './stats.js';
export { createCampaignSes, finishIfDone, finishRun, sendChunk, type ChunkResult, type ChunkStop, type SendDeps } from './send.js';
export { reconcile, RECONCILE_JOB, unconfirmedPct, type ReconcileDeps, type ReconcileResult } from './reconcile.js';
export { createRun, enqueueChunks, enqueueMaterialise, materialise, MATERIALISE_JOB, SEND_JOB, type MaterialiseDeps } from './materialise.js';
export { applyEvents, nextStatus, parseSesEvent, type ApplyResult, type SesEvent } from './events.js';
export { failedCount, problemsSql, runHasProblems, runStatus } from './run-status.js';
