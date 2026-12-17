const PLACEHOLDER = /\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/g;

export type TemplateVars = Record<string, string | number>;

/**
 * Variables written once per language (`title__en`, `title__ar`) are read as `title` in
 * the recipient's language, so both templates keep the same placeholders (broadcasts).
 */
export function localizeVars(vars: TemplateVars, locale: 'en' | 'ar'): TemplateVars {
  const out: TemplateVars = { ...vars };
  const suffix = `__${locale}`;
  for (const [key, value] of Object.entries(vars)) {
    if (key.endsWith(suffix)) out[key.slice(0, -suffix.length)] = value;
  }
  return out;
}

/** The variable names a template uses, sorted and without repeats. */
export function placeholdersOf(template: string): string[] {
  return [...new Set([...template.matchAll(PLACEHOLDER)].map((match) => match[1]))].sort();
}

/**
 * Fills `{{name}}` placeholders. A missing variable is a bug in the catalog or the
 * handler, so it throws instead of sending a half-filled message.
 */
export function renderTemplate(template: string, vars: TemplateVars): string {
  return template.replace(PLACEHOLDER, (_, name: string) => {
    const value = vars[name];
    if (value === undefined || value === null) throw new Error(`Template variable "${name}" is missing`);
    return String(value);
  });
}
