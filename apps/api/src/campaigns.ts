import type { Express } from 'express';
import { z } from 'zod';
import {
  CAMPAIGN_NAME_MAX,
  CAMPAIGN_PAGE_SIZE,
  CAMPAIGN_SORTS,
  CAMPAIGN_STATUSES,
  IMAGE_HOSTS,
  MESSAGE_BODY_MAX,
  PREVIEW_TEXT_MAX,
  SINGPASS_RETENTION_DAYS,
  TEST_SEND_MAX_ADDRESSES,
  type CampaignDraft,
  type CampaignListPage,
  type CreatedCampaign,
  type RenamedCampaign,
  type SavedMessage,
  type EmailPreview,
  type TestSendResult,
} from '@postwoman/contracts';
import { AppError, campaigns, type Config, type Db, type DbWriter, type Mailer, type Redis } from '@postwoman/core';
import { idParam, ownCampaign } from './access.js';
import { logImageBlocker, logRateLimit, metric } from './metrics.js';
import { type AccessPolicy, noBody, noParams, noQuery, route } from './route.js';

// S-021 create, S-020 list. Both act only on the signed-in officer's own campaigns, so their
// policy is the session itself; routes with a :campaignId use the owner policies (access.ts).
const signedIn: AccessPolicy = (_i, req) => !!req.user;

// D-065: name 1 to 100 characters after trimming (legacy allowed 255, campaign.routes.ts:31).
// Postgres text can't hold NUL, so it's a 400 rather than a 500 (SA-20).
const noNul = (s: string) => !s.includes('\u0000');
const retentionDays = z.union(SINGPASS_RETENTION_DAYS.map((d) => z.literal(d)) as [z.ZodLiteral<30>, z.ZodLiteral<90>, z.ZodLiteral<365>, z.ZodLiteral<730>]);
const campaignName = z.string().trim().min(1).max(CAMPAIGN_NAME_MAX).refine(noNul, 'Campaign names cannot contain NUL characters');
// With Singpass-verified email off (S-158), `singpass` isn't a type at all: a 400 like any unknown value.
const createBody = (singpass: boolean) =>
  z
    .strictObject({
      name: campaignName,
      // The type is fixed at create (SA-66 §3.1); a Singpass-verified one has an expiry choice, 1 year if none (D-186).
      kind: z.enum(singpass ? ['standard', 'singpass'] : ['standard']),
      singpassRetentionDays: retentionDays.optional(),
    })
    .refine((b) => b.kind === 'singpass' || b.singpassRetentionDays === undefined, 'Only Singpass-verified campaigns have an expiry');
const retentionBody = z.strictObject({ retentionDays });
const listQuery = z.strictObject({
  q: z.string().max(200).refine(noNul).optional(),
  status: z.enum([...CAMPAIGN_STATUSES, 'attention']).optional(),
  sort: z.enum(CAMPAIGN_SORTS).default('created_desc'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

// Rename (D-096, any state since D-164 Q-A6): the same name rule as create (D-065), under the version check.
const renameBody = z.strictObject({
  version: z.number().int().positive(),
  name: campaignName,
});
// Duplicate (S-022): a given name follows create's rule; none means "Copy of <name>".
const duplicateBody = z.strictObject({ name: campaignName.optional() }).optional();
const bccBody = z.strictObject({ bccMe: z.boolean() });

// Drafts take anything typed (D-067); only sizes are capped, and the body cap says so (SA J8).
const saveBody = z
  .strictObject({
    version: z.number().int().positive(),
    fromName: z.string().max(200).nullable().optional(),
    subject: z.string().max(1000).nullable().optional(),
    previewText: z.string().max(PREVIEW_TEXT_MAX, `Preview text can be up to ${PREVIEW_TEXT_MAX} characters`).nullable().optional(),
    bodyHtml: z.string().max(MESSAGE_BODY_MAX, `Messages can be up to ${MESSAGE_BODY_MAX.toLocaleString('en')} characters`).nullable().optional(),
    replyTo: z.string().max(254).nullable().optional(),
  })
  .refine((b) => Object.keys(b).length > 1, 'Send at least one field');

// Test send (S-050, SA-23 D10): the version tested, 1 to 5 addresses, and optionally the spreadsheet
// row that fills the fields (row 1 is the header, D-083). Addresses are checked in core with the one
// validator, so each bad one is reported against its field.
const testBody = z.strictObject({
  version: z.number().int().positive(),
  to: z.array(z.string().max(254)).min(1).max(TEST_SEND_MAX_ADDRESSES),
  rowNo: z.number().int().min(1).optional(), // 1: a list campaign numbers its members from 1 (S-043); a CSV row 1 is its header, so a 404
});

// The preview document's own policy: no scripts, no connections, no forms; images only from APP_ORIGIN
// (the crest; plain http locally) and the message image hosts over https, no data: (IE-41, D-134 (6));
// the theme's inline styles; framed only by the app.
const previewCsp = (appOrigin: string, filesOrigin: string) =>
  `default-src 'none'; img-src ${[appOrigin, ...IMAGE_HOSTS.map((h) => `https://${h}`), `${filesOrigin}/`].join(' ')}; style-src 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'`;

/** MAIL_FROM → the bare address, shown fixed on the Message step (D-052; info@mail.postman.gov.sg in production, D-099). */
const senderAddress = (mailFrom: string) => /<([^>]+)>/.exec(mailFrom)?.[1] ?? mailFrom;
const VIA = 'via Postman'; // D-066, as legacy mailVia (email-template.service.ts:186-207)

export function campaignRoutes(
  app: Express,
  { db, dbRead, redis, mailer, config }: { db: DbWriter; dbRead: Db; redis: Redis; mailer: Mailer; config: Config },
) {
  route(app, {
    method: 'post', path: '/api/campaigns', auth: 'session', access: signedIn,
    params: noParams, query: noQuery, body: createBody(config.SINGPASS_VERIFIED_EMAIL),
    handler: async ({ body }, req, res) => {
      const created: CreatedCampaign = await campaigns.createCampaign(db, { owner: req.user!, ...body, ip: req.ip ?? null });
      res.status(201).json(created);
    },
  });

  // The list is lag-tolerant, so it reads the replica (arch §5.4).
  route(app, {
    method: 'get', path: '/api/campaigns', auth: 'session', access: signedIn,
    params: noParams, query: listQuery, body: z.undefined(),
    handler: async ({ query }, req, res) => {
      const page: CampaignListPage = await campaigns.listCampaigns(dbRead, req.user!.id, { ...query, pageSize: CAMPAIGN_PAGE_SIZE });
      res.json(page);
    },
  });

  // The editor load, on the writer, so a just-created or just-saved draft is always there (arch
  // §5.4). Not activity: autosave re-reads it after a 409 (D-059); clicks and keys ping instead.
  route(app, {
    method: 'get', path: '/api/campaigns/:campaignId', auth: 'session', access: ownCampaign, touch: false,
    params: idParam('campaignId'), query: noQuery, body: noBody,
    handler: async ({ params }, req, res) => {
      const draft = await campaigns.getDraft(db, params.campaignId, req.user!.id);
      if (!draft) throw new AppError(404, 'not_found', 'Not found');
      const { lastTest, ...rest } = draft;
      const body: CampaignDraft = {
        ...rest,
        updatedAt: draft.updatedAt.toISOString(),
        scheduledAt: draft.scheduledAt?.toISOString() ?? null,
        // Review's "send a test" blocker and its "Last test" line (D-022, SA-23 P-7, P-15).
        lastTest: {
          status: campaigns.testStatus(lastTest.hash, draft.message, req.user!.email),
          sentAt: lastTest.sentAt?.toISOString() ?? null,
          to: lastTest.to,
          rowNo: lastTest.rowNo,
        },
        sender: { address: senderAddress(config.MAIL_FROM), via: VIA },
        filesOrigin: config.FILES_PUBLIC_ORIGIN, // S-138: the editor's S-033 rule for uploaded images, at run time (SA-67 §6.1)
        officerEmail: req.user!.email,
      };
      res.json(body);
    },
  });

  // Autosave: not activity, so it never extends the session (D-054 (3), D-059).
  route(app, {
    method: 'put', path: '/api/campaigns/:campaignId/message', auth: 'session', access: ownCampaign, touch: false,
    params: idParam('campaignId'), query: noQuery, body: saveBody,
    handler: async ({ params, body: { version, ...message } }, req, res) => {
      const saved: SavedMessage = await campaigns.saveMessage(db, { id: params.campaignId, ownerId: req.user!.id, ownerEmail: req.user!.email, version, message });
      res.json(saved);
    },
  });

  // Delete (S-022, SA-68 §3): soft, audited; 409 while scheduled, sending or still stopping.
  route(app, {
    method: 'delete', path: '/api/campaigns/:campaignId', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: noQuery, body: noBody,
    handler: async ({ params }, req, res) => {
      await campaigns.deleteCampaign(db, { id: params.campaignId, ownerId: req.user!.id, ip: req.ip ?? null });
      res.status(204).end();
    },
  });

  // Duplicate (S-022, SA-68 §4): any status; the message only, as a new draft.
  route(app, {
    method: 'post', path: '/api/campaigns/:campaignId/duplicate', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: noQuery, body: duplicateBody,
    handler: async ({ params, body }, req, res) => {
      const created: CreatedCampaign = await campaigns.duplicateCampaign(db, { id: params.campaignId, owner: req.user!, name: body?.name, ip: req.ip ?? null });
      res.status(201).json(created);
    },
  });

  // BCC me (S-035, SA-68 §5): drafts only, an absolute value, no version bump.
  route(app, {
    method: 'put', path: '/api/campaigns/:campaignId/bcc', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: noQuery, body: bccBody,
    handler: async ({ params, body }, req, res) => {
      await campaigns.setBccMe(db, { id: params.campaignId, ownerId: req.user!.id, bccMe: body.bccMe });
      res.json(body);
    },
  });

  // How long a Singpass-verified campaign's messages can be opened, until sending starts (ADR 0006 §7); audited. Not
  // registered with E14 off (S-158), so a 404.
  if (config.SINGPASS_VERIFIED_EMAIL) route(app, {
    method: 'put', path: '/api/campaigns/:campaignId/singpass-retention', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: noQuery, body: retentionBody,
    handler: async ({ params, body }, req, res) => {
      await campaigns.setSingpassRetention(db, { id: params.campaignId, ownerId: req.user!.id, retentionDays: body.retentionDays, ip: req.ip ?? null });
      res.json(body);
    },
  });

  // Rename (D-096): an officer action, so it counts as activity; audited.
  route(app, {
    method: 'put', path: '/api/campaigns/:campaignId/name', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: noQuery, body: renameBody,
    handler: async ({ params, body }, req, res) => {
      const renamed: RenamedCampaign = await campaigns.renameCampaign(db, { id: params.campaignId, ownerId: req.user!.id, ip: req.ip ?? null, ...body });
      res.json(renamed);
    },
  });

  // The live preview (P-17, S4): rendered on the server with the real theme, on the writer. Reading it
  // isn't activity, so an open preview never keeps the session alive (D-054 (3)).
  route(app, {
    method: 'get', path: '/api/campaigns/:campaignId/preview', auth: 'session', access: ownCampaign, touch: false,
    params: idParam('campaignId'), query: z.strictObject({ rowNo: z.coerce.number().int().min(1).optional() }), body: noBody,
    handler: async ({ params, query }, req, res) => {
      const preview: EmailPreview = await campaigns.previewEmail({ db, appOrigin: config.APP_ORIGIN, filesOrigin: config.FILES_PUBLIC_ORIGIN }, { campaignId: params.campaignId, owner: req.user!, rowNo: query.rowNo });
      res.set('Cache-Control', 'no-store').json(preview); // row params are citizen data
    },
  });

  // The same email as its own document, for the preview iframe's src (with sandbox, S4). It gets its
  // own CSP instead of inheriting the app's through srcdoc: images the officer links from other
  // hosts load as they will in the inbox, and nothing else can run or load (SA-29).
  route(app, {
    method: 'get', path: '/api/campaigns/:campaignId/preview.html', auth: 'session', access: ownCampaign, touch: false,
    // `v` only makes the iframe reload after a save; the server ignores it.
    params: idParam('campaignId'), query: z.strictObject({ rowNo: z.coerce.number().int().min(1).optional(), v: z.string().max(40).optional() }), body: noBody,
    handler: async ({ params, query }, req, res) => {
      const { html } = await campaigns.previewEmail({ db, appOrigin: config.APP_ORIGIN, filesOrigin: config.FILES_PUBLIC_ORIGIN }, { campaignId: params.campaignId, owner: req.user!, rowNo: query.rowNo });
      res
        .set('Cache-Control', 'no-store')
        .set('Content-Security-Policy', previewCsp(config.APP_ORIGIN, config.FILES_PUBLIC_ORIGIN))
        .type('html')
        .send(html);
    },
  });

  // Sends the test (J4); one SES message per address through rl:ses:other. An officer action, so it
  // counts as activity. Over the hourly limit nothing is sent (429, D-084).
  route(app, {
    method: 'post', path: '/api/campaigns/:campaignId/test-send', auth: 'session', access: ownCampaign,
    params: idParam('campaignId'), query: noQuery, body: testBody,
    handler: async ({ params, body }, req, res) => {
      // An address that got no rl:ses:other token is a ses_busy count (IE-21), as for OTP.
      const busy = (failed: TestSendResult['failed'] = []) =>
        failed.filter((f) => f.code === 'ses_busy').forEach(() => metric(req, 'ses_busy', { limiter: 'ses_other' }));
      const result: TestSendResult = await campaigns
        .sendTest({ db, redis, mailer, appOrigin: config.APP_ORIGIN, filesOrigin: config.FILES_PUBLIC_ORIGIN, allowlist: config.RECIPIENT_ALLOWLIST }, { campaignId: params.campaignId, owner: req.user!, ip: req.ip ?? null, ...body })
        .catch((err: unknown) => {
          logRateLimit(req, err);
          logImageBlocker(req, params.campaignId, err);
          if (err instanceof AppError) busy(err.extra?.failed as TestSendResult['failed'] | undefined);
          throw err;
        });
      busy(result.failed);
      metric(req, 'test_sent');
      res.json(result);
    },
  });
}
