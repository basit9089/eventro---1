import {
  registerDecorator,
  ValidatorConstraint,
  type ValidationArguments,
  type ValidationOptions,
  type ValidatorConstraintInterface,
} from 'class-validator';

/**
 * Cross-field validator: the decorated property must be a date string
 * strictly greater than the named sibling property.
 *
 * Used in CreateEventDto to enforce `endAt > startAt` before the
 * request reaches the service. Errors surface as a normal 400 with a
 * field-specific message, in the same shape as every other
 * validation failure.
 *
 * Both values are parsed with `new Date(...)` and checked for NaN -
 * so an unparseable date on either side counts as "not after",
 * which is the safe outcome.
 */
@ValidatorConstraint({ name: 'isAfter', async: false })
class IsAfterConstraint implements ValidatorConstraintInterface {
  validate(value: unknown, args: ValidationArguments): boolean {
    if (typeof value !== 'string') return false;

    const [relatedPropertyName] = args.constraints as [string];
    const related = (args.object as Record<string, unknown>)[
      relatedPropertyName
    ];
    if (typeof related !== 'string') return false;

    const valueDate = new Date(value);
    const relatedDate = new Date(related);
    if (
      Number.isNaN(valueDate.getTime()) ||
      Number.isNaN(relatedDate.getTime())
    ) {
      return false;
    }

    return valueDate > relatedDate;
  }

  defaultMessage(args: ValidationArguments): string {
    const [relatedPropertyName] = args.constraints as [string];
    return `${args.property} must be after ${relatedPropertyName}.`;
  }
}

export function IsAfter(property: string, options?: ValidationOptions) {
  return function (object: object, propertyName: string): void {
    registerDecorator({
      target: object.constructor,
      propertyName,
      options,
      constraints: [property],
      validator: IsAfterConstraint,
    });
  };
}
