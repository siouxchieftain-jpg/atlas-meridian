import { describe, expect, it } from 'vitest';
import { allCasesDone, casesDone, coreCases, currentCase, partOf } from '../../src/study/parts';
import { forRole } from '../../src/state/study';
import { CASE_FORM, STEP_ORDER, type StudyState } from '../../src/state/types';
import { STEP_CASE } from '../../src/engine/forms';

/** The smallest state the helpers read. */
const state = (roleChoice: StudyState['roleChoice'], done: string[]): StudyState =>
  ({ roleChoice, phase: Object.fromEntries(done.map((c) => [c, 'done'])) }) as unknown as StudyState;

describe('Torbjørn is the GP\'s fourth core case (3.9, ruling B-1)', () => {
  it('gives the GP four cases and DPS three, in the study\'s order', () => {
    expect(coreCases('gp')).toEqual(['kari', 'erlend', 'astrid', 'torbjorn']);
    expect(coreCases('dps')).toEqual(['kari', 'erlend', 'astrid']);
  });

  it('puts the step after Astrid and before the closing form, in part 2', () => {
    expect(STEP_ORDER.indexOf('torbjorn')).toBe(STEP_ORDER.indexOf('astrid') + 1);
    expect(STEP_ORDER.indexOf('helhet')).toBe(STEP_ORDER.indexOf('torbjorn') + 1);
    expect(partOf('torbjorn')).toBe(2);
    expect(partOf('helhet')).toBe(3);
  });

  it('ties the case to its form, S7, both ways', () => {
    expect(CASE_FORM.torbjorn).toBe('S7');
    expect(STEP_CASE.S7).toBe('torbjorn');
  });

  it('never stops a DPS participant at Torbjørn', () => {
    expect(forRole('torbjorn', 'dps-kliniker')).toBe('helhet');
    expect(forRole('torbjorn', 'fastlege')).toBe('torbjorn');
    expect(forRole('astrid', 'dps-kliniker')).toBe('astrid');
  });

  it('counts the cases done against the role\'s own list', () => {
    const gp = state('fastlege', ['kari', 'erlend', 'astrid']);
    expect(casesDone(gp)).toBe(3);
    expect(allCasesDone(gp)).toBe(false);
    expect(currentCase(gp)).toBe('torbjorn');
    const dps = state('dps-kliniker', ['kari', 'erlend', 'astrid']);
    expect(allCasesDone(dps)).toBe(true);
    expect(currentCase(dps)).toBeUndefined();
  });
});
