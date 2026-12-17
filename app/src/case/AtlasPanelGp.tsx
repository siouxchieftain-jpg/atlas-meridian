import { Button, Divider, Field, makeStyles, tokens, typographyStyles } from '@fluentui/react-components';
import { ArrowForward20Regular, ArrowRight16Regular, PauseCircle20Regular } from '@fluentui/react-icons';
import { useEffect, useId, useRef, useState } from 'react';
import type { CaseId } from '../content/types';
import { cases } from '../content';
import { useLang } from '../i18n/i18n';
import { mentionedCriteria, referralCriteria } from '../engine/criteria';
import { gpLocked, pastDecision } from '../engine/flow';
import { readingHeld, useWork } from '../state/work';
import { ChoiceGroup } from '../patterns/ChoiceGroup';
import { DesignNote, GrowingTextarea, NextMark, ProvenanceChip } from '../patterns/basics';
import { useAtlasAnnounce } from '../patterns/announce';
import { ConfidenceScale, InfoGuide, UncertaintyTags } from '../patterns/clinical';
import { AtlasPanelHead } from './CaseLayout';
import { BandSection } from './BandSection';
import { PreviousReferralCard } from './record';
import { draftSections } from './ReferralEditor';
import { useCaseStatus } from './useCaseStatus';

const useStyles = makeStyles({
  section: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  h3: { ...typographyStyles.subtitle2, margin: 0 },
  resp: {
    ...typographyStyles.caption1Strong,
    color: tokens.colorNeutralForeground2,
    margin: 0,
  },
  reason: { ...typographyStyles.caption1, color: tokens.colorNeutralForeground3, margin: 0 },
  row: { display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalS, alignItems: 'flex-end' },
  status: { ...typographyStyles.caption1, color: tokens.colorNeutralForeground2, margin: 0 },
  lockedLine: {
    ...typographyStyles.caption1,
    margin: 0,
    paddingInline: tokens.spacingHorizontalS,
    paddingBlock: tokens.spacingVerticalXS,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground3,
    color: tokens.colorNeutralForeground2,
  },
});

/** «Du har det endelige kliniske ansvaret», on every decision. */
export function Responsibility() {
  const cls = useStyles();
  const { s } = useLang();
  return <p className={cls.resp}>{s('responsibility')}</p>;
}

/** Din beslutning: Behold or Henvis, equal, nothing pre-selected (B2, B3). */
export function DecisionSection({ caseId }: { caseId: CaseId }) {
  const cls = useStyles();
  const { s } = useLang();
  const work = useWork();
  const gp = work.gp(caseId);
  const status = useCaseStatus(caseId);
  const reasonId = useId();
  const announce = useAtlasAnnounce();
  const locked = gpLocked(caseId, gp, work.formSent(caseId), work.mode === 'study' && pastDecision(work.phase(caseId)));
  const chosen = gp.decision;
  const savedLine = s('decisionSavedAs', { v: chosen === 'behold' ? s('decisionHold') : s('decisionRefer') });
  return (
    <section className={cls.section} aria-label={s('decisionTitle')} data-section="decision" data-section-done={gp.decisionSaved && chosen ? '' : undefined}>
      <ChoiceGroup<'behold' | 'henvis'>
        legend={s('decisionTitle')}
        chip={<ProvenanceChip source="own" />}
        value={chosen}
        disabled={locked}
        onChange={(v) => work.updateGp(caseId, { decision: v, decisionSaved: false })}
        // 3.9.6 (B-22): yes to no, as in the forms. «Ikke henvis» is followed by the plan step, which is where «Beholde og
        // følge opp med en plan for ny vurdering» is made in ATLAS.
        choices={[
          { value: 'henvis', label: s('decisionRefer'), icon: <ArrowForward20Regular /> },
          { value: 'behold', label: s('decisionHold'), icon: <PauseCircle20Regular /> },
        ]}
      />
      <Field label={s('decisionReason')} hint={s('decisionReasonHint')}>
        <GrowingTextarea
          value={gp.decisionReason}
          disabled={locked}
          rows={2}
          onChange={(_, d) => work.updateGp(caseId, { decisionReason: d.value })}
        />
      </Field>
      {!locked && (
        <div className={cls.row}>
          <Button
            appearance={chosen && !gp.decisionSaved ? 'primary' : 'secondary'}
            disabledFocusable={!chosen || gp.decisionSaved === true}
            aria-describedby={!chosen ? reasonId : undefined}
            onClick={() => {
              if (!chosen) return;
              // Confirmed by the line below and said once by the announcer (G-32).
              work.updateGp(caseId, { decisionSaved: true });
              announce(savedLine);
              if (chosen === 'behold') work.ownDecision(caseId);
            }}
          >
            {s('decisionSave')}
          </Button>
          {gp.decisionSaved && chosen === 'henvis' && !work.sandbox && (
            <NextMark on>
              <Button appearance="primary" size="large" icon={<ArrowRight16Regular />} iconPosition="after" onClick={() => work.go(work.casePath(caseId, 'henvisning'))}>
                {s('writeReferral')}
              </Button>
            </NextMark>
          )}
        </div>
      )}
      {!chosen && !locked && (
        <p className={cls.reason} id={reasonId}>
          {s('decisionSaveReason')}
        </p>
      )}
      {gp.decisionSaved && <p className={cls.status}>{savedLine}</p>}
      {gp.decisionSaved && chosen === 'behold' && !work.held(caseId) && work.mode !== 'study' && (
        <div className={cls.row}>
          {/* 3.10 (end walk): in the study the task card holds the way on, so this shows in review mode only. */}
          <NextMark on>
            <Button appearance="primary" size="large" icon={<ArrowRight16Regular />} iconPosition="after" onClick={() => work.go(work.casePath(caseId, status.next))}>
              {s('continue')}
            </Button>
          </NextMark>
        </div>
      )}
      <Responsibility />
      <DesignNote id="beslutning" show={work.notes} />
    </section>
  );
}

/**
 * 3.9 (ruling B-3): after the information guide, the GP answers the form's second severity pair before «Systemets
 * vurdering» shows. ATLAS cannot see Nettskjema's pages, so the GP says when they have answered.
 */
function FormPauseCard({ caseId }: { caseId: CaseId }) {
  const cls = useStyles();
  const { s } = useLang();
  const work = useWork();
  // 3.9 (check 14, C14-09): «Jeg har svart» only after the form has been opened from here.
  const [opened, setOpened] = useState(false);
  const ready = opened || work.formSent(caseId);
  // 3.10 (end walk): once the case is past its ATLAS work, the task card holds the one mark.
  const marks = work.phase(caseId) === 'atlas';
  // Check 32: the mark moving remounts the buttons; focus goes on to «Jeg har svart» rather than to the page.
  const doneRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (ready && document.activeElement === document.body) doneRef.current?.focus({ preventScroll: true });
  }, [ready]);
  return (
    <div className={cls.section} data-form-pause="" role="group" aria-label={s('formPauseTitle')}>
      <h4 className={cls.h3}>{s('formPauseTitle')}</h4>
      <p className={cls.status}>{s('formPauseText')}</p>
      <div className={cls.row}>
        {/* 3.10 (B-27, 3): one «Trykk her», on the press that is possible now: «Åpne skjemaet» first, then «Jeg har svart». */}
        <NextMark on={marks && !ready}>
          <Button appearance={ready ? 'secondary' : 'primary'} onClick={() => { setOpened(true); work.formPause?.(caseId, true); }}>
            {s('formPauseOpen')}
          </Button>
        </NextMark>
        <NextMark on={marks && ready}>
          <Button ref={doneRef} appearance={ready ? 'primary' : 'secondary'} icon={<ArrowRight16Regular />} iconPosition="after" disabledFocusable={!ready} onClick={() => ready && work.formPause?.(caseId, false)}>
            {s('formPauseDone')}
          </Button>
        </NextMark>
      </div>
    </div>
  );
}

/**
 * The GP's ATLAS panel. Order: Tidligere henvisning (Erlend), Usikkerhetsvisning
 * (place first), Hva er uklart, Informasjonsguiden, Din trygghet nå, Din
 * beslutning (not for Erlend, whose decision is the referral itself).
 */
export type GpPart = 'band' | 'tags' | 'guide' | 'confidence' | 'decision';

/** 3.8: one ATLAS part on its own, for the boxes under «Oppgaven din». */
export function AtlasPartGp({ caseId, part, variant = 'consult' }: { caseId: CaseId; part: GpPart; variant?: 'consult' | 'referral' }) {
  return <AtlasPanelGp caseId={caseId} variant={variant} only={part} />;
}

export function AtlasPanelGp({ caseId, variant, only }: { caseId: CaseId; variant: 'consult' | 'referral'; only?: GpPart }) {
  const cls = useStyles();
  const { s, t } = useLang();
  const work = useWork();
  const content = cases[caseId];
  const gp = work.gp(caseId);
  const locked = gpLocked(caseId, gp, work.formSent(caseId), work.mode === 'study' && pastDecision(work.phase(caseId)));
  const readsDraft = variant === 'referral';
  // A referral is read section by section, a note as one text (r4F-02).
  const mentioned = readsDraft ? referralCriteria(draftSections(caseId, gp, (x) => t(x))) : mentionedCriteria(t(content.gp.note.text));
  const withDecision = variant === 'consult' && caseId !== 'erlend';
  const show = (p: GpPart) => !only || only === p;
  // 3.9 (ruling B-3): «Systemets vurdering» waits for the severity questions in the form (Erlend, study).
  const held = readingHeld(work, caseId, content.gp.formPauseBeforeReading);
  const div = only ? null : <Divider />;
  return (
    <>
      {!only && <AtlasPanelHead />}
      {/* Locked controls stay readable and focusable; one line says why (G-18). */}
      {locked && (!only || only === 'band') && <p className={cls.lockedLine}>{s('lockedGp')}</p>}
      {/* In the task boxes the previous referral opens with the scale, the first part (3.8). */}
      {(!only || only === 'band') && content.gp.previousReferral && (
        <>
          <PreviousReferralCard prev={content.gp.previousReferral} source="record" />
          <Divider />
        </>
      )}
      {show('band') && <BandSection
        viewer="gp"
        own={gp.placement}
        onPlace={(v) => work.updateGp(caseId, (w) => ({ placement: v, placementFirst: w.placementFirst ?? v }))}
        reading={held ? undefined : content.gp.systemReading}
        readOnly={locked}
        notes={work.notes}
        inCard={!!only}
      />}
      {show('band') && held && <p className={cls.status} data-reading-held="">{s('readingAfterForm')}</p>}
      {div}
      {show('tags') && <div data-section="tags" data-section-done={gp.tags.length > 0 || !!gp.description?.trim() ? '' : undefined}>
        <UncertaintyTags
          tags={gp.tags}
          description={gp.description}
          disabled={locked}
          hint={s('unclearGoesWith')}
          onTags={(tags) => work.updateGp(caseId, { tags })}
          onDescription={(description) => work.updateGp(caseId, { description })}
        />
        <DesignNote id="hva-er-uklart" show={work.notes} />
      </div>}
      {div}
      {show('guide') && <section className={cls.section} aria-label={s(readsDraft ? 'guideTitle' : 'guideTitleNote')} data-section="guide">
        <h3 className={cls.h3}>{s(readsDraft ? 'guideTitle' : 'guideTitleNote')}</h3>
        <InfoGuide
          mentioned={mentioned}
          mode={readsDraft ? (gp.referral === 'sent' || locked ? 'sent' : 'draft') : 'note'}
          // 3.9.4: whether the detail was opened in this case goes with the closing form (study only, never the tour).
          onDetail={work.mode === 'study' && !work.sandbox && work.phase(caseId) === 'atlas' && !gp.decisionSaved ? () => work.updateGp(caseId, { guideDetail: true }) : undefined}
        />
        <DesignNote id="informasjonsguiden" show={work.notes} />
        {held && <FormPauseCard caseId={caseId} />}
      </section>}
      {div}
      {show('confidence') && <section className={cls.section} aria-label={s('confidenceTitle')} data-section="confidence" data-section-done={gp.confidence ? '' : undefined}>
        <ConfidenceScale
          value={gp.confidence}
          disabled={locked}
          note={s('confidenceNote')}
          onChange={(confidence) => work.updateGp(caseId, { confidence })}
        />
        <DesignNote id="trygghet" show={work.notes} />
      </section>}
      {withDecision && show('decision') && (
        <>
          {div}
          <DecisionSection caseId={caseId} />
        </>
      )}
    </>
  );
}
