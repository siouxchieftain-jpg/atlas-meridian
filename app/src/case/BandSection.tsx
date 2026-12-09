import { Button, makeStyles, tokens, typographyStyles } from '@fluentui/react-components';
import { ChevronDown20Regular, ChevronRight20Regular } from '@fluentui/react-icons';
import { useEffect, useId, useRef, useState } from 'react';
import type { Role, SystemReading } from '../content/types';
import { vocab } from '../content';
import { useLang } from '../i18n/i18n';
import { positionKey } from '../engine/placement';
import { DesignNote, ProvenanceChip } from '../patterns/basics';
import { useAtlasAnnounce } from '../patterns/announce';
import { PlacementControl, snapFraction } from '../patterns/PlacementControl';
import { UncertaintyBand } from '../patterns/UncertaintyBand';
import { band } from '../theme/constants';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  head: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  title: { ...typographyStyles.subtitle2, margin: 0 },
  reading: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    paddingInlineStart: tokens.spacingHorizontalM,
    paddingInlineEnd: tokens.spacingHorizontalS,
    paddingBlock: tokens.spacingVerticalS,
    borderRadius: tokens.borderRadiusMedium,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    position: 'relative',
    '::before': {
      content: '""',
      position: 'absolute',
      left: '-1px',
      top: '10px',
      bottom: '10px',
      width: '3px',
      borderRadius: tokens.borderRadiusCircular,
      backgroundColor: band.systemMarker.colour,
    },
    '@media (forced-colors: active)': { '::before': { backgroundColor: 'Highlight', forcedColorAdjust: 'none' } },
  },
  readingHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  readingTitle: { ...typographyStyles.body1Strong, margin: 0 },
  readingText: { ...typographyStyles.body1, margin: 0 },
  illustration: { ...typographyStyles.caption1, color: tokens.colorNeutralForeground3, margin: 0 },
  toggle: { alignSelf: 'flex-start', paddingInline: 0, minWidth: 0 },
  // B-26: «Les begrunnelsen» as a clear, larger button in ATLAS's colour, not a quiet outline.
  toggleBtn: {
    alignSelf: 'flex-start',
    border: `2px solid ${band.systemMarker.colour}`,
    color: '#4B3DB8',
    fontWeight: tokens.fontWeightSemibold,
    ':hover': { border: '2px solid #4B3DB8', color: '#3A2E99', backgroundColor: '#F1EFFD' },
    '@media (forced-colors: active)': { border: '2px solid ButtonText', color: 'ButtonText' },
  },
  placeQuiet: { maxWidth: '520px' },
  // B-26: while the case is not placed, the field in a box that draws the eye (ATLAS's colour, tinted).
  placeBox: {
    alignSelf: 'stretch',
    maxWidth: '520px',
    paddingInline: tokens.spacingHorizontalL,
    paddingBlock: tokens.spacingVerticalM,
    borderRadius: tokens.borderRadiusLarge,
    border: `2px solid ${band.systemMarker.colour}`,
    backgroundColor: '#F1EFFD',
    boxShadow: tokens.shadow4,
    '@media (forced-colors: active)': { border: '2px solid Highlight' },
  },
  reasoningText: { ...typographyStyles.body1, margin: 0, padding: '8px 12px', borderRadius: tokens.borderRadiusMedium, backgroundColor: tokens.colorNeutralBackground2 },
  waits: { ...typographyStyles.caption1, color: tokens.colorNeutralForeground3, margin: 0 },
  sentences: { display: 'flex', flexDirection: 'column', gap: '2px' },
});

/** «Systemets lesning» with its Resonnement, labelled as written for the vignette. */
export function ReadingBlock({ reading, notes }: { reading: SystemReading; notes?: boolean }) {
  const cls = useStyles();
  const { s, t } = useLang();
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={cls.reading} data-reading="">
      <div className={cls.readingHead}>
        <h4 className={cls.readingTitle}>{s('readingTitle')}</h4>
      </div>
      <p className={cls.readingText}>{t(reading.summary)}</p>
      {/* 3.8: an outlined button, not a quiet link, so the reasoning is not missed. */}
      <Button
        appearance="outline"
        size="large"
        className={cls.toggleBtn}
        icon={open ? <ChevronDown20Regular /> : <ChevronRight20Regular />}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        {open ? s('readingHide') : s('readingShow')}
      </Button>
      <p className={cls.reasoningText} id={id} hidden={!open}>
        {t(reading.reasoning)}
      </p>
      <p className={cls.illustration}>{t(vocab.band.illustration)}</p>
      <DesignNote id="systemets-lesning" show={!!notes} />
    </div>
  );
}

/**
 * Usikkerhetsvisning: the viewer places the case first (B7); only then does
 * the band show the other clinician's marker and the system's reading.
 */
export function BandSection({
  viewer,
  own,
  onPlace,
  other,
  reading,
  readOnly,
  notes,
  headingLevel = 3,
  inCard,
}: {
  viewer: Role;
  own?: number;
  onPlace?: (value: number) => void;
  /** The other clinician's placement; drawn only after the viewer has placed. */
  other?: { role: Role; value: number };
  reading?: SystemReading;
  readOnly?: boolean;
  notes?: boolean;
  headingLevel?: 2 | 3;
  /** In the ATLAS card (3.8): the card carries the caption, and the rule line says the rest; no field hint. */
  inCard?: boolean;
}) {
  const cls = useStyles();
  const { s } = useLang();
  const announce = useAtlasAnnounce();
  const rootRef = useRef<HTMLElement>(null);
  const placed = own !== undefined;
  const H = headingLevel === 2 ? 'h2' : 'h3';
  const pos = (v: number) => s(positionKey(v));
  const showOther = placed && other;
  const showSystem = placed && reading;
  // The first placement reveals the other marker and the reading: say what appeared, once,
  // from the instance on screen (the inline panel and the drawer can both be mounted).
  const wasPlaced = useRef(placed);
  useEffect(() => {
    if (placed && !wasPlaced.current && (other || reading) && rootRef.current?.offsetParent) {
      const parts = [
        other ? s(other.role === 'gp' ? 'bandOtherSentenceGp' : 'bandOtherSentenceDps', { pos: s(positionKey(other.value)) }) : '',
        reading ? s('bandSystemSentence', { pos: s(positionKey(reading.placement)) }) : '',
      ].filter(Boolean);
      announce(parts.join(' '));
    }
    wasPlaced.current = placed;
  }, [placed, other, reading, announce, s]);
  const sentence = (
    <div className={cls.sentences}>
      <span>{placed ? s('bandOwnSentence', { pos: pos(own!) }) : s('bandNotPlaced')}</span>
      {showOther && <span>{s(other!.role === 'gp' ? 'bandOtherSentenceGp' : 'bandOtherSentenceDps', { pos: pos(other!.value) })}</span>}
      {showSystem && <span>{s('bandSystemSentence', { pos: pos(reading!.placement) })}</span>}
    </div>
  );
  return (
    <section ref={rootRef} className={cls.root} aria-label={s('bandTitle')} data-section="band" data-section-done={placed ? '' : undefined}>
      <div className={cls.head}>
        <H className={cls.title}>{s('bandTitle')}</H>
        {placed && <ProvenanceChip source="own" />}
      </div>
      {/* Who places what, in one line (3.8, F21, F96). */}
      <p className={cls.waits} data-band-who="">
        {s(viewer === 'gp' ? 'bandWhoGp' : 'bandWhoDps')}
      </p>
      <UncertaintyBand
        own={own}
        other={showOther ? other : undefined}
        system={showSystem ? reading!.placement : undefined}
        legend
        noCaption={inCard}
        sentence={sentence}
        onTrackClick={!readOnly && onPlace ? (f) => onPlace(snapFraction(f)) : undefined}
      />
      {/* B-26: while the case is not placed, the field stands in a highlighted box, large. No «Trykk her»: that mark is
          only for moving on, never on a placement (3.8). One element throughout, so focus stays on the field after the choice. */}
      {!readOnly && onPlace && (
        <div className={placed ? cls.placeQuiet : cls.placeBox} data-place-box={placed ? undefined : ''}>
          <PlacementControl value={own} onChange={onPlace} hint={placed || inCard ? undefined : s('bandPlaceHint')} prominent={!placed} />
        </div>
      )}
      <DesignNote id={viewer === 'gp' ? 'band' : 'dps-band'} show={!!notes} />
      {showSystem && <ReadingBlock reading={reading!} notes={notes} />}
    </section>
  );
}

/** The compact band at the top of narrow screens, so uncertainty stays visible (G-01). */
export function CompactBand({ own, other, reading }: { own?: number; other?: { role: Role; value: number }; reading?: SystemReading }) {
  const { s } = useLang();
  const placed = own !== undefined;
  const pos = (v: number) => s(positionKey(v));
  return (
    <div
      style={{
        background: tokens.colorNeutralBackground1,
        borderRadius: tokens.borderRadiusLarge,
        boxShadow: tokens.shadow2,
        padding: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalL}`,
      }}
    >
      <UncertaintyBand
        compact
        own={own}
        other={placed ? other : undefined}
        system={placed && reading ? reading.placement : undefined}
        // Every marker drawn is named in the sentence and the legend (G-25, WCAG 1.1.1).
        legend={placed && !!(other || reading)}
        sentence={
          <span>
            {placed ? s('bandOwnSentence', { pos: pos(own!) }) : s('bandNotPlaced')}
            {placed && other ? ` ${s(other.role === 'gp' ? 'bandOtherSentenceGp' : 'bandOtherSentenceDps', { pos: pos(other.value) })}` : ''}
            {placed && reading ? ` ${s('bandSystemSentence', { pos: pos(reading.placement) })}` : ''}
          </span>
        }
      />
    </div>
  );
}
