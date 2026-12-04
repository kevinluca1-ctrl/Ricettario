// Merges suggestions into form fields without ever overwriting what the user typed
// (docs/PLAN.md 6.10, UI rules for suggestions). Pure; the form keeps the state.

/** Where a suggested value comes from; shown in the field's helper text. */
export type SuggestionSource = 'archive' | 'dictionary' | 'wikidata' | 'ai';

/**
 * One form field. `suggestedBy` is set while the value is an unconfirmed suggestion;
 * typing in the field or confirming it removes it.
 */
export type FieldState<T> = { value: T; suggestedBy?: SuggestionSource };

export type FieldStates<V> = { [K in keyof V]: FieldState<V[K]> };

/** Empty means nothing to protect: '', null, undefined or an empty list. */
export function isEmptyValue(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === 'string' && value.trim() === '') ||
    (Array.isArray(value) && value.length === 0)
  );
}

/** A field takes a suggestion when it is empty or still holds an unconfirmed suggestion. */
export function canSuggest<T>(field: FieldState<T>): boolean {
  return field.suggestedBy !== undefined || isEmptyValue(field.value);
}

/**
 * Applies the suggested values from one source. Fields the user typed or confirmed
 * keep their value; empty suggested values are ignored, so a source that knows less
 * never clears what another source suggested.
 */
export function mergeSuggestions<V>(
  fields: FieldStates<V>,
  suggestion: Partial<V>,
  source: SuggestionSource,
): FieldStates<V> {
  const next = { ...fields };
  for (const key of Object.keys(suggestion) as (keyof V)[]) {
    const value = suggestion[key];
    const field = fields[key];
    if (value === undefined || isEmptyValue(value) || !field || !canSuggest(field)) continue;
    next[key] = { value: value as V[keyof V], suggestedBy: source };
  }
  return next;
}

/** The user typed in a field: its value is theirs now. */
export function editField<V, K extends keyof V>(
  fields: FieldStates<V>,
  key: K,
  value: V[K],
): FieldStates<V> {
  return { ...fields, [key]: { value } };
}

/** Keeps a suggested value as the user's own. */
export function confirmField<V>(fields: FieldStates<V>, key: keyof V): FieldStates<V> {
  const field = fields[key];
  if (field.suggestedBy === undefined) return fields;
  return { ...fields, [key]: { value: field.value } };
}

/** "Accept all suggestions". */
export function confirmAll<V>(fields: FieldStates<V>): FieldStates<V> {
  let next = fields;
  for (const key of Object.keys(fields) as (keyof V)[]) next = confirmField(next, key);
  return next;
}

/**
 * Removes every unconfirmed suggestion, back to `empty` values; confirmed and typed
 * fields stay. Used for "remove suggestions" and before suggesting for a new title.
 */
export function clearSuggestions<V>(fields: FieldStates<V>, empty: V): FieldStates<V> {
  const next = { ...fields };
  for (const key of Object.keys(fields) as (keyof V)[]) {
    if (fields[key].suggestedBy !== undefined) next[key] = { value: empty[key] };
  }
  return next;
}

/** Fields that still show a suggestion, for the "accept all" button and its count. */
export function suggestedKeys<V>(fields: FieldStates<V>): (keyof V)[] {
  return (Object.keys(fields) as (keyof V)[]).filter(
    (key) => fields[key].suggestedBy !== undefined,
  );
}
