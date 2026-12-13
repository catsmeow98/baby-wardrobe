import { z } from 'zod';

// A field left out of the form (null) counts as empty too: the child form only sends the date it shows.
const emptyToUndefined = (v: unknown) => (v === null || (typeof v === 'string' && v.trim() === '') ? undefined : v);

/** Birth date and current size are optional. Birth date is only needed for forecasts, so we do not insist on it. */
export const childSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(80, 'Use 80 characters or fewer.'),
  birthDate: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date.')
      .refine((v) => !Number.isNaN(Date.parse(v)) && Date.parse(`${v}T00:00:00Z`) <= Date.now(), 'Birth date cannot be in the future.')
      .optional(),
  ),
  growthReference: z.preprocess(emptyToUndefined, z.enum(['girls', 'boys'], { message: 'Choose a growth reference from the list.' }).optional()),
  /** Which clothes the child wears by gender. */
  wears: z.preprocess(emptyToUndefined, z.enum(['any', 'girl', 'boy'], { message: 'Choose what they wear from the list.' }).default('any')),
  /** Color for their initials. */
  color: z.preprocess(emptyToUndefined, z.enum(['sage', 'peach', 'sky', 'lilac', 'butter', 'rose', 'mint', 'coral', 'teal', 'plum', 'sand', 'slate']).optional()),
  /** A baby on the way: the due date, used until a birth date is set. */
  dueDate: z.preprocess(emptyToUndefined, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid due date.').optional()),
  currentSizeId: z.preprocess(emptyToUndefined, z.string().uuid('Choose a size from the list.').optional()),
  /** Top of the current size range, for a child between sizes. Empty means a single size. */
  currentSizeToId: z.preprocess(emptyToUndefined, z.string().uuid('Choose a size from the list.').optional()),
});

export type ChildInput = z.infer<typeof childSchema>;
