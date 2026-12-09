import { Button, Field, MessageBar, MessageBarBody, makeStyles, tokens, typographyStyles } from '@fluentui/react-components';
import { ArrowRight16Regular, ArrowRight20Regular, DocumentEdit20Regular, Home20Regular } from '@fluentui/react-icons';
import { useEffect, useId, type ReactNode } from 'react';
import type { StringKey } from '../i18n/strings';
import type { CaseId, CoreCaseId, Outcome, T } from '../content/types';
import { cases, vocab } from '../content';
import { formatDate, useLang } from '../i18n/i18n';
import { DPS_TODAY, GP_TODAY, laterOf } from '../engine/clock';
import { referralCriteria } from '../engine/criteria';
import { gpHeld, type CaseStatus } from '../engine/flow';
import { navigate } from '../router/router';
import type { DpsWork, GpWork } from '../state/types';
import { useWork } from '../state/work';
import { ChoiceGroup } from '../patterns/ChoiceGroup';
import { DesignNote, GuideImage, NextMark, ProvenanceChip, GrowingTextarea, SheenButton, StartButton } from '../patterns/basics';
import { atlasDawn } from '../theme/constants';
import { Silent, useAtlasAnnounce } from '../patterns/announce';
import { Rows } from '../patterns/clinical';
import { Actions, Body, Card, Lead, MetaChips, Muted } from '../patterns/layout';
import { UncertaintyBand } from '../patterns/UncertaintyBand';
import { positionKey } from '../engine/placement';
import { Responsibility } from './AtlasPanelGp';
import { OtherSideButton } from './CaseChrome';
import { CaseTitle } from './CaseTitle';
import { receivedReferral } from './dpsParts';
import { atlasLine, draftSections } from './ReferralEditor';
import { ScenarioLine } from './Scenario';
import { useCaseStatus } from './useCaseStatus';
import { CaseEndPrompt } from '../study/CaseEndPrompt';
import { useFormHostOptional } from '../study/formHost';

const isCore = (c: CaseId): c is CoreCaseId => c === 'kari' || c === 'erlend' || c === 'astrid' || c === 'torbjorn';

const useStyles = makeStyles({
  h2: { ...typographyStyles.subtitle1, margin: 0 },
  // A page in a case's flow: the patient banner, then the page's cards, as in the case views. The last card reaches
  // down to the footer when the page is shorter than the window (ATLAS 3.3: no empty band under a short page).
  flow: { flexGrow: 1, display: 'flex', flexDirection: 'column', gap: '8px', paddingBlockStart: '8px', minWidth: 0, '& > :last-child': { flexGrow: 1 } },
  // The briefing's task: the study speaking before the work, so a guide card (Meridian, two registers): the dawn with the
  // artwork on the right, the task on white at the left, and the case's one sheen start.
  brief: {
    position: 'relative',
    isolation: 'isolate',
    overflow: 'hidden',
    background: atlasDawn,
    borderRadius: tokens.borderRadiusLarge,
    boxShadow: tokens.shadow2,
    paddingInline: 'clamp(16px, 3vw, 40px)',
    paddingBlock: 'clamp(20px, 3vw, 36px)',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalL,
    minWidth: 0,
    boxSizing: 'border-box',
    '& [data-muted]': { color: tokens.colorNeutralForeground2 },
    '@media (forced-colors: active)': { background: 'Canvas', border: '1px solid CanvasText' },
    '@media print': { background: '#FFFFFF', boxShadow: 'none' },
  },
  briefText: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM, maxWidth: '680px', minWidth: 0 },
  // The summary's band and table keep a readable width inside a wide card.
  report: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL, maxWidth: '760px', minWidth: 0 },
  // Anything that shows the band sits on solid white, in a box of its own (Meridian band rule).
  bandBox: {
    backgroundColor: tokens.colorNeutralBackground1,
    borderRadius: tokens.borderRadiusLarge,
    paddingInline: tokens.spacingHorizontalL,
    paddingBlock: tokens.spacingVerticalM,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
  },
  reason: { ...typographyStyles.caption1, color: tokens.colorNeutralForeground3, margin: 0 },
  status: { ...typographyStyles.body1Strong, margin: 0 },
  purpose: {
    ...typographyStyles.body1,
    margin: 0,
    paddingInline: tokens.spacingHorizontalM,
    paddingBlock: tokens.spacingVerticalS,
    borderRadius: tokens.borderRadiusMedium,
    border: `1px dashed ${tokens.colorBrandStroke2}`,
    backgroundColor: tokens.colorBrandBackground2,
  },
});

/**
 * A page in a case's flow (briefing, sent, plan, summary): the same case header as the case views, with the path from
 * the overview, then the page's own cards (ATLAS 3.2: one case header). As in the case views, the h1 names what the page
 * is: the patient on the briefing, as on the record; the document on the others, with the patient under it, as on the
 * referral and the dialog.
 */
function CaseFlow({ caseId, view, heading, sub, children }: { caseId: CaseId; view: string; heading?: string; sub?: ReactNode; children: ReactNode }) {
  const cls = useStyles();
  const { s } = useLang();
  const work = useWork();
  const c = cases[caseId];
  return (
    <div className={cls.flow}>
      <CaseTitle
        caseId={caseId}
        crumbs={[{ label: work.viewer === 'gp' ? s('navTimeliste') : s('navQueue'), to: work.listPath }, { label: view }]}
        docTitle={view}
        heading={heading}
        sub={sub ?? (heading ? s('patientAge', { name: c.patient.name, age: c.patient.age }) : undefined)}
      />
      {children}
    </div>
  );
}

/* ---------- Briefing ---------- */

export function BriefingPage({ caseId }: { caseId: CaseId }) {
  const cls = useStyles();
  const { s, t } = useLang();
  const work = useWork();
  const c = cases[caseId];
  const b = work.viewer === 'gp' ? c.gp.briefing : c.dps?.briefing;
  if (!b) return null;
  const index = ({ kari: 1, erlend: 2, astrid: 3, torbjorn: 4 } as Partial<Record<CaseId, number>>)[caseId];
  // Four cases for both roles since 3.9.5 (ruling B-21).
  const total = 4;
  const role = work.viewer === 'gp' ? s('roleGp') : s('roleDps');
  const where = index ? `${s('caseOf', { n: index, total })} · ${role}` : `${s('extraCase')} · ${role}`;
  const startLabel = work.mode === 'study' && work.phase(caseId) !== 'briefing' ? s('continueCase') : s('startCase');
  return (
    <CaseFlow caseId={caseId} view={s('about')} sub={where}>
      <section className={cls.brief} aria-label={s('briefingTask')} data-guide-card="">
        <GuideImage variant="brief" />
        <OtherSideButton caseId={caseId} view="orientering" />
        <div className={cls.briefText}>
          <ScenarioLine caseId={caseId} role={work.viewer} />
          <Lead>{t(b.task)}</Lead>
          {/* 3.9 (D-3, F185): said once at the start, so the participant knows the questions come at the end. */}
          {work.mode === 'study' && isCore(caseId) && <Muted>{s('caseStartNote')}</Muted>}
          <MetaChips time={t(b.time)} fictional={s('fictionalPatient')} />
        </div>
        <Actions>
          <NextMark on={work.mode === 'study'}>
            <SheenButton icon={<ArrowRight20Regular />} iconPosition="after" onClick={() => work.startCase(caseId)}>
              {startLabel}
            </SheenButton>
          </NextMark>
        </Actions>
      </section>
      <Card aria-label={s('about')}>
        <h2 className={cls.h2}>{s('about')}</h2>
        <Rows rows={b.rows.map((r) => ({ label: t(r.label), value: t(r.value) }))} />
      </Card>
    </CaseFlow>
  );
}

/* ---------- Sendt ---------- */

export function SentPage({ caseId }: { caseId: CaseId }) {
  const { s, lang } = useLang();
  const work = useWork();
  const status = useCaseStatus(caseId);
  const gp = work.gp(caseId);
  const dps = work.dps(caseId);
  let title: string;
  let body: string;
  let date: string;
  if (work.viewer === 'gp') {
    if (caseId === 'astrid' && gp.secondReferral !== 'sent') {
      title = s('sentTitleQuestion');
      body = s('sentBodyQuestion');
      date = gp.messages.find((m) => m.kind === 'question')?.date ?? GP_TODAY;
    } else if (gp.secondReferral === 'sent') {
      // The new referral after «Henvis på nytt»: no ATLAS panel goes with it, and no reply follows (Astrid; Kari and Erlend
      // in review after a played return, r9F-01).
      title = s('sentTitleGp');
      body = work.mode === 'review' ? s('sentBodyGpSecondReview') : s('sentBodyGpSecond');
      date = gp.secondReferralDate ?? laterOf(GP_TODAY, ...status.thread.messages.map((m) => m.date));
    } else {
      title = s('sentTitleGp');
      body = atlasLine(gp, s);
      date = gp.referralDate ?? GP_TODAY;
    }
  } else if (caseId === 'astrid') {
    title = s('sentTitleAnswer');
    body = s('sentBodyAnswer');
    date = dps.sentDate ?? DPS_TODAY;
  } else {
    title = s('sentTitleDps');
    // What the GP sees depends on the outcome: a request has a question, a grant only the outcome.
    body = dps.outcome === 'info' ? s('sentBodyDpsInfo') : dps.outcome === 'rett' || dps.outcome === 'samtale' ? s('sentBodyDpsRett') : s('sentBodyDps');
    date = dps.sentDate ?? DPS_TODAY;
  }
  const held = work.held(caseId);
  // While the form is held: a reply is promised only where one will come.
  const noReply =
    (work.viewer === 'dps' && (dps.outcome === 'rett' || caseId === 'astrid')) || (work.viewer === 'gp' && caseId === 'torbjorn');
  // The reply is named by who sends it (3.8, F112).
  const heldLine = noReply ? s('heldNoReply') : work.viewer === 'dps' ? s('heldReplyDps') : s('heldReply');
  return (
    <CaseFlow caseId={caseId} view={s('sentLabel')} heading={title}>
      <Card>
        <OtherSideButton caseId={caseId} view="sendt" />
        <Muted>{s('sentOn', { date: formatDate(date, lang) })}</Muted>
        <Lead>{body}</Lead>
        {held ? (
          // What waits for the form, as a notice under the title (G-16); said by the form panel, not again here.
          <Silent>
            <MessageBar intent="info" layout="multiline">
              <MessageBarBody>
                {heldLine}
              </MessageBarBody>
            </MessageBar>
          </Silent>
        ) : (
          <Actions>
            <StartButton
              icon={<ArrowRight20Regular />}
              iconPosition="after"
              onClick={() =>
                status.next === 'oppsummering' ? work.toSummary(caseId) : navigate(work.casePath(caseId, status.next === 'sendt' ? 'dialog' : status.next))
              }
            >
              {s('continue')}
            </StartButton>
          </Actions>
        )}
        <DesignNote id="sendt" show={work.notes} />
      </Card>
    </CaseFlow>
  );
}

/* ---------- Din plan ---------- */

export function PlanPanel({ caseId, status, titled }: { caseId: CaseId; status: CaseStatus; /** The page's h1 already says «Din plan». */ titled?: boolean }) {
  const cls = useStyles();
  const { s } = useLang();
  const work = useWork();
  const gp = work.gp(caseId);
  const reasonId = useId();
  const announce = useAtlasAnnounce();
  if (!status.planKind) return null;
  const planLine = s('planSavedAs', { v: gp.plan === 'henvisPaNytt' ? s('planReferAgain') : s('planFollowUp') });
  // Once the new referral is written, the plan is what happened; it no longer changes (R2GP-01).
  const lockedBySecond = !!gp.secondReferral;
  const locked = lockedBySecond || (work.mode === 'study' && (work.phase(caseId) === 'debrief' || work.phase(caseId) === 'done'));
  // 3.9.4 (pilot 3, B1): where only one plan is possible, it is already chosen. The single option looked like a plain
  // card, «Lagre plan» stayed grey, and nothing on the page led on.
  const plan = gp.plan ?? (status.planKind === 'gpOnly' ? ('folgOpp' as const) : undefined);
  const choices =
    status.planKind === 'both'
      ? [
          { value: 'folgOpp' as const, label: s('planFollowUp'), icon: <Home20Regular /> },
          { value: 'henvisPaNytt' as const, label: s('planReferAgain'), icon: <DocumentEdit20Regular /> },
        ]
      : [{ value: 'folgOpp' as const, label: s('planFollowUp'), icon: <Home20Regular /> }];
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }} aria-label={s('planTitle')} data-section="plan">
      {status.planKind === 'gpOnly' && <Body>{s('planGpOnly')}</Body>}
      {locked && (
        <Silent>
          <MessageBar intent="info">
            <MessageBarBody>{lockedBySecond ? s('lockedPlanSecond') : s('lockedPlan')}</MessageBarBody>
          </MessageBar>
        </Silent>
      )}
      <ChoiceGroup<'folgOpp' | 'henvisPaNytt'>
        legend={s('planTitle')}
        hideLegend={titled}
        chip={<ProvenanceChip source="own" />}
        value={plan}
        disabled={locked}
        onChange={(v) => work.updateGp(caseId, { plan: v, planSaved: false })}
        choices={choices}
      />
      <Field label={s('planReason')}>
        <GrowingTextarea value={gp.planReason} rows={2} disabled={locked} onChange={(_, d) => work.updateGp(caseId, { planReason: d.value })} />
      </Field>
      {lockedBySecond && (
        <Actions>
          <Button appearance="primary" icon={<ArrowRight16Regular />} iconPosition="after" onClick={() => work.toSummary(caseId)}>
            {s('toSummary')}
          </Button>
        </Actions>
      )}
      {!locked && (
        <Actions>
          <NextMark on={!!plan && !gp.planSaved}>
            <Button
              appearance={plan && !gp.planSaved ? 'primary' : 'secondary'}
              disabledFocusable={!plan || gp.planSaved === true}
              aria-describedby={!plan ? reasonId : undefined}
              onClick={() => {
                if (!plan) return;
                work.updateGp(caseId, { plan, planSaved: true });
                announce(s('planSavedAs', { v: plan === 'henvisPaNytt' ? s('planReferAgain') : s('planFollowUp') }));
              }}
            >
              {s('planSave')}
            </Button>
          </NextMark>
          {gp.planSaved && gp.plan === 'henvisPaNytt' && !gp.secondReferral && (
            <Button appearance="primary" icon={<ArrowRight16Regular />} iconPosition="after" onClick={() => navigate(work.casePath(caseId, 'henvisning'))}>
              {s('writeNewReferral')}
            </Button>
          )}
          {gp.planSaved && gp.plan === 'folgOpp' && (
            <NextMark on>
              <Button appearance="primary" icon={<ArrowRight16Regular />} iconPosition="after" onClick={() => work.toSummary(caseId)}>
                {s('toSummary')}
              </Button>
            </NextMark>
          )}
        </Actions>
      )}
      {!plan && !locked && (
        <p className={cls.reason} id={reasonId} data-muted="">
          {s('planSaveReason')}
        </p>
      )}
      {gp.planSaved && <p className={cls.status}>{planLine}</p>}
      <Responsibility />
      <DesignNote id="plan" show={work.notes} />
    </section>
  );
}

export function PlanPage({ caseId }: { caseId: CaseId }) {
  const { s } = useLang();
  const status = useCaseStatus(caseId);
  return (
    <CaseFlow caseId={caseId} view={s('planTitle')} heading={s('planTitle')}>
      <Card>
        <OtherSideButton caseId={caseId} view="plan" />
        <div style={{ maxWidth: 720 }}>
          <PlanPanel caseId={caseId} status={status} titled />
        </div>
      </Card>
    </CaseFlow>
  );
}

/* ---------- Oppsummering ---------- */

function lower(x: string): string {
  return x ? x.charAt(0).toLowerCase() + x.slice(1) : x;
}

function outcomeWords(o: Outcome, t: (x: T) => string): string {
  return lower(t(vocab.outcomes[o].label));
}

/** The words that fill {{beslutning}}, {{trygghet}} and {{utfall}}. */
export function debriefWords(
  caseId: CaseId,
  viewer: 'gp' | 'dps',
  status: CaseStatus,
  gp: GpWork,
  dps: DpsWork,
  received: { confidence?: string; gpPlaced?: boolean } | null,
  t: (x: T) => string,
  S: (k: StringKey, v?: Record<string, string | number>) => string,
) {
  const dpsMessages = status.thread.messages.filter((m) => m.from === 'dps' && (m.outcome === 'info' || m.outcome === 'samtale' || m.outcome === 'rett' || m.outcome === 'retur'));
  const chain = dpsMessages.map((m) => outcomeWords(m.outcome as Outcome, t));
  const words = chain.length === 0 ? '' : chain.length === 1 ? chain[0] : S('dbThen', { a: chain[0], b: chain[chain.length - 1] });
  // Review mode: an outcome nobody played is an example reply, and the summary says so (r6F-02).
  const outcomeChain = words && dpsMessages.some((m) => m.example) ? `${words} (${S('dbExample')})` : words;
  const planWords = () => {
    if (!gp.planSaved || !gp.plan) return S('dbNoPlan');
    if (gp.plan === 'folgOpp') return S('dbPlanFollow');
    if (gp.secondReferral === 'sent') return S('dbPlanReferSent');
    if (gp.secondReferral === 'draft') return S('dbPlanReferDraft');
    return S('dbPlanRefer');
  };
  if (viewer === 'gp') {
    let beslutning: string;
    if (caseId === 'astrid') beslutning = gp.messages.some((m) => m.kind === 'question') ? S('dbAsked') : gp.skippedMessage ? S('dbNotAsked') : S('dbNone');
    else if (caseId === 'erlend') beslutning = gp.referral === 'sent' ? S('dbSent') : gp.referral === 'draft' ? S('dbDraft') : S('dbNone');
    else if (gp.referral === 'sent') beslutning = S('dbReferSent');
    else if (gp.referral === 'draft') beslutning = S('dbReferDraft');
    else if (gp.decisionSaved && gp.decision === 'behold') beslutning = S('dbHold');
    // «Henvis» is saved before the referral is written (r9F-04).
    else if (gp.decisionSaved && gp.decision === 'henvis') beslutning = S('dbReferNotSent');
    else beslutning = S('dbNone');
    const trygghet = gp.confidence ? lower(t(vocab.confidence[gp.confidence])) : S('dbNotChosen');
    const plassering =
      gp.placement === undefined ? S('dbNotPlaced') : gp.placementFirst !== undefined && gp.placementFirst !== gp.placement ? S('dbPlacedMoved') : S('dbPlacedFirst');
    // «Utfall» in the lead carries DPS's assessment and the GP's plan; the rows give each its own line, so the GP's act is
    // never read as DPS's (r10F-05).
    let vurdering: string;
    let plan = '';
    if (caseId === 'astrid') vurdering = planWords();
    else if (gpHeld(caseId, gp)) vurdering = S('dbNoReferral');
    // Nothing sent yet is not «venter på svar» (r8F-06).
    else if (gp.referral !== 'sent') vurdering = S('dbNoReferralYet');
    else if (!outcomeChain) vurdering = S('dbAwaiting');
    else {
      vurdering = outcomeChain;
      if (status.planKind === 'both') plan = planWords();
    }
    const utfall = plan ? `${vurdering}; ${plan}` : vurdering;
    return { beslutning, trygghet, utfall, vurdering, plan, plassering, svar: '' };
  }
  const own: string[] = [];
  if (dps.sent && dps.outcome) own.push(outcomeWords(dps.outcome, t));
  if (dps.finalSent && dps.finalOutcome) own.push(outcomeWords(dps.finalOutcome, t));
  // Astrid: when the GP side was played without a question, there was nothing to answer (r6F-02).
  // A question DPS has neither answered nor chosen not to answer is still pending, not «ble stående» (r8F-02).
  const astridUtfall = status.thread.gpSkipped
    ? S('dbNoQuestion')
    : dps.answerSent
      ? S('dbAnswered')
      : dps.answerSkipped
        ? S('dbNotAnswered')
        : S('dbNotYetAnswered');
  const utfall = caseId === 'astrid' ? astridUtfall : own.length === 0 ? S('dbNone') : own.length === 1 ? own[0] : S('dbThen', { a: own[0], b: own[1] });
  // A referral the GP side sent without placing the case carries no GP marker (review mode, r9F-05).
  const noGp = received?.gpPlaced === false;
  const plassering =
    dps.placement === undefined
      ? S('dbDpsNotPlaced')
      : dps.placementFirst !== undefined && dps.placementFirst !== dps.placement
        ? S(noGp ? 'dbDpsPlacedMovedNoGp' : 'dbDpsPlacedMoved')
        : S(noGp ? 'dbDpsPlacedFirstNoGp' : 'dbDpsPlacedFirst');
  const svar = dps.answerSent ? S('dbDpsAnsweredThread') : dps.answerSkipped ? S('dbDpsNotAnsweredThread') : S('dbDpsPendingThread');
  return { beslutning: '', trygghet: received?.confidence ?? '', utfall, vurdering: utfall, plan: '', plassering, svar };
}

function fill(text: string, vars: Record<string, string>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? '');
}

export function DebriefPage({ caseId }: { caseId: CaseId }) {
  // 3.9.8: the rest of this case's form is open in the panel.
  const formHost = useFormHostOptional();
  const restOpen = !!formHost?.visible && formHost.form?.caseId === caseId && formHost.form.stage === 'rest';
  const cls = useStyles();
  const { s, t, lang } = useLang();
  const work = useWork();
  const status = useCaseStatus(caseId);
  const c = cases[caseId];
  const gp = work.gp(caseId);
  const dps = work.dps(caseId);
  const viewer = work.viewer;
  const debrief = viewer === 'gp' ? c.debrief.gp : c.debrief.dps;
  const phase = work.phase(caseId);
  useEffect(() => {
    // Study: arriving at the summary of a finished case moves the case to its summary phase.
    if (work.mode === 'study' && phase === 'reply') work.toSummary(caseId);
  }, [work, phase, caseId]);
  if (!debrief) return null;
  const received = viewer === 'dps' && c.dps ? receivedReferral(caseId, work, t) : null;
  const words: Record<string, string> = {
    ...debriefWords(
      caseId,
      viewer,
      status,
      gp,
      dps,
      received ? { confidence: received.confidence ? lower(t(vocab.confidence[received.confidence])) : s('dbNotChosen'), gpPlaced: received.placement !== undefined } : null,
      t,
      s,
    ),
  };
  if (viewer === 'dps' && caseId === 'astrid') {
    // The question the GP side asked: the played one in review mode, otherwise the scripted one.
    const gpPlayed = work.mode === 'review' && work.played('gp', caseId);
    const playedQ = gpPlayed ? gp.messages.find((m) => m.kind === 'question') : undefined;
    const date = playedQ?.date ?? c.dps?.gpScript.question?.date;
    words.sporsmal = gpPlayed && !playedQ ? s('gpAskedNothing') : date ? s('dbGpAsked', { date: formatDate(date, lang) }) : '';
    if (gpPlayed && !playedQ) words.svar = '';
  }
  const reading = viewer === 'gp' ? c.gp.systemReading : c.dps?.systemReading;
  const own = viewer === 'gp' ? gp.placement : dps.placement;
  let other: { role: 'gp' | 'dps'; value: number } | undefined;
  if (viewer === 'gp' && status.referralSent && !gpHeld(caseId, gp) && caseId !== 'astrid') {
    const dpsValue = work.mode === 'review' && work.played('dps', caseId) ? dps.placement : c.gp.dpsScript.placement;
    if (dpsValue !== undefined && !work.held(caseId)) other = { role: 'dps', value: dpsValue };
  }
  if (viewer === 'dps' && received?.placement !== undefined) other = { role: 'gp', value: received.placement };
  const showBand = !!reading && (own !== undefined || other !== undefined);
  // The caption shows only where a row rests on an example (r8F-06): on the GP side, an example in the thread; on the
  // DPS side, a GP side nobody played, or a referral the GP side kept, so that DPS reads the example one (r8F-03).
  let caption: StringKey | null = null;
  if (work.mode === 'review' && c.dps) {
    if (viewer === 'gp') caption = status.thread.messages.some((m) => m.example) ? 'dbOtherUnplayedDps' : null;
    else if (!work.played('gp', caseId)) caption = 'dbOtherUnplayedGp';
    else if (caseId !== 'astrid' && gp.referral !== 'sent') caption = 'dbGpKeptReferral';
  }
  const pos = (v: number) => s(positionKey(v));
  const mentioned =
    viewer === 'gp'
      ? caseId === 'astrid'
        ? null
        : gp.referral === 'sent'
          ? referralCriteria(draftSections(caseId, gp, t)).length
          : null
      : received?.mentioned.length ?? null;
  const rows: { label: string; value: string }[] = [];
  if (viewer === 'gp') {
    rows.push({ label: s('gpDecision'), value: capital(words.beslutning) });
    if (caseId !== 'astrid') rows.push({ label: s('gpConfidence'), value: capital(words.trygghet) });
    rows.push({ label: caseId === 'astrid' ? s('dbRowGpPlan') : s('dpsAssessment'), value: capital(words.vurdering) });
    // The thread is part of what happened: the GP's reply to DPS's request, or DPS's answer to Astrid's question
    // (r5F-04), as the thread shows it; an answer nobody played is an example reply (r6F-02).
    const thread = status.thread;
    const own = (m: { from: string; scripted?: boolean; example?: boolean }) => m.from === 'gp' && !m.scripted && !m.example;
    if (caseId === 'astrid' && thread.messages.some((m) => own(m) && m.outcome === 'question')) {
      const answer = thread.messages.find((m) => m.from === 'dps' && m.outcome === 'answer');
      if (answer) rows.push({ label: s('dbRowDpsAnswer'), value: answer.example ? `${s('dbRowAnswered')} (${s('dbExample')})` : s('dbRowAnswered') });
      else if (thread.dpsSkipped) rows.push({ label: s('dbRowDpsAnswer'), value: s('dbRowNotAnswered') });
    } else if (caseId !== 'astrid' && thread.messages.some((m) => m.from === 'dps' && m.outcome === 'info')) {
      const replied = thread.messages.some((m) => own(m) && m.outcome === 'reply');
      if (replied || thread.gpSkipped) rows.push({ label: s('dbRowGpReply'), value: replied ? s('dbRowReplied') : s('dbRowNotReplied') });
    }
    if (caseId !== 'astrid' && words.plan) rows.push({ label: s('dbRowGpPlan'), value: capital(words.plan) });
  } else if (caseId === 'astrid') {
    // V4 never had a GP confidence: the referral came before ATLAS (no row rather than «Ikke valgt»). The GP's question
    // and DPS's answer are a fact about each side, each in its own row, not a DPS assessment (r7F-02, r7A-11).
    const q = status.thread.messages.find((m) => m.from === 'gp' && m.outcome === 'question');
    const sent = q ? s('sentOn', { date: formatDate(q.date, lang) }) : '';
    rows.push({ label: s('dbRowGpQuestion'), value: !q ? s('dbRowNone') : q.example ? `${sent} (${s('dbExampleQuestion')})` : sent });
    if (q) rows.push({ label: s('dbRowAnswerToGp'), value: dps.answerSent ? s('dbRowAnswered') : dps.answerSkipped ? s('dbRowNotAnswered') : s('dbRowNotYet') });
  } else {
    // What rests on an example says so in its row: the example referral's confidence, and a choice made after the GP's
    // example reply (G-12, r10F-07).
    const exampleMark = received?.example ? ` (${s('dbExampleMark')})` : '';
    const afterExample = dps.finalSent && status.thread.messages.some((m) => m.from === 'gp' && m.example && m.outcome === 'reply');
    rows.push({ label: s('gpConfidence'), value: `${capital(words.trygghet)}${exampleMark}` });
    rows.push({ label: s('dpsAssessment'), value: `${capital(words.utfall)}${afterExample ? ` (${s('dbAfterExampleReply')})` : ''}` });
  }
  // After «Henvis på nytt» there are two referrals: each count says which it is (r10F-05, r10A-04).
  const hasSecond = viewer === 'gp' && caseId !== 'astrid' && !!gp.secondReferral;
  if (mentioned !== null) {
    rows.push({
      label: s(hasSecond ? 'dbMentionedFirst' : 'mentionedInReferral'),
      value: `${s('guideCount', { n: mentioned })}${viewer === 'dps' && received?.example ? ` (${s('dbExampleMark')})` : ''}`,
    });
    if (hasSecond && gp.secondReferral === 'sent')
      rows.push({ label: s('dbMentionedNew'), value: s('guideCount', { n: referralCriteria(draftSections(caseId, gp, t, true)).length }) });
  }
  const sentence = (
    <span>
      {own !== undefined ? s('bandOwnSentence', { pos: pos(own) }) : s('bandNotPlaced')}
      {other ? ` ${s(other.role === 'gp' ? 'bandOtherSentenceGp' : 'bandOtherSentenceDps', { pos: pos(other.value) })}` : ''}
      {reading ? ` ${s('bandSystemSentence', { pos: pos(reading.placement) })}` : ''}
    </span>
  );
  return (
    <CaseFlow
      caseId={caseId}
      view={s('debrief')}
      heading={
        // The title follows the same state as the text below it: no answer sent, no «svar» in the title (R2V-07, r4F-06);
        // «Tre plasseringer» only when all three markers are there (r5F-06).
        viewer === 'dps' && caseId === 'astrid' && !dps.answerSent
          ? status.thread.gpSkipped
            ? s('dbDpsAstridNoQuestionTitle')
            : dps.answerSkipped
              ? s('dbDpsAstridSkippedTitle')
              : s('dbDpsAstridPendingTitle')
          : viewer === 'dps' && caseId !== 'astrid' && (own === undefined || other === undefined || !reading)
            ? s('dbTitlePlacements')
            : t(debrief.title)
      }
    >
      <Card>
        <OtherSideButton caseId={caseId} view="oppsummering" />
        {/* Review mode: what rests on the other side's example is marked once, under the title (r7F-04). */}
        {caption && (
          <p className={cls.reason} data-muted="">
            {s(caption)}
          </p>
        )}
        <Lead>{fill(t(debrief.whatHappened), words)}</Lead>
        <div className={cls.report}>
          {showBand && (
            <div className={cls.bandBox}>
              <h2 className={cls.h2} style={{ marginBottom: 8 }}>
                {s('placements')}
              </h2>
              <UncertaintyBand own={own} other={other} system={reading!.placement} legend sentence={sentence} />
              {/* The system's assessment is not a verdict (3.8, F100). */}
              <p className={cls.reason} style={{ marginTop: 8 }} data-no-answer="">
                {s('summaryNoAnswer')}
              </p>
            </div>
          )}
          <div className={cls.bandBox}>
            <Rows rows={rows} />
          </div>
          {work.mode === 'review' && work.notes && (
            <p className={cls.purpose}>
              <strong>{s('casePurpose')}:</strong> {t(debrief.purpose)}
            </p>
          )}
          <DesignNote id="oppsummering" show={work.notes} />
          {/* Study: the one optional question at the end of a case (decision 4), then back to the overview (v3.1). */}
          {work.mode === 'study' && isCore(caseId) && work.phase(caseId) === 'debrief' ? (
            // 3.9 (D-3): the case is evaluated here, with the summary in front of the participant; the way on follows the send.
            <section className={cls.bandBox} data-summary-form={caseId}>
              <p className={cls.h2} style={{ margin: 0 }}>{s('summaryFormTitle')}</p>
              <Body>{s('summaryFormLead')}</Body>
              {/* 3.9.8 (B-24, walkthrough 9 Dec): once the form is open here, no second marked press beside the form's own. */}
              {restOpen ? (
                <Body data-summary-form-open="">{s('summaryFormIsOpen')}</Body>
              ) : (
                <Actions>
                  <NextMark on>
                    <SheenButton icon={<ArrowRight20Regular />} iconPosition="after" onClick={() => work.openRest?.(caseId)} data-summary-open-form="">
                      {s('summaryFormOpen')}
                    </SheenButton>
                  </NextMark>
                </Actions>
              )}
            </section>
          ) : work.mode === 'study' && isCore(caseId) ? (
            <CaseEndPrompt caseId={caseId} onContinue={() => work.finishCase(caseId)} />
          ) : (
            <Actions>
              <StartButton icon={<ArrowRight20Regular />} iconPosition="after" onClick={() => work.finishCase(caseId)}>
                {work.mode === 'study' ? s('goToNextStep') : s('backToList')}
              </StartButton>
            </Actions>
          )}
        </div>
      </Card>
    </CaseFlow>
  );
}

function capital(x: string): string {
  return x ? x.charAt(0).toUpperCase() + x.slice(1) : x;
}
