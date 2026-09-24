import {
  registerDecorator,
  ValidatorConstraint,
  type ValidationOptions,
  type ValidatorConstraintInterface,
} from 'class-validator';

/**
 * Cached set of every IANA timezone identifier Node knows about.
 *
 * `Intl.supportedValuesOf('timeZone')` returns the full list
 * (~400 entries including "Africa/Lagos", "Europe/London", ...).
 * Calling it once and reusing the Set avoids rebuilding the array
 * on every validation.
 */
let cachedTimezones: Set<string> | null = null;

function getSupportedTimezones(): Set<string> {
  if (cachedTimezones === null) {
    cachedTimezones = new Set(Intl.supportedValuesOf('timeZone'));
  }
  return cachedTimezones;
}

/**
 * Rejects any string that is not a valid IANA timezone identifier.
 *
 * Why not `@IsIn([...])` with a hardcoded list: the list changes with
 * every Node release (new zones are added, deprecated ones removed),
 * and inlining 400 strings in a DTO would be unreadable. Using
 * Node's own database means the validator is correct by
 * construction.
 *
 * Why not accept arbitrary strings: an event's timezone is used for
 * display and reminders (§43). An invalid identifier silently
 * disables both - `new Intl.DateTimeFormat('Not/AZone')` throws at
 * render time in the frontend. Rejecting at the boundary is the only
 * place we can give a clear error.
 */
@ValidatorConstraint({ name: 'isIanaTimezone', async: false })
class IsIanaTimezoneConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return typeof value === 'string' && getSupportedTimezones().has(value);
  }

  defaultMessage(): string {
    return 'timezone must be a valid IANA timezone identifier, e.g. "Africa/Lagos".';
  }
}

export function IsIanaTimezone(options?: ValidationOptions) {
  return function (object: object, propertyName: string): void {
    registerDecorator({
      target: object.constructor,
      propertyName,
      options,
      validator: IsIanaTimezoneConstraint,
    });
  };
}
