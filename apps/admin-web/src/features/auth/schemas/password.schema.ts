import { z } from 'zod'

type Translate = (key: string) => string

/** Mirrors contracts/admin `StaffPasswordLogin`; the API has the final say. */
export function createPasswordLoginSchema(t: Translate) {
  return z.object({
    email: z
      .string()
      .trim()
      .min(1, { message: t('login.errors.emailRequired') })
      .email({ message: t('login.errors.emailInvalid') })
      .max(254, { message: t('login.errors.emailInvalid') }),
    password: z
      .string()
      .min(1, { message: t('login.errors.passwordRequired') })
      .max(128, { message: t('password.errors.tooLong') }),
  })
}

export type PasswordLoginValues = z.infer<
  ReturnType<typeof createPasswordLoginSchema>
>

/** Mirrors contracts/admin `StaffPasswordChange`: 12 to 128 characters. */
export function createPasswordChangeSchema(t: Translate, hasPassword: boolean) {
  return z
    .object({
      currentPassword: hasPassword
        ? z.string().min(1, { message: t('password.errors.currentRequired') })
        : z.string(),
      newPassword: z
        .string()
        .min(12, { message: t('password.errors.tooShort') })
        .max(128, { message: t('password.errors.tooLong') }),
      confirmPassword: z.string(),
    })
    .refine((values) => values.newPassword === values.confirmPassword, {
      path: ['confirmPassword'],
      message: t('password.errors.mismatch'),
    })
}

export type PasswordChangeValues = z.infer<
  ReturnType<typeof createPasswordChangeSchema>
>
