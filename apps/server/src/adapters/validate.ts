import type { Capabilities, ListingInput, ValidationIssue } from './types';

/** Checks shared by every adapter: required fields and the platform's text/photo limits. */
export function validateCommon(
  input: ListingInput,
  limits: Capabilities['limits'],
  severity: 'error' | 'warning',
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!input.title.trim() && limits.titleMax > 0)
    issues.push({ field: 'title', severity: 'error', code: 'required', message: 'Add a title.' });
  if (limits.titleMax > 0 && input.title.length > limits.titleMax)
    issues.push({
      field: 'title',
      severity,
      code: 'too_long',
      message: `Title is ${input.title.length} characters; the limit is ${limits.titleMax}.`,
    });
  if (input.description.length > limits.descriptionMax)
    issues.push({
      field: 'description',
      severity,
      code: 'too_long',
      message: `Description is over the ${limits.descriptionMax.toLocaleString('en-US')}-character limit.`,
    });
  if (input.photos.length === 0)
    issues.push({
      field: 'photos',
      severity,
      code: 'required',
      message: 'Add at least one photo.',
    });
  if (input.photos.length > limits.photosMax)
    issues.push({
      field: 'photos',
      severity: 'warning',
      code: 'too_many',
      message: `Only the first ${limits.photosMax} photos will be used.`,
    });
  if (input.priceCents < 0)
    issues.push({
      field: 'price',
      severity: 'error',
      code: 'invalid',
      message: 'Price can’t be negative.',
    });
  return issues;
}
