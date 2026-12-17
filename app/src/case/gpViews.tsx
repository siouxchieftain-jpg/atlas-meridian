import { Button, Divider, Tab, TabList, makeStyles, tokens, typographyStyles, mergeClasses } from '@fluentui/react-components';
import { ArrowRight16Regular } from '@fluentui/react-icons';
import { useState } from 'react';
import type { CaseId } from '../content/types';
import { cases, vocab } from '../content';
import { formatDate, useLang } from '../i18n/i18n';
import { mentionedCriteria, referralCriteria } from '../engine/criteria';
import { positionKey } from '../engine/placement';
import { navigate } from '../router/router';
import { readingHeld, useWork } from '../state/work';
import { DesignNote, NextMark, Panel, ProvenanceChip } from '../patterns/basics';
import { InfoGuide, PlainLetter } from '../patterns/clinical';
import { Actions, Body } from '../patterns/layout';
import { AtlasPanelGp, AtlasPartGp, Responsibility } from './AtlasPanelGp';
import { CompactBand } from './BandSection';
import { AtlasPanelHead, CaseLayout } from './CaseLayout';
import { AtlasPlaceholder, AtlasTaskBar, CaseModeBar, OtherSideButton } from './CaseChrome';
import { CaseTitle } from './CaseTitle';
import { PlanPanel } from './pages';
import { RecordColumn, RecordWorkspace } from './record';
import { ReferralEditor, draftSections } from './ReferralEditor';
import { Composer, StructuredReturnView, ThreadView } from './Thread';
import { useCaseStatus } from './useCaseStatus';
import { afterSend } from './SentGoOn';

const useStyles = makeStyles({
  // A line that takes focus after «Ikke spør nå» or «Ikke svar nå», where the composer was (r5F-04).
  afterSkip: {
    ':focus': { outline: 'none' },
    ':focus-visible': { outline: `2px solid ${tokens.colorStrokeFocus2}`, outlineOffset: '2px', borderRadius: tokens.borderRadiusSmall },
  },
  h2: { ...typographyStyles.subtitle1, margin: 0 },
  head: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  caption: { ...typographyStyles.caption1, color: tokens.colorNeutralForeground3, margin: 0 },
  stack: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  asked: {
    ...typographyStyles.body1,
    margin: 0,
    paddingInline: tokens.spacingHorizontalM,
    paddingBlock: tokens.spacingVerticalS,
    borderRadius: tokens.borderRadiusLarge,
    backgroundColor: tokens.colorBrandBackground2,
    whiteSpace: 'pre-line',
  },
  subtle: { ...typographyStyles.body1, margin: 0, color: tokens.colorNeutralForeground2 },
  // 3.10 (B-27, 4): the referral and, beside it, the note and record to copy from; one under the other when narrow.
  writeRow: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'flex-start' },
  // 3.10.8 (live test 17 Dec, L9): the referral and the record share the width, about three to two, with no empty field.
  writeMain: { flexGrow: 3, flexShrink: 1, flexBasis: '540px', minWidth: 0 },
  writeAside: {
    flexGrow: 2,
    flexShrink: 1,
    flexBasis: '360px',
    maxWidth: '760px',
    minWidth: 0,
    position: 'sticky',
    top: 'calc(var(--atlas-header-h, 48px) + 8px)',
    maxHeight: 'calc(100vh - var(--atlas-header-h, 48px) - 16px)',
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    // Check 32: under the referral (narrow), no own scroll box.
    '@media (max-width: 1279px)': { position: 'static', maxHeight: 'none', overflowY: 'visible' },
  },
});

function visitLine(caseId: CaseId, t: (x: { nb: string; en: string }) => string): string {
  const c = cases[caseId].gp;
  return `${t(c.timeliste.visit)} · ${c.timeliste.time}`;
}

/** B-26: the profile with the self-report in one column, Notat, Legemidler and Historikk in the other. */
function Workspace({ caseId }: { caseId: CaseId }) {
  const work = useWork();
  const c = cases[caseId];
  return (
    <RecordWorkspace
      content={c}
      profileAfter={
        <>
          <DesignNote id="profil" show={work.notes} />
          {/* Check 31: the self-report's note goes with the self-report, now in the profile's column. */}
          <DesignNote id="selvrapport" show={work.notes} />
        </>
      }
    />
  );
}

/** Astrid, ATLAS view: the structured return, and room for a question to DPS. */
function AstridReturn() {
  const cls = useStyles();
  const { s, lang } = useLang();
  const work = useWork();
  const status = useCaseStatus('astrid');
  const gp = work.gp('astrid');
  const ret = cases.astrid.gp.dpsScript.return!;
  const question = gp.messages.find((m) => m.kind === 'question');
  return (
    <Panel aria-label={s('readReturn')}>
      <div className={cls.stack}>
        <div className={cls.head}>
          <h2 className={cls.h2}>{s('readReturn')}</h2>
          <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
            <ProvenanceChip source="dps" />
            <span className={cls.caption}>{formatDate(ret.date, lang)}</span>
          </span>
        </div>
        {/* The outcome with its word and icon, as in the thread (B1, RV-09). */}
        <StructuredReturnView ret={ret} withOutcome />
        <DesignNote id="retur" show={work.notes} />
        <Divider />
        {question ? (
          <>
            <h3 style={{ ...typographyStyles.subtitle2, margin: 0 }}>{s('yourQuestion')}</h3>
            <p className={cls.asked}>{question.text}</p>
            <p className={cls.caption}>{s('sentOn', { date: formatDate(question.date, lang) })}</p>
          </>
        ) : gp.skippedMessage ? (
          <p className={mergeClasses(cls.subtle, cls.afterSkip)} data-after-composer="" tabIndex={-1}>
            {s('questionSkipped')}
          </p>
        ) : (
          <Composer
            caseId="astrid"
            kind="gpQuestion"
            thread={status.thread}
            onDone={(sent) => {
              work.ownDecision('astrid');
              // 3.10 (B-27, 9): the question stays on this page, which says it was sent; the head says what is next.
              if (sent) afterSend(work, 'astrid');
            }}
          />
        )}
        {/* 3.10 (end walk): in the study the task card holds the way on. */}
        {(question || gp.skippedMessage) && !work.held('astrid') && work.mode !== 'study' && (
          <Actions>
            <Button appearance="primary" icon={<ArrowRight16Regular />} iconPosition="after" onClick={() => navigate(work.casePath('astrid', status.next))}>
              {s('continue')}
            </Button>
          </Actions>
        )}
      </div>
    </Panel>
  );
}

/** Astrid's ATLAS panel: what the first referral mentioned, as Informasjonsguiden reads it. */
function AstridSide() {
  return (
    <>
      <AtlasPanelHead />
      <AstridGuide />
      <Responsibility />
    </>
  );
}

/** Astrid's guide: the GP's own first referral against the priority guideline. In the study it is the one ATLAS part in
 * the boxes under «Oppgaven din», where the other cases show ATLAS (3.10, B-28); in review mode it stays in the panel. */
function AstridGuide() {
  const cls = useStyles();
  const { s, t, lang } = useLang();
  const first = cases.astrid.gp.firstReferral!;
  const sections = Object.fromEntries(vocab.sectionOrder.map((sec) => [sec, t(first.sections[sec])]));
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }} aria-label={s('guideTitle')} data-section="guide">
      <h3 style={{ ...typographyStyles.subtitle2, margin: 0 }}>{s('guideTitle')}</h3>
      <p className={cls.caption}>{s('firstReferralGuide', { date: formatDate(first.sent, lang) })}</p>
      {/* The GP's own first referral: read as it was when «du» sent it, not as DPS received it (r6F-06). */}
      <InfoGuide mentioned={referralCriteria(sections)} mode="sent" defaultOpen />
    </section>
  );
}

/** The new referral: Informasjonsguiden reads the draft as it is written, and once it is sent, as it was sent (r10F-04). */
function SecondDraftSide({ caseId }: { caseId: CaseId }) {
  const { s, t } = useLang();
  const work = useWork();
  const gp = work.gp(caseId);
  return (
    <>
      <AtlasPanelHead />
      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }} aria-label={s('guideTitle')} data-section="guide">
        <h3 style={{ ...typographyStyles.subtitle2, margin: 0 }}>{s('guideTitle')}</h3>
        <InfoGuide mentioned={referralCriteria(draftSections(caseId, gp, t, true))} mode={gp.secondReferral === 'sent' ? 'sent' : 'draft'} defaultOpen={caseId === 'astrid'} onDetail={caseId !== 'astrid' && work.mode === 'study' && !work.sandbox && work.phase(caseId) === 'atlas' ? () => work.updateGp(caseId, { guideDetail: true }) : undefined} />
      </section>
    </>
  );
}

/** 3.8: the GP's ATLAS parts for the boxes under «Oppgaven din», and what each says once done. */
function useGpTaskParts(caseId: CaseId, variant: 'consult' | 'referral', on: boolean) {
  const { s, t } = useLang();
  const work = useWork();
  const c = cases[caseId];
  const gp = work.gp(caseId);
  if (!on) return { modules: undefined, summaries: undefined };
  // 3.10 (B-28): Astrid's one ATLAS part, her first referral against the guideline, sits in the boxes like the others'.
  if (caseId === 'astrid') return { modules: { 3: <AstridGuide /> }, summaries: { 3: s('guideCount', { n: referralCriteria(Object.fromEntries(vocab.sectionOrder.map((sec) => [sec, t(cases.astrid.gp.firstReferral!.sections[sec])]))).length }) } };
  const withDecision = variant === 'consult' && caseId !== 'erlend';
  const mentioned =
    variant === 'referral' ? referralCriteria(draftSections(caseId, gp, (x) => t(x))) : mentionedCriteria(t(c.gp.note.text));
  const modules = {
    1: <AtlasPartGp caseId={caseId} part="band" variant={variant} />,
    2: <AtlasPartGp caseId={caseId} part="tags" variant={variant} />,
    3: <AtlasPartGp caseId={caseId} part="guide" variant={variant} />,
    4: <AtlasPartGp caseId={caseId} part="confidence" variant={variant} />,
    ...(withDecision ? { 5: <AtlasPartGp caseId={caseId} part="decision" /> } : {}),
  };
  const summaries = {
    1: gp.placement !== undefined ? s(positionKey(gp.placement)) : undefined,
    2: gp.tags.length ? gp.tags.map((x) => t(vocab.tags[x].label)).join(', ') : gp.description?.trim() ? s('summaryOwnWords') : undefined,
    3: s('guideCount', { n: mentioned.length }),
    4: gp.confidence ? t(vocab.confidence[gp.confidence]) : undefined,
    5: gp.decisionSaved && gp.decision ? (gp.decision === 'behold' ? s('decisionHold') : s('decisionRefer')) : undefined,
  };
  return { modules, summaries };
}

/** Konsultasjon: the workspace, with the ATLAS panel or its placeholder. */
export function GpConsultation({ caseId }: { caseId: CaseId }) {
  const { s, t } = useLang();
  const work = useWork();
  const c = cases[caseId];
  const gp = work.gp(caseId);
  const without = work.withoutAtlas(caseId);
  // Study: the case-only bar carries the placeholder, so the form panel can sit inline beside the case.
  // 3.8: in the study, the ATLAS parts sit in the boxes under «Oppgaven din»; no side panel (Jishnu, 24 November).
  // 3.10 (B-28): Astrid too.
  const inTask = work.mode === 'study' && !without;
  const side = without
    ? work.mode === 'review'
      ? <AtlasPlaceholder caseId={caseId} />
      : undefined
    : inTask
      ? undefined
      : caseId === 'astrid'
        ? <AstridSide />
        : <AtlasPanelGp caseId={caseId} variant="consult" />;
  const { modules, summaries } = useGpTaskParts(caseId, 'consult', inTask);
  const compact = !without && c.gp.systemReading ? <CompactBand own={gp.placement} reading={readingHeld(work, caseId, c.gp.formPauseBeforeReading) ? undefined : c.gp.systemReading} /> : undefined;
  return (
    <CaseLayout side={side} compactSummary={compact}>
      {work.mode === 'study' ? (
        // 3.9.5 (ruling B-21, mock L): the study's case head, with ATLAS's place in the same panel.
        <CaseTitle
          caseId={caseId}
          docTitle={s('consultation')}
          crumbs={[{ label: s('navTimeliste'), to: work.listPath }, { label: s('consultation') }]}
          sub={visitLine(caseId, t)}
          intro
        >
          <CaseModeBar caseId={caseId} />
          <AtlasTaskBar caseId={caseId} modules={modules} summaries={summaries} />
        </CaseTitle>
      ) : (
        <>
          <CaseTitle
            caseId={caseId}
            docTitle={s('consultation')}
            crumbs={[{ label: s('navTimeliste'), to: work.listPath }, { label: s('consultation') }]}
            sub={visitLine(caseId, t)}
          />
          {/* Notices sit under the title (G-16). */}
          <CaseModeBar caseId={caseId} />
          <AtlasTaskBar caseId={caseId} modules={modules} summaries={summaries} />
        </>
      )}
      {caseId === 'erlend' && without && c.gp.caseOnlyLetter && (
        <Panel aria-label={s('previousRefusalLetter')}>
          <PlainLetter letter={c.gp.caseOnlyLetter} source="dps" />
        </Panel>
      )}
      {caseId === 'erlend' && !without && (
        <Panel>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
            <Body>{s('erlendDraftLine')}</Body>
            <Button appearance="primary" icon={<ArrowRight16Regular />} iconPosition="after" onClick={() => navigate(work.casePath(caseId, 'henvisning'))}>
              {s('openDraft')}
            </Button>
          </div>
        </Panel>
      )}
      {caseId === 'astrid' && without && c.gp.caseOnlyLetter && (
        <Panel aria-label={s('replyFromDps')}>
          <PlainLetter letter={c.gp.caseOnlyLetter} source="dps" />
        </Panel>
      )}
      {caseId === 'astrid' && !without && <AstridReturn />}
      <Workspace caseId={caseId} />
    </CaseLayout>
  );
}

/** Ny henvisning. Erlend starts here (Appendix C2 b), with his record in a tab beside the draft. */
export function GpReferral({ caseId }: { caseId: CaseId }) {
  const cls = useStyles();
  const { s, t } = useLang();
  const work = useWork();
  const c = cases[caseId];
  const gp = work.gp(caseId);
  const [tab, setTab] = useState<'draft' | 'record'>('draft');
  // The new referral after «Henvis på nytt»: Astrid's, or Kari's and Erlend's after a return the DPS side played (r9F-01).
  const second = caseId === 'astrid' || (gp.referral === 'sent' && gp.planSaved === true && gp.plan === 'henvisPaNytt');
  const inTask = work.mode === 'study' && !second;
  const { modules, summaries } = useGpTaskParts(caseId, 'referral', inTask);
  if (work.withoutAtlas(caseId)) return <GpConsultation caseId={caseId} />;
  // 3.10 (B-27, 4 and 7): in the study, no ATLAS side panel on the referral: the guide is in the task box (the first
  // referral) or at the top of the referral (the new one), and the right side holds the note and record.
  const writeView = work.mode === 'study';
  const side = writeView ? undefined : second ? <SecondDraftSide caseId={caseId} /> : inTask ? undefined : <AtlasPanelGp caseId={caseId} variant="referral" />;
  const compact = !second && c.gp.systemReading ? <CompactBand own={gp.placement} reading={readingHeld(work, caseId, c.gp.formPauseBeforeReading) ? undefined : c.gp.systemReading} /> : undefined;
  const ret = c.gp.dpsScript.return;
  const dps = work.dps(caseId);
  const advice = caseId === 'astrid' ? (ret ? t(ret.advice) : '') : dps.finalSent && dps.finalOutcome === 'retur' ? dps.finalAdvice : dps.sent && dps.outcome === 'retur' ? dps.advice : '';
  return (
    <CaseLayout side={side} compactSummary={compact}>
      <CaseTitle
        caseId={caseId}
        docTitle={s('newReferral')}
        heading={s('newReferral')}
        crumbs={[
          { label: s('navTimeliste'), to: work.listPath },
          { label: s('consultation'), to: work.casePath(caseId, 'konsultasjon') },
          { label: s('newReferral') },
        ]}
        sub={`${s('referralTo')} · ${s('patientAge', { name: c.patient.name, age: c.patient.age })}`}
      />
      {/* Notices sit under the title (G-16). */}
      <CaseModeBar caseId={caseId} />
      <AtlasTaskBar caseId={caseId} modules={modules} summaries={summaries}
        finalStep={(second ? gp.secondReferral : gp.referral) === 'sent' || (second ? gp.secondReferral : gp.referral) === 'draft' || work.phase(caseId) === 'page2' ? undefined : {
          label: s('taskNextWrite'),
          onClick: () => {
            setTab('draft');
            window.requestAnimationFrame(() => {
              const field = document.querySelector<HTMLTextAreaElement>('[data-referral-draft] textarea');
              field?.scrollIntoView({ block: 'center', behavior: 'smooth' });
              field?.focus({ preventScroll: true });
            });
          },
        }}
      />
      {caseId === 'erlend' && !writeView && (
        <TabList selectedValue={tab} onTabSelect={(_, d) => setTab(d.value as 'draft' | 'record')}>
          <Tab value="draft">{s('newReferral')}</Tab>
          <Tab value="record">{s('noteAndRecord')}</Tab>
        </TabList>
      )}
      {second && advice.trim() && !writeView && (
        <Panel aria-label={s('advice')}>
          <div className={cls.stack}>
            <Body>{s(gp.secondReferral === 'sent' ? 'secondSentIntro' : 'secondDraftIntro')}</Body>
            <div>
              <div className={cls.head}>
                <h2 className={cls.h2}>{s('advice')}</h2>
                <ProvenanceChip source="dps" />
              </div>
              <Body>{advice}</Body>
            </div>
          </div>
        </Panel>
      )}
      {writeView ? (
        <div className={cls.writeRow}>
          <div className={cls.writeMain}>
            <Panel aria-label={s('newReferral')}>
              <div data-referral-draft="">
                <ReferralEditor caseId={caseId} second={second} />
              </div>
            </Panel>
          </div>
          <aside className={cls.writeAside} aria-label={s('noteAndRecordAside')} data-referral-aside="">
            {second && advice.trim() && (
              <Panel aria-label={s('advice')}>
                <div className={cls.stack}>
                  <Body>{s(gp.secondReferral === 'sent' ? 'secondSentIntro' : 'secondDraftIntro')}</Body>
                  <div>
                    <div className={cls.head}>
                      <h2 className={cls.h2}>{s('advice')}</h2>
                      <ProvenanceChip source="dps" />
                    </div>
                    <Body>{advice}</Body>
                  </div>
                </div>
              </Panel>
            )}
            <RecordColumn content={c} />
          </aside>
        </div>
      ) : tab === 'record' && caseId === 'erlend' ? (
        <Workspace caseId={caseId} />
      ) : (
        <Panel aria-label={s('newReferral')}>
          <div data-referral-draft="">
            <ReferralEditor caseId={caseId} second={second} />
          </div>
        </Panel>
      )}
    </CaseLayout>
  );
}

/** Dialog med DPS: the thread, the reply composer when DPS asked, and the way on. */
export function GpDialog({ caseId }: { caseId: CaseId }) {
  const { s } = useLang();
  const work = useWork();
  const status = useCaseStatus(caseId);
  const gp = work.gp(caseId);
  const c = cases[caseId];
  const awaiting = status.thread.awaiting;
  const planPending = status.planKind !== null && !gp.planSaved;
  return (
    <CaseLayout>
      <CaseTitle
        caseId={caseId}
        docTitle={s('dialogWithDps')}
        heading={s('dialogWithDps')}
        crumbs={[{ label: s('navTimeliste'), to: work.listPath }, { label: s('dialogWithDps') }]}
        sub={s('patientAge', { name: c.patient.name, age: c.patient.age })}
      />
      <OtherSideButton caseId={caseId} view="dialog" />
      <Panel aria-label={s('dialogWithDps')}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <ThreadView thread={status.thread} />
          {awaiting === 'gpReply' && <Composer caseId={caseId} kind="gpReply" thread={status.thread} />}
          {awaiting === 'gpQuestion' && (
            <Composer caseId={caseId} kind="gpQuestion" thread={status.thread} onDone={() => work.ownDecision(caseId)} />
          )}
          {!awaiting && status.thread.ended && status.planKind === 'both' && <PlanPanel caseId={caseId} status={status} />}
          {!awaiting && !status.thread.heldReply && status.planKind !== 'both' && (status.complete || planPending) && (
            <Actions>
              {status.complete ? (
                <NextMark on={work.mode === 'study'}>
                  <Button appearance="primary" icon={<ArrowRight16Regular />} iconPosition="after" onClick={() => work.toSummary(caseId)}>
                    {s('toSummary')}
                  </Button>
                </NextMark>
              ) : (
                <NextMark on={work.mode === 'study'}>
                  <Button appearance="primary" icon={<ArrowRight16Regular />} iconPosition="after" onClick={() => navigate(work.casePath(caseId, 'plan'))}>
                    {s('toPlan')}
                  </Button>
                </NextMark>
              )}
            </Actions>
          )}
        </div>
      </Panel>
    </CaseLayout>
  );
}
