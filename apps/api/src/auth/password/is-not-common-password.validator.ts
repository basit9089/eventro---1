import {
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator';

import { COMMON_PASSWORDS } from './common-passwords';

/**
 * Class-validator decorator: rejects passwords on the common blocklist.
 *
 * Why a decorator and not a check inside AuthService:
 *   - The failure surfaces as a normal 400 field error, same shape as
 *     every other validation failure. The client handles it uniformly.
 *   - The check runs BEFORE the request reaches the service, so no
 *     bcrypt work is spent on a password we are going to reject.
 *   - It can be composed onto any future DTO (change password, admin
 *     create user) in one line.
 *
 * The check itself duplicates the logic in PasswordService.isCommonPassword().
 * That duplication is intentional: class-validator decorators cannot use
 * NestJS dependency injection, so they cannot call into a service. The
 * cost of ten duplicated lines is lower than the cost of introducing a
 * container-aware validation pipeline.
 *
 * IMPORTANT: if the blocklist rules change, both this file and
 * PasswordService.isCommonPassword() must be updated together.
 * Both reference COMMON_PASSWORDS directly, which keeps the actual
 * list itself in one place.
 */
export function IsNotCommonPassword(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string): void {
    registerDecorator({
      name: 'isNotCommonPassword',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown): boolean {
          if (typeof value !== 'string') return false;

          const lowered = value.toLowerCase();
          if (COMMON_PASSWORDS.has(lowered)) return false;

          const withoutTrailingDigits = lowered.replace(/\d+$/, '');
          if (
            withoutTrailingDigits !== lowered &&
            COMMON_PASSWORDS.has(withoutTrailingDigits)
          ) {
            return false;
          }

          return true;
        },
        defaultMessage(args: ValidationArguments): string {
          return `${args.property} is too common. Please choose a more unique password.`;
        },
      },
    });
  };
}
