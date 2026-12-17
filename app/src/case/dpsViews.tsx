import { Badge, Button, makeStyles, tokens, typographyStyles, mergeClasses } from '@fluentui/react-components';
import { ArrowRight16Regular, CheckmarkCircle12Regular, Clock12Regular } from '@fluentui/react-icons';
import type { CaseId } from '../content/types';
import { cases, vocab } from '../content';
import { formatDate, useLang } from '../i18n/i18n';
import { navigate } from '../router/router';
import { useWork } from '../state/work';
import { DesignNote, NextMark, Panel, ProvenanceChip, RoleAvatar, StatusChip } from '../patterns/basics';
import { positionKey } from '../engine/placement';
import { InfoGuide, PlainLetter } from '../patterns/clinical';
import { Actions } from '../patterns/layout';
import { Responsibility } from './AtlasPanelGp';
import { CompactBand } from './BandSection';
import { AtlasPanelHead, CaseLayout } from './CaseLayout';
import { AtlasPlaceholder, AtlasTaskBar, CaseModeBar, OtherSideButton } from './CaseChrome';
import { CaseTitle } from './CaseTitle';
import { AtlasPanelDps, FinalChoiceSection, GpUnsureBlock, ReferralLetter, receivedReferral } from './dpsParts';
import { Composer, StructuredReturnView, ThreadView } from './Thread';
import { useCaseStatus } from './useCaseStatus';
import { afterSend } from './SentGoOn';
import { useWidth } from '../patterns/useWidth';
import { size } from '../theme/constants';

const useStyles = makeStyles({
  // The referral and what the GP was unsure about: side by side when the case column is wide (1,200 px, a big screen),
  // one under the other on a laptop (3.4.1).
  twoUp: { display: 'grid', gap: `${size.panelInset}px`, gridTemplateColumns: 'minmax(0, 1fr)', alignItems: 'stretch', minWidth: 0 },
  twoUpWide: { gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 2fr)' },
  // A line that takes focus after «Ikke spør nå» or «Ikke svar nå», where the composer was (r5F-04).
  afterSkip: {
    ':focus': { outline: 'none' },
    ':focus-visible': { outline: `2px solid ${tokens.colorStrokeFocus2}`, outlineOffset: '2px', borderRadius: tokens.borderRadiusSmall },
  },
  frist: { whiteSpace: 'nowrap' },
  // The work under ATLAS's place in the study's one panel (3.9.5): a line above it.
  sheetWork: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL, paddingBlockStart: tokens.spacingVerticalXXL, borderTop: `1px solid ${tokens.colorNeutralStroke2}` },
  stack: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  head: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  h2: { ...typographyStyles.subtitle1, margin: 0 },
  caption: { ...typographyStyles.caption1, color: tokens.colorNeutralForeground3, margin: 0 },
  ownLine: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    ...typographyStyles.body1,
    margin: 0,
    paddingInline: tokens.spacingHorizontalM,
    paddingBlock: tokens.spacingVerticalS,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground3,
  },
  question: { display: 'flex', gap: tokens.spacingHorizontalS, alignItems: 'flex-start' },
  bubble: {
    ...typographyStyles.body1,
    margin: 0,
    whiteSpace: 'pre-line',
    paddingInline: tokens.spacingHorizontalM,
    paddingBlock: tokens.spacingVerticalS,
    borderRadius: tokens.borderRadiusLarge,
    backgroundColor: tokens.colorNeutralBackground3,
  },
  answered: {
    ...typographyStyles.body1,
    margin: 0,
    whiteSpace: 'pre-line',
    paddingInline: tokens.spacingHorizontalM,
    paddingBlock: tokens.spacingVerticalS,
    borderRadius: tokens.borderRadiusLarge,
    backgroundColor: tokens.colorBrandBackground2,
  },
});

function Frist({ date }: { date: string }) {
  const cls = useStyles();
  const { s, lang } = useLang();
  return (
    // Meridian's Frist badge: Important, with a clock (G-22 keeps `calendar_ltr` for the Timeliste).
    <Badge className={cls.frist} appearance="tint" color="important" size="large" icon={<Clock12Regular />}>
      {s('deadline', { date: formatDate(date, lang) })}
    </Badge>
  );
}

/** A referral DPS has already answered shows when it was assessed, as the queue does, not a passed deadline (r4F-07). */
function Assessed({ date }: { date: string }) {
  const { s, lang } = useLang();
  return (
    <Badge appearance="tint" color="informative" size="large" icon={<CheckmarkCircle12Regular />}>
      {s('queueAssessedOn', { date: formatDate(date, lang) })}
    </Badge>
  );
}

/**
 * The GP's question to DPS about Astrid's return, as a message from a role.
 * A question written for the prototype says so: «Forhåndsskrevet melding i
 * prototypen» in the study, «Eksempelsvar» in review mode where nobody has
 * played the GP side.
 */
function QuestionFromGp({ text, date, kind }: { text: string; date: string; kind: 'played' | 'scripted' | 'example' }) {
  const cls = useStyles();
  const { s, t, lang } = useLang();
  return (
    <section aria-label={s('questionFromGp')} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className={cls.head}>
        <h2 className={cls.h2}>{s('questionFromGp')}</h2>
        <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <ProvenanceChip source="gp" />
          <span className={cls.caption}>{formatDate(date, lang)}</span>
          {kind === 'scripted' && <span className={cls.caption}>{s('scriptedNote')}</span>}
          {kind === 'example' && <StatusChip>{s('exampleBadge')}</StatusChip>}
        </span>
      </div>
      <div className={cls.question}>
        <RoleAvatar role="gp" />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
          <span className={cls.caption}>{t(vocab.roles.gp)}</span>
          <p className={cls.bubble}>{text}</p>
        </div>
      </div>
    </section>
  );
}

/** Astrid on the DPS side: the referral, the return the team sent, the GP's question, and the answer. */
function AstridDps({ without }: { without: boolean }) {
  const cls = useStyles();
  const { s, t, lang } = useLang();
  const work = useWork();
  const status = useCaseStatus('astrid');
  const d = cases.astrid.dps!;
  const dps = work.dps('astrid');
  const scriptKind = work.mode === 'review' ? 'example' : 'scripted';
  if (without) {
    const q = d.gpScript.questionPlain!;
    const receivedPlain = receivedReferral('astrid', work, t);
    return (
      <>
        {/* 3.9.6 (B-22, decision 5, C18): the referral and its consultation note side by side, as in the other cases and
            the same with and without ATLAS; ATLAS changes the return only (plain letter here, structured with ATLAS). */}
        {/* 3.9.7 (B-24): the conversation in its order, then the referral as background; the same order with ATLAS. */}
        <Panel aria-label={s('referralAndReply')}>
          <div className={cls.stack}>{d.plainLetter && <PlainLetter letter={d.plainLetter} source="dpsRecord" />}</div>
        </Panel>
        <Panel aria-label={s('questionFromGp')}>
          <QuestionFromGp text={t(q.text)} date={q.date} kind={scriptKind} />
        </Panel>
        <Panel aria-label={s('referralLetter')}>
          <ReferralLetter caseId="astrid" received={receivedPlain} letterFrame pair />
        </Panel>
      </>
    );
  }
  const received = receivedReferral('astrid', work, t);
  const scripted = d.gpScript.question!;
  // Review mode: a question the GP side played replaces the scripted one, on both sides (C2 f).
  const gpPlayed = work.mode === 'review' && work.played('gp', 'astrid');
  const playedQ = gpPlayed ? work.gp('astrid').messages.find((m) => m.kind === 'question') : undefined;
  const gpAskedNothing = gpPlayed && !playedQ && work.gp('astrid').skippedMessage === true;
  const q = playedQ ? { text: playedQ.text, date: playedQ.date } : { text: t(scripted.text), date: scripted.date };
  return (
    <>
      {/* 3.9.7 (B-24): the conversation in its order (the team's reply, the GP's question and the answer), then the referral as background. */}
      {d.returnSent && (
        <Panel aria-label={s('returnTheTeamSent')}>
          <div className={cls.stack}>
            <div className={cls.head}>
              <h2 className={cls.h2}>{s('returnTheTeamSent')}</h2>
              <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                <ProvenanceChip source="dpsRecord" />
                <span className={cls.caption}>{formatDate(d.returnSent.date, lang)}</span>
              </span>
            </div>
            <StructuredReturnView ret={d.returnSent} withOutcome />
            <DesignNote id="dps-retur" show={work.notes} />
          </div>
        </Panel>
      )}
      <Panel aria-label={s('questionFromGp')}>
        <div className={cls.stack}>
          {gpAskedNothing ? (
            <p className={cls.caption}>{s('gpAskedNothing')}</p>
          ) : (
            <QuestionFromGp text={q.text} date={q.date} kind={playedQ ? 'played' : scriptKind} />
          )}
          {gpAskedNothing ? null : dps.answerSent ? (
            <>
              <h3 style={{ ...typographyStyles.subtitle2, margin: 0 }}>{s('yourAnswer')}</h3>
              <p className={cls.answered}>{dps.answer}</p>
              <p className={cls.caption}>{s('sentOn', { date: formatDate(dps.sentDate ?? q.date, lang) })}</p>
            </>
          ) : dps.answerSkipped ? (
            <>
              <p className={mergeClasses(cls.caption, cls.afterSkip)} data-after-composer="" tabIndex={-1}>
                {s('answerSkipped')}
              </p>
              {/* 3.10 (end walk): in the study the task card holds the way on. */}
              {!work.held('astrid') && work.mode !== 'study' && (
                <Actions>
                  <Button appearance="primary" icon={<ArrowRight16Regular />} iconPosition="after" onClick={() => navigate(work.casePath('astrid', status.next))}>
                    {s('continue')}
                  </Button>
                </Actions>
              )}
            </>
          ) : (
            <Composer
              caseId="astrid"
              kind="dpsAnswer"
              thread={status.thread}
              onDone={(sent) => {
                work.ownDecision('astrid');
                // 3.10 (B-27, 9): the answer stays on this page; the head says what is next.
                if (sent) afterSend(work, 'astrid');
              }}
            />
          )}
          <Responsibility />
        </div>
      </Panel>
      {/* 3.9.6 (B-22, decision 5, C18): the same pair as without ATLAS and as in the other cases. */}
      <Panel aria-label={s('referralAsSent')}>
        <ReferralLetter caseId="astrid" received={received} pair />
      </Panel>
    </>
  );
}

/** Vurdering: the referral (a standard letter in the case-only state), and with ATLAS the GP's uncertainty and the panel. */
export function DpsAssessment({ caseId }: { caseId: CaseId }) {
  const cls = useStyles();
  const { s, t, lang } = useLang();
  const work = useWork();
  const status = useCaseStatus(caseId);
  const c = cases[caseId];
  const d = c.dps!;
  const dps = work.dps(caseId);
  const without = work.withoutAtlas(caseId);
  const received = receivedReferral(caseId, work, t);
  const [pairRef, pairWidth] = useWidth<HTMLDivElement>();
  const onSent = () => {
    work.ownDecision(caseId);
    // 3.10 (B-27, 9): the assessment stays on this page, which shows what was sent; the head says what is next.
    afterSend(work, caseId);
  };
  // 3.8: in the study, the ATLAS parts sit in the boxes under «Oppgaven din»; no side panel (Jishnu, 24 November).
  // 3.10 (B-28): Astrid too; her one ATLAS part is the guide on the referral DPS received.
  const inTask = work.mode === 'study' && !without;
  const sheet = work.mode === 'study';
  const astridGuide = (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }} aria-label={s('guideTitle')} data-section="guide">
      <h3 style={{ ...typographyStyles.subtitle2, margin: 0 }}>{s('guideTitle')}</h3>
      <InfoGuide mentioned={received.mentioned} mode="received" defaultOpen />
    </section>
  );
  const modules = inTask && caseId === 'astrid'
    ? { 3: astridGuide }
    : inTask
    ? {
        // What the GP was unsure about comes with ATLAS, so it is ATLAS's first part, in the card (review R5).
        1: <GpUnsureBlock received={received} inCard />,
        ...(d.systemReading ? { 2: <AtlasPanelDps caseId={caseId} received={received} onSent={onSent} withOutcome only="band" /> } : {}),
        3: <AtlasPanelDps caseId={caseId} received={received} onSent={onSent} withOutcome only="guide" />,
        4: <AtlasPanelDps caseId={caseId} received={received} onSent={onSent} withOutcome only="vurdering" />,
      }
    : undefined;
  const summaries = inTask && caseId === 'astrid'
    ? { 3: s('guideCount', { n: received.mentioned.length }) }
    : inTask
    ? {
        2: dps.placement !== undefined ? s(positionKey(dps.placement)) : undefined,
        3: s('guideCount', { n: received.mentioned.length }),
        4: dps.sent && dps.outcome ? t(vocab.outcomes[dps.outcome].label) : undefined,
      }
    : undefined;
  let side;
  if (without) side = work.mode === 'review' ? <AtlasPlaceholder caseId={caseId} /> : undefined;
  else if (caseId === 'astrid' && !inTask)
    side = (
      <>
        <AtlasPanelHead />
        {astridGuide}
      </>
    );
  else if (!inTask) side = <AtlasPanelDps caseId={caseId} received={received} onSent={onSent} withOutcome />;
  const compact = !without && d.systemReading ? (
    <CompactBand own={dps.placement} other={received.placement !== undefined ? { role: 'gp', value: received.placement } : undefined} reading={d.systemReading} />
  ) : undefined;
  return (
    <CaseLayout side={side} compactSummary={compact}>
      {sheet ? (
        // 3.9.5 (ruling B-21, mock L): one panel in the study: the head with its band and facts, ATLAS's place, then the
        // referral and the consultation note side by side.
        <CaseTitle
          caseId={caseId}
          docTitle={s('assessmentTitle')}
          crumbs={[{ label: s('navQueue'), to: work.listPath }, { label: s('referralOn', { date: formatDate(d.referral.received, lang) }) }]}
          sub={s('fromReferringGp', { date: formatDate(d.referral.received, lang) })}
          side={d.returnSent ? <Assessed date={d.returnSent.date} /> : <Frist date={d.referral.deadline} />}
          intro
        >
          <CaseModeBar caseId={caseId} />
          <AtlasTaskBar caseId={caseId} modules={modules} summaries={summaries} />
          {caseId !== 'astrid' && (
            <div className={cls.sheetWork}>
              {d.ownRecordLine && (
                <p className={cls.ownLine}>
                  <ProvenanceChip source="dpsRecord" />
                  {t(d.ownRecordLine)}
                </p>
              )}
              <ReferralLetter caseId={caseId} received={received} letterFrame={without} pair />
            </div>
          )}
        </CaseTitle>
      ) : (
        <>
          <CaseTitle
            caseId={caseId}
            docTitle={s('assessmentTitle')}
            crumbs={[{ label: s('navQueue'), to: work.listPath }, { label: s('referralOn', { date: formatDate(d.referral.received, lang) }) }]}
            sub={s('fromReferringGp', { date: formatDate(d.referral.received, lang) })}
            side={d.returnSent ? <Assessed date={d.returnSent.date} /> : <Frist date={d.referral.deadline} />}
          />
          {/* Notices sit under the title (G-16). */}
          <CaseModeBar caseId={caseId} />
          <AtlasTaskBar caseId={caseId} modules={modules} summaries={summaries} />
        </>
      )}
      {caseId === 'astrid' ? (
        <AstridDps without={without} />
      ) : (
        <>
          {!sheet && d.ownRecordLine && (
            <p className={cls.ownLine}>
              <ProvenanceChip source="dpsRecord" />
              {t(d.ownRecordLine)}
            </p>
          )}
          {!sheet && (
            <div ref={pairRef} className={mergeClasses(cls.twoUp, !without && !inTask && pairWidth >= 1200 && cls.twoUpWide)} data-two-up={!without && !inTask && pairWidth >= 1200 ? '' : undefined}>
              <Panel aria-label={s('referralAsSent')}>
                <div className={cls.stack}>
                  <h2 className={cls.h2}>{without ? s('referralLetter') : s('referralAsSent')}</h2>
                  <ReferralLetter caseId={caseId} received={received} letterFrame={without} />
                </div>
              </Panel>
              {!without && !inTask && <GpUnsureBlock received={received} />}
            </div>
          )}
          {dps.sent && !work.held(caseId) && !inTask && (
            <Actions>
              {/* 3.10 (end walk): in the study the task card holds the marked way on; this one stays for those at the foot. */}
              <NextMark on={work.mode === 'study' && !inTask}>
                <Button appearance="primary" size="large" icon={<ArrowRight16Regular />} iconPosition="after" onClick={() => navigate(work.casePath(caseId, status.next === 'vurdering' ? 'dialog' : status.next))}>
                  {s('continue')}
                </Button>
              </NextMark>
            </Actions>
          )}
        </>
      )}
    </CaseLayout>
  );
}

/** Dialog med fastlegen: the thread, the final choice after a request, and the way on. */
export function DpsDialog({ caseId }: { caseId: CaseId }) {
  const { s } = useLang();
  const work = useWork();
  const status = useCaseStatus(caseId);
  const c = cases[caseId];
  return (
    <CaseLayout>
      <CaseTitle
        caseId={caseId}
        docTitle={s('dialogWithGp')}
        heading={s('dialogWithGp')}
        crumbs={[{ label: s('navQueue'), to: work.listPath }, { label: s('dialogWithGp') }]}
        sub={s('patientAge', { name: c.patient.name, age: c.patient.age })}
      />
      <OtherSideButton caseId={caseId} view="dialog" />
      <Panel aria-label={s('dialogWithGp')}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* What to do here, before the thread (3.8, F82). */}
          {status.thread.awaiting === 'dpsFinal' && (
            <p style={{ margin: 0 }} data-dialog-lead="">
              {s('dialogFinalLead')}
            </p>
          )}
          {/* The GP's «Ikke svar nå» or «Ikke spør nå» is a divider in the thread, where it happened (r6F-04, r7F-02, r7A-08). */}
          <ThreadView thread={status.thread} />
          {status.thread.awaiting === 'dpsFinal' && <FinalChoiceSection caseId={caseId} thread={status.thread} />}
          {status.thread.awaiting === 'dpsAnswer' && (
            <Composer caseId={caseId} kind="dpsAnswer" thread={status.thread} onDone={() => work.ownDecision(caseId)} />
          )}
          {status.complete && (
            <Actions>
              <NextMark on={work.mode === 'study'}>
                <Button appearance="primary" icon={<ArrowRight16Regular />} iconPosition="after" onClick={() => work.toSummary(caseId)}>
                  {s('toSummary')}
                </Button>
              </NextMark>
            </Actions>
          )}
        </div>
      </Panel>
    </CaseLayout>
  );
}
