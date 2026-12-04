import { describe, expect, it } from 'vitest';
import instrument from '../../src/content/instrument.json';
import { buildFormUrl, studyLocked } from '../../src/engine/forms';

// 3.9.3: rulings B-17 and B-18 (REVIEWS/v3.9/11-build-record.md), as corrected after check 19 (REVIEWS/v3.9/30-check19-dispositions.md).
describe('3.9.3', () => {
  const form = (key: string) => instrument.forms.find((x) => x.key === key)!;
  const items = (key: string) => form(key).pages.flatMap((p) => p.items);
  const pageOf = (key: string, id: string) => form(key).pages.findIndex((p) => p.items.some((x) => x.id === id));

  it('asks the DPS clinician about the GP\'s uncertainty on a page of its own, after the scored Kari items (DP9)', () => {
    const ids = items('S3.dps').map((x) => x.id);
    expect(ids).not.toContain('D-V1-05');
    const q = items('S3.dps').find((x) => x.id === 'FORSTA-V1')!;
    expect(q.type).toBe('longtext');
    expect(q.required).toBe(true);
    expect(q.text).toEqual({ nb: 'Var fastlegen usikker på noe i denne saken? Hvis ja: hva?', en: 'Was the GP unsure about anything in this case? If so, what?' });
    expect((q as { hint?: unknown }).hint).toEqual({ nb: 'Hvis du ikke vet, skriv «Vet ikke».', en: 'If you do not know, write ‘Do not know’.' });
    // A later page than every item a matrix row reads for Kari, so it cannot be seen while they are answered.
    for (const earlier of ['D-V1-D1', 'D-V1-B1', 'D-V1-D2', 'D-V1-B2', 'ENDRET-V1', 'HVA-V1', 'UKLART-V1']) {
      expect(pageOf('S3.dps', earlier), earlier).toBeGreaterThanOrEqual(0);
      expect(pageOf('S3.dps', earlier), earlier).toBeLessThan(pageOf('S3.dps', 'FORSTA-V1'));
    }
    // The last page holds this question and the study name, nothing else.
    expect(form('S3.dps').pages[form('S3.dps').pages.length - 1].items.map((x) => x.id)).toEqual(['FORSTA-V1', 'studienavn']);
    // It does not name the field or ATLAS, and does not take an uncertainty for granted.
    expect(q.text.nb).not.toMatch(/feltet|ATLAS|forstår/);
    expect(items('S3.fastlege').map((x) => x.id)).not.toContain('FORSTA-V1');
  });

  it('leaves the case form intros as they were in 3.9.2 (the neutral line was taken out after check 19)', () => {
    for (const f of instrument.forms.filter((x) => /^S[3457]\./.test(x.key))) {
      expect(f.intro.nb, f.key).not.toContain('like greit');
      expect(f.intro.nb, f.key).toContain('Kritikk er like nyttig som ros. Ved å sende skjemaet');
    }
  });

  it('sends the build version with the closing form, and with no other study form', () => {
    for (const key of ['S2.fastlege', 'S2.dps'] as const) {
      expect(form(key).locked).toEqual(['studienavn', 'minutter', 'detaljer', 'versjon']);
      expect(items(key).find((x) => x.id === 'versjon')?.type).toBe('locked');
    }
    const locked = studyLocked('S2', 'dps-kliniker', undefined, {}, 'Rolig elg 27', {});
    expect(locked.versjon).toBeTruthy();
    expect(buildFormUrl('https://nettskjema.no/a/1', locked, true, 'S2.dps')).toContain('LCKversjon=true');
    expect(buildFormUrl('https://nettskjema.no/a/1', studyLocked('S3', 'dps-kliniker', undefined, {}, 'Rolig elg 27', {}), true, 'S3.dps')).not.toContain('versjon');
  });
});
