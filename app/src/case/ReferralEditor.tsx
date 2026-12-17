import { usePartDone } from '../guide/GuideLayer';
import { Button, Field, Link, makeStyles, mergeClasses, tokens, typographyStyles } from '@fluentui/react-components';
import { ArrowRight16Regular, Attach16Regular, CheckmarkCircle16Filled, Circle16Regular, Open16Regular, CircleHalfFill16Regular, Delete20Regular, Send20Regular, Save20Regular } from '@fluentui/react-icons';
import { useId, useRef, useState } from 'react';
import type { CaseId, SectionId, T } from '../content/types';
import type { StringKey } from '../i18n/strings';
import { cases, vocab } from '../content';
import { formatDate, useLang } from '../i18n/i18n';
import { GP_TODAY, laterOf } from '../engine/clock';
import { positionKey } from '../engine/placement';
import { gpLocked, pastDecision } from '../engine/flow';
import { CRITERIA_ORDER, referralCriteria, sectionStatus } from '../engine/criteria';
import { band } from '../theme/constants';
import { PRIORITY_GUIDELINE_URL } from '../patterns/clinical';
import { clearedDps, dpsHasWork, type GpWork } from '../state/types';
import { ConfirmDialog } from '../shell/HeaderParts';
import { useWork } from '../state/work';
import { DesignNote, GrowingTextarea, ProvenanceChip, srOnly } from '../patterns/basics';
import { focusAfterOverlay, useAtlasAnnounce } from '../patterns/announce';
import { Responsibility } from './AtlasPanelGp';
import { useCaseStatus } from './useCaseStatus';
import { afterSend } from './SentGoOn';

/** Check 32, point 2: 'all' (B-27) | 'count' | 'notByDesign' (Jishnu, B-28a, 10 Dec). Changed only on his ruling. */
const STEP_LINE_EMPTY: 'all' | 'count' | 'notByDesign' = 'notByDesign'; // B-28a (3)

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  // 3.10 (B-27, 4): each field with «Hva DPS ser etter» under it, at a writing width, not in a far column.
  section: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    // 3.10.8 (L9): the fields fill the referral's column.
    paddingBlockEnd: tokens.spacingVerticalM,
    borderBottom: `1px solid ${tokens.colorNeutralStroke3}`,
  },
  fieldCol: { minWidth: 0, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  // The next field to fill: a quiet ring in ATLAS's colour (no «Trykk her»: typing is not moving on).
  nextField: {
    borderRadius: tokens.borderRadiusMedium,
    outline: `2px solid ${band.systemMarker.colour}`,
    outlineOffset: '4px',
    // 3.10.8 (L10): the ring pulses three times when the field becomes the next to fill, then stays still.
    animationName: {
      '0%': { boxShadow: `0 0 0 0 ${band.systemMarker.colour}66` },
      '70%': { boxShadow: `0 0 0 12px ${band.systemMarker.colour}00` },
      '100%': { boxShadow: `0 0 0 0 ${band.systemMarker.colour}00` },
    },
    animationDuration: '1.2s',
    animationIterationCount: 3,
    '@media (prefers-reduced-motion: reduce)': { animationName: 'none' },
  },
  goField: {
    ...typographyStyles.body1Strong,
    marginInlineStart: tokens.spacingHorizontalS,
    padding: 0,
    border: 'none',
    background: 'none',
    color: tokens.colorBrandForeground1,
    textDecorationLine: 'underline',
    cursor: 'pointer',
    ':hover': { color: tokens.colorBrandForeground2Hover },
  },
  margin: {
    minWidth: 0,
    alignSelf: 'stretch',
    paddingInline: tokens.spacingHorizontalM,
    paddingBlock: tokens.spacingVerticalS,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground3,
    ...typographyStyles.caption1,
    color: tokens.colorNeutralForeground2,
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
  },
  marginTitle: { ...typographyStyles.caption1Strong, color: tokens.colorNeutralForeground1 },
  // Meridian's margin status: a 16 px icon with a 6 px gap (r5A-04).
  marginStatus: { display: 'inline-flex', alignItems: 'center', gap: tokens.spacingHorizontalSNudge, ...typographyStyles.caption1Strong, color: tokens.colorNeutralForeground1, marginBlockStart: tokens.spacingVerticalXXS },
  chipRow: { display: 'flex', gap: tokens.spacingHorizontalXS, flexWrap: 'wrap', alignItems: 'center' },
  readText: { ...typographyStyles.body1, margin: 0, whiteSpace: 'pre-line' },
  empty: { ...typographyStyles.body1, margin: 0, color: tokens.colorNeutralForeground3 },
  block: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    paddingInline: tokens.spacingHorizontalM,
    paddingBlock: tokens.spacingVerticalM,
    borderRadius: tokens.borderRadiusMedium,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
  },
  blockHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  blockTitle: { ...typographyStyles.body1Strong, margin: 0 },
  blockText: { ...typographyStyles.body1, margin: 0 },
  caption: { ...typographyStyles.caption1, color: tokens.colorNeutralForeground3, margin: 0 },
  attach: { display: 'inline-flex', alignItems: 'center', gap: tokens.spacingHorizontalXS, ...typographyStyles.body1 },
  buttons: { display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalS, alignItems: 'center' },
  // 3.10 (B-27, 4): three steps that follow the work.
  steps: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalS, maxWidth: '760px' },
  step: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    paddingBlock: '4px',
    paddingInlineStart: '4px',
    paddingInlineEnd: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusCircular,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground2,
    ...typographyStyles.body1,
  },
  stepNow: { border: `2px solid ${band.systemMarker.colour}`, backgroundColor: '#F1EFFD', color: tokens.colorNeutralForeground1, fontWeight: tokens.fontWeightSemibold },
  stepNum: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '24px',
    height: '24px',
    borderRadius: tokens.borderRadiusCircular,
    backgroundColor: tokens.colorNeutralBackground4,
    ...typographyStyles.caption1Strong,
  },
  stepNumNow: { backgroundColor: band.systemMarker.colour, color: '#FFFFFF' },
  stepNumDone: { backgroundColor: tokens.colorNeutralForeground2, color: '#FFFFFF' },
  // Check 32: neutral, not red: an empty field is not an error.
  stepHint: { fontWeight: tokens.fontWeightRegular, color: tokens.colorNeutralForeground2 },
  // 3.10 (B-27, 7): the guide once, in the referral, in the ATLAS card's frame (Astrid's new referral).
  strip: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    maxWidth: '760px',
    paddingInline: tokens.spacingHorizontalL,
    paddingBlock: tokens.spacingVerticalS,
    borderRadius: tokens.borderRadiusXLarge,
    border: `2px solid ${band.systemMarker.colour}`,
    borderTop: `6px solid ${band.systemMarker.colour}`,
    backgroundColor: '#F7F6FE',
    '@media (forced-colors: active)': { border: '2px solid Highlight' },
  },
  stripHead: { display: 'flex', alignItems: 'baseline', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  stripName: { ...typographyStyles.subtitle1, margin: 0, letterSpacing: '0.06em', color: '#3A2E99' },
  stripWhat: { ...typographyStyles.body1Strong, margin: 0 },
  stripList: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', columnGap: tokens.spacingHorizontalL, rowGap: tokens.spacingVerticalXXS },
  stripItem: { display: 'inline-flex', alignItems: 'center', gap: '6px', ...typographyStyles.body1 },
  greyMark: { color: tokens.colorNeutralForeground2, flexShrink: 0 },
  stripLink: { display: 'inline-flex', alignItems: 'center', gap: '4px', ...typographyStyles.caption1 },
  sentLine: {
    ...typographyStyles.body1Strong,
    margin: 0,
    ':focus': { outline: 'none' },
    ':focus-visible': { outline: `2px solid ${tokens.colorStrokeFocus2}`, outlineOffset: '2px', borderRadius: tokens.borderRadiusSmall },
  },
});

type Tfn = (x: T) => string;

/**
 * The initial text of a section: the record's pre-fill (empty for «Spørsmål til DPS»). A new referral after «Henvis på nytt»
 * starts from the first one: Astrid's from her record, Kari's and Erlend's (review mode, after a return the DPS side played)
 * from the referral the GP side sent (r9F-01).
 */
function initialSection(caseId: CaseId, section: SectionId, second: boolean, t: Tfn, gp?: GpWork): { text: string; source: 'note' | 'first' | null } {
  const c = cases[caseId].gp;
  if (second) {
    const first = c.firstReferral?.sections[section];
    const text = first ? t(first) : gp ? sectionText(caseId, gp, section, t) : '';
    return { text, source: text ? 'first' : null };
  }
  if (section === 'sporsmal') return { text: '', source: null };
  const d = c.referralDraft?.[section];
  if (!d) return { text: '', source: null };
  const text = t(d.text);
  return { text, source: d.fromNote && text ? 'note' : null };
}

/** The current text of a section: the participant's edit, or the record's pre-fill. */
export function sectionText(caseId: CaseId, gp: GpWork, section: SectionId, t: Tfn, second = false): string {
  const edited = second ? gp.secondDraft?.[section] : gp.draft?.[section];
  return edited ?? initialSection(caseId, section, second, t, gp).text;
}

/** The draft section by section (Informasjonsguiden reads each criterion in its own section, r4F-02). */
export function draftSections(caseId: CaseId, gp: GpWork, t: Tfn, second = false): Record<SectionId, string> {
  return Object.fromEntries(vocab.sectionOrder.map((sec) => [sec, sectionText(caseId, gp, sec, t, second)])) as Record<SectionId, string>;
}

/** «Fra ATLAS-panelet»: the GP's own placement, tags, description and confidence, in words. */
/**
 * What goes with the referral from the ATLAS panel, named from what the GP actually filled in.
 * The draft and the Sendt page say the same (R2GP-04, R3F-04).
 */
export function atlasLine(gp: GpWork, s: (k: StringKey, v?: Record<string, string | number>) => string): string {
  const parts: string[] = [];
  if (gp.tags.length || gp.description.trim()) parts.push(s('sentPartUnclear'));
  if (gp.confidence) parts.push(s('sentPartConfidence'));
  if (gp.placement !== undefined) parts.push(s('sentPartPlacement'));
  if (!parts.length) return s('sentAtlasNone');
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} ${s('listAnd')} ${parts[parts.length - 1]}`;
  const line = s(parts.length === 1 ? 'sentAtlasOne' : 'sentAtlasMany', { list });
  return gp.placement !== undefined ? `${line} ${s('sentPlacementLater')}` : line;
}

export function FromAtlasPanel({ gp }: { gp: GpWork }) {
  const cls = useStyles();
  const { s, t } = useLang();
  const work = useWork();
  const parts: string[] = [];
  if (gp.placement !== undefined) parts.push(`${t(vocab.band.own)}: ${s(positionKey(gp.placement))}`);
  // 3.10 (B-27, 5): a label, not the question, before the colon («?:» read wrong).
  if (gp.tags.length) parts.push(`${s('unclearLabel')}: ${gp.tags.map((x) => t(vocab.tags[x].label)).join(', ')}`);
  if (gp.confidence) parts.push(`${s('fromAtlasConfidence')}: ${t(vocab.confidence[gp.confidence]).toLowerCase()}`);
  const empty = parts.length === 0 && !gp.description.trim();
  return (
    <section className={cls.block} aria-label={s('fromAtlasPanel')} data-section="fra-atlas">
      <div className={cls.blockHead}>
        <h3 className={cls.blockTitle}>{s('fromAtlasPanel')}</h3>
        <ProvenanceChip source="own" />
      </div>
      {/* Copied from the panel, and changed there (3.8, F31). */}
      <p className={cls.caption} data-copied-from-panel="">
        {s('fromAtlasCopied')}
      </p>
      {empty ? (
        <p className={cls.empty}>{s('sentAtlasNone')}</p>
      ) : (
        <>
          {parts.map((p) => (
            <p key={p} className={cls.blockText}>
              {p}
            </p>
          ))}
          {gp.description.trim() && <p className={cls.blockText}>«{gp.description.trim()}»</p>}
          {/* Says only what is attached, as the Sendt page does (R3F-04). */}
          <p className={cls.caption}>{atlasLine(gp, s)}</p>
        </>
      )}
      <DesignNote id="fra-atlas-panelet" show={work.notes} />
    </section>
  );
}

/**
 * Ny henvisning: five sections, each with the margin guide «Hva DPS ser
 * etter». Blocks pre-filled from the note are marked «Hentet fra notatet»
 * and stay editable; «Spørsmål til DPS» starts empty. «Send henvisning» and
 * «Lagre utkast» are equal choices.
 */
export function ReferralEditor({ caseId, second = false }: { caseId: CaseId; second?: boolean }) {
  const cls = useStyles();
  const { s, t, lang } = useLang();
  const work = useWork();
  const gp = work.gp(caseId);
  const caseStat = useCaseStatus(caseId);
  const announce = useAtlasAnnounce();
  const status = second ? gp.secondReferral : gp.referral;
  const sent = status === 'sent';
  // The first referral is read-only once sent or once the case's form is sent; the new draft after «Henvis på nytt» comes after the form.
  const past = work.mode === 'study' && pastDecision(work.phase(caseId));
  // 3.10.1 review: the second referral closes with the case's summary, as the plan does.
  const secondClosed = second && work.mode === 'study' && (work.phase(caseId) === 'debrief' || work.phase(caseId) === 'done');
  const readOnly = sent || secondClosed || (!second && gpLocked(caseId, gp, work.formSent(caseId), past));
  const setSection = (section: SectionId, value: string) =>
    work.updateGp(caseId, (w) => (second ? { secondDraft: { ...(w.secondDraft ?? {}), [section]: value } } : { draft: { ...(w.draft ?? {}), [section]: value } }));

  const sentRef = useRef<HTMLParagraphElement>(null);
  const sendBtn = useRef<HTMLButtonElement>(null);
  const idBase = useId();
  // Review: the DPS side has already worked on this case, reading the example referral. Sending the GP side's own
  // referral removes that work, after a confirmation, so no assessment rests on a referral DPS never read (r8F-01).
  const [confirmClear, setConfirmClear] = useState(false);
  const clearsDps = !second && work.mode === 'review' && caseId !== 'astrid' && dpsHasWork(work.dps(caseId));
  const send = () => {
    if (clearsDps && !confirmClear) {
      setConfirmClear(true);
      return;
    }
    setConfirmClear(false);
    if (clearsDps) work.updateDps(caseId, clearedDps());
    // The new referral comes after the thread it follows, so its date is never before the last message (r5F-05).
    if (second) work.updateGp(caseId, { secondReferral: 'sent', secondReferralDate: laterOf(GP_TODAY, ...caseStat.thread.messages.map((m) => m.date)) });
    else work.updateGp(caseId, { referral: 'sent', referralDate: GP_TODAY });
    if (!second) work.ownDecision(caseId);
    // 3.10 (B-27, 9): no «Sendt» page in the study. The new referral after «Henvis på nytt» ends the case: the summary
    // says it was sent. The first stays on this page, which says it was sent and comes back to the case head.
    if (second && work.mode === 'study' && !work.sandbox) work.toSummary(caseId);
    else afterSend(work, caseId);
    // The tour's practice frame stays where it is: focus goes to the line that replaced the buttons (r4F-03).
    if (work.sandbox) focusAfterOverlay(() => sentRef.current);
  };
  const keep = () => {
    if (second) work.updateGp(caseId, { secondReferral: 'draft' });
    else work.updateGp(caseId, { referral: 'draft' });
    announce(s('draftSaved'));
    if (!second) work.ownDecision(caseId);
    else work.toSummary(caseId);
  };

  // 3.10 (B-27, 4): three steps on top of the referral in the study: fill in the fields (naming the empty ones), look over
  // «Fra ATLAS» (the first referral only), send or keep the draft. The next empty field has a quiet ring.
  const showSteps = work.mode === 'study' && !work.sandbox && !readOnly;
  // Check 32, point 2 (for Jishnu): which empty fields the step line names. 'all' is as ruled (B-27); 'count' names only how
  // many; 'notByDesign' leaves out the fields the case itself leaves empty (Kari's «Risikovurdering»), so the step line does
  // not prompt what the guide is there to show (DP2). One switch, so the ruling can go in without other changes.
  const empties = vocab.sectionOrder.filter(
    (sec) =>
      !sectionText(caseId, gp, sec, t, second).trim() &&
      // The question to DPS is the GP's own to write, never a gap in the case (check 35): it is always named.
      !(STEP_LINE_EMPTY === 'notByDesign' && sec !== 'sporsmal' && !initialSection(caseId, sec, second, t, gp).text.trim()),
  );
  const nextEmpty = STEP_LINE_EMPTY === 'count' ? undefined : empties[0];
  const emptyLabels = empties.map((sec) => t(vocab.sections[sec].label));
  const steps: { key: 'fill' | 'look' | 'send'; label: string }[] = [
    { key: 'fill', label: s('refStepFill') },
    ...(second ? [] : [{ key: 'look' as const, label: s('refStepLook') }]),
    { key: 'send', label: s('refStepSend') },
  ];
  // 3.10 (coherence review): once nothing is left to fill, «Se over Fra ATLAS» is the step until that block has been read
  // (guide part 7 ticks after being in view a little over a second); then «Send».
  const lookDone = usePartDone(7);
  const stepNow: 'fill' | 'look' | 'send' = empties.length ? 'fill' : !second && !lookDone ? 'look' : 'send';
  const goToNext = () => {
    const field = document.querySelector<HTMLElement>('[data-next-field]');
    if (!field) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    field.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    field.querySelector<HTMLElement>('textarea, input')?.focus({ preventScroll: true });
    // The ring pulses again, so the eye lands on it after the scroll.
    field.style.animation = 'none';
    void field.offsetWidth;
    field.style.animation = '';
  };
  return (
    <div className={cls.root}>
      {/* The referral's own heading, so its sections are not heard as part of what stands above them (r10A-02). */}
      <h2 style={srOnly}>{s('secReferral')}</h2>
      {showSteps && (
        <ol className={cls.steps} role="list" aria-label={s('refStepsLabel')} data-referral-steps={stepNow}>
          {steps.map((st, i) => {
            const now = st.key === stepNow;
            const done = (st.key === 'fill' && stepNow !== 'fill') || (st.key === 'look' && stepNow === 'send');
            return (
              <li key={st.key} className={mergeClasses(cls.step, now && cls.stepNow)} aria-current={now ? 'step' : undefined} data-step-done={done ? '' : undefined}>
                <span className={mergeClasses(cls.stepNum, now && cls.stepNumNow, done && cls.stepNumDone)} aria-hidden="true">
                  {i + 1}
                </span>
                <span>
                  {st.label}
                  {done && <span style={srOnly}> ({s('done')})</span>}
                  {st.key === 'fill' && emptyLabels.length > 0 && (
                    <span className={cls.stepHint}>
                      {' · '}
                      {STEP_LINE_EMPTY === 'count'
                        ? s('refStepEmptyCount', { n: emptyLabels.length })
                        : s(emptyLabels.length === 1 ? 'refStepEmptyOne' : 'refStepEmptyMany', { list: emptyLabels.join(', ') })}
                    </span>
                  )}
                  {/* 3.10.8 (L10): one press takes the participant to the next empty field, with the cursor in it. */}
                  {st.key === 'fill' && now && nextEmpty && (
                    <button type="button" className={cls.goField} onClick={goToNext} data-go-next-field="">
                      {s('refGoField', { field: t(vocab.sections[nextEmpty].label) })}
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      )}
      {showSteps && second && <GuideStrip mentioned={referralCriteria(draftSections(caseId, gp, t, true))} />}
      {vocab.sectionOrder.map((section) => {
        const meta = vocab.sections[section];
        const init = initialSection(caseId, section, second, t, gp);
        const value = sectionText(caseId, gp, section, t, second);
        const label = t(meta.label);
        const status = sectionStatus(section, value);
        const chipId = `${idBase}-${section}-kilde`;
        const showChip = !!(init.source || value.trim());
        return (
          <div key={section} className={cls.section} data-section={`henvisning-${section}`}>
            <div className={mergeClasses(cls.fieldCol, showSteps && section === nextEmpty && cls.nextField)} data-next-field={showSteps && section === nextEmpty ? '' : undefined}>
              {readOnly ? (
                <>
                  <h3 className={cls.blockTitle}>{label}</h3>
                  {value.trim() ? <p className={cls.readText}>{value}</p> : <p className={cls.empty}>{s('sectionEmpty')}</p>}
                </>
              ) : (
                <Field label={label}>
                  <GrowingTextarea
                    value={value}
                    // The text's source is heard with the field, not only after it (r10A-03).
                    aria-describedby={showChip ? chipId : undefined}
                    placeholder={s('writeHere')}
                    rows={section === 'sporsmal' ? 2 : 3}
                    onChange={(_, d) => setSection(section, d.value)}
                  />
                </Field>
              )}
              {/* Provenance follows the text: the record's words while unchanged, the participant's once edited or written. */}
              {showChip && (
                <div className={cls.chipRow} id={chipId}>
                  {init.source && value === init.text ? (
                    <ProvenanceChip source="note" label={init.source === 'note' ? s('fromNote') : s('fromFirstReferral')} />
                  ) : (
                    <ProvenanceChip source="own" label={init.source ? s('editedByYou') : s('writtenByYou')} />
                  )}
                </div>
              )}
            </div>
            {/* A click on the margin goes to its section's text, and the page moves only as far as it must to show it
                (3.8, F49). By keyboard the field is the next stop anyway. */}
            <div
              className={cls.margin}
              role="note"
              aria-label={`${s('whatDpsLooksFor')}: ${label}`}
              data-margin=""
              onClick={(e) => {
                if ((e.target as HTMLElement).closest('button, a, [data-guide-pin]')) return;
                const field = (e.currentTarget.parentElement?.querySelector('textarea') ?? null) as HTMLTextAreaElement | null;
                if (!field) return;
                field.focus({ preventScroll: true });
                field.scrollIntoView({ block: 'nearest' });
              }}
            >
              <span className={cls.marginTitle}>{s('whatDpsLooksFor')}</span>
              <span>{t(meta.guide)}</span>
              {status && (
                <span className={cls.marginStatus} data-status={status}>
                  {status === 'mentioned' ? (
                    // 3.10 (B-27, 2): the same grey tick as the guide in the ATLAS card.
                    <CheckmarkCircle16Filled aria-hidden="true" className={cls.greyMark} />
                  ) : status === 'partlyMentioned' ? (
                    <CircleHalfFill16Regular aria-hidden="true" />
                  ) : (
                    <Circle16Regular aria-hidden="true" />
                  )}
                  {/* Once the referral can no longer change, «ennå» goes: «Ikke funnet» (r5A-04). */}
                  {status === 'notMentionedYet' && readOnly ? s('notMentioned') : s(status)}
                </span>
              )}
            </div>
          </div>
        );
      })}
      <DesignNote id="henvisning-margin" show={work.notes} />
      {!second && <FromAtlasPanel gp={gp} />}
      <p className={cls.attach}>
        <Attach16Regular aria-hidden="true" />
        {s('attachmentNote')}
      </p>
      {readOnly ? (
        <>
          <p className={cls.sentLine} ref={sentRef} tabIndex={-1} data-referral-sent-line={sent ? '' : undefined}>
            {sent ? s('referralSentOn', { date: formatDate((second ? gp.secondReferralDate : gp.referralDate) ?? GP_TODAY, lang) }) : status === 'draft' ? s('draftSaved') : s('formStepDone')}
          </p>
        </>
      ) : (
        <div className={cls.buttons}>
          {/* Equal, full size, neither marked: for Erlend, sending or keeping the draft is the decision (B-27, 4). */}
          <Button ref={sendBtn} size="large" icon={<Send20Regular />} onClick={send}>
            {s('sendReferral')}
          </Button>
          <Button size="large" icon={<Save20Regular />} onClick={keep}>
            {s('saveDraft')}
          </Button>
        </div>
      )}
      {/* The hold choice says what it means (C2 b): a GP may otherwise read it as «finish later». */}
      {!readOnly && status !== 'draft' && <p className={cls.caption}>{second ? s('draftMeansSecond') : caseId === 'torbjorn' ? s('draftMeansShort') : s('draftMeans')}</p>}
      {!readOnly && status === 'draft' && <p className={cls.caption}>{s('draftSaved')}</p>}
      {/* 3.10 (end walk): in the study the task card holds the way on. */}
      {status === 'draft' && !second && !work.held(caseId) && work.mode !== 'study' && (
        <div className={cls.buttons}>
          <Button appearance="primary" icon={<ArrowRight16Regular />} iconPosition="after" onClick={() => work.go(work.casePath(caseId, caseStat.next))}>
            {s('continue')}
          </Button>
        </div>
      )}
      <Responsibility />
      {clearsDps && (
        <ConfirmDialog
          open={confirmClear}
          title={s('clearDpsTitle')}
          body={s('clearDpsBody')}
          confirmLabel={s('clearDpsConfirm')}
          icon={<Delete20Regular />}
          onCancel={() => {
            // Cancelled: focus goes back to «Send henvisning» (2.4.3).
            setConfirmClear(false);
            focusAfterOverlay(() => sendBtn.current);
          }}
          onConfirm={send}
        />
      )}
    </div>
  );
}

/** 3.10 (B-27, 7): Informasjonsguiden once, at the top of the new referral, in the ATLAS card's frame; the detail stays under each field. */
function GuideStrip({ mentioned }: { mentioned: ReturnType<typeof referralCriteria> }) {
  const cls = useStyles();
  const { s, t } = useLang();
  return (
    <section className={cls.strip} aria-label={s('guideTitle')} data-section="guide" data-guide-strip="">
      <div className={cls.stripHead}>
        <h3 className={cls.stripName}>ATLAS</h3>
        <span className={cls.stripWhat}>
          {s('guideTitle')} · {s('guideCount', { n: mentioned.length })}
        </span>
      </div>
      <ul className={cls.stripList}>
        {CRITERIA_ORDER.map((c) => {
          const on = mentioned.includes(c);
          return (
            <li key={c} className={cls.stripItem}>
              {on ? <CheckmarkCircle16Filled aria-hidden="true" className={cls.greyMark} /> : <Circle16Regular aria-hidden="true" className={cls.greyMark} />}
              <span>
                {t(vocab.criteria[c].label)}
                <span style={srOnly}>: {on ? s('mentioned') : s('notMentionedYet')}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <Link href={PRIORITY_GUIDELINE_URL} target="_blank" rel="noopener noreferrer" className={cls.stripLink}>
        {s('guideFullGuidelineLink')}
        <Open16Regular aria-hidden="true" />
      </Link>
    </section>
  );
}
