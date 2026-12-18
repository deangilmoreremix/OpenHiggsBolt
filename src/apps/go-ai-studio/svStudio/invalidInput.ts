/**
 * Marks a field whose draft cannot be sent (for example JSON that does not parse). It is not the same as a cleared
 * field, which sends nothing on purpose, so both Generate buttons refuse to run while any field holds it.
 */
export const INVALID_INPUT = Object.freeze({ invalidInput: true });

export const isInvalidInput = (value: unknown): boolean => value === INVALID_INPUT;

export const hasInvalidInput = (values: Record<string, unknown>): boolean =>
  Object.values(values).some(isInvalidInput);

export const withoutInvalidInput = (values: Record<string, unknown>): Record<string, unknown> => {
  if (!hasInvalidInput(values)) return values;
  return Object.fromEntries(Object.entries(values).filter(([, v]) => !isInvalidInput(v)));
};
