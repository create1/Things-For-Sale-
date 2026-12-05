import { CONDITION_LABELS, type Condition } from '@listonce/shared';
import { validateCommon } from '../validate';
import type { ListingInput, PlatformAdapter, PlatformInfo } from '../types';

/**
 * One generic adapter for every assisted platform (spec §7.7), parameterized by platforms.json.
 * Validation only warns: you can always post by hand. formatAssisted lands with T-025.
 */
export class AssistedAdapter implements PlatformAdapter {
  constructor(readonly info: PlatformInfo) {}
  async validate(input: ListingInput) {
    return validateCommon(input, this.info.capabilities.limits, 'warning');
  }
  mapCondition(c: Condition) {
    return CONDITION_LABELS[c];
  }
}

/** Placeholder for API platforms until their adapter ships: knows limits, can't publish yet. */
export class InfoOnlyAdapter extends AssistedAdapter {
  override async validate(input: ListingInput) {
    return validateCommon(input, this.info.capabilities.limits, 'error');
  }
}
