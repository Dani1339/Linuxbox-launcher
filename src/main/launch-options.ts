/**
 * Split a Steam-style launch options string into arguments. Supports single
 * and double quotes and backslash escapes. The result is shell-quoted before
 * it is written to the launch wrapper, so metacharacters stay as game args.
 */
export function parseLaunchOptions(value: string): string[] {
  const args: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let escaped = false;
  let started = false;

  const push = (): void => {
    if (started) {
      args.push(current);
      current = '';
      started = false;
    }
  };

  for (const char of value) {
    if (escaped) {
      current += char;
      escaped = false;
      started = true;
      continue;
    }
    if (char === '\\' && quote !== "'") {
      escaped = true;
      started = true;
      continue;
    }
    if (quote) {
      if (char === quote) {
        quote = null;
      } else {
        current += char;
      }
      started = true;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      started = true;
      continue;
    }
    if (/\s/.test(char)) {
      push();
      continue;
    }
    current += char;
    started = true;
  }

  if (escaped) {
    throw new Error(
      'Las opciones de lanzamiento terminan con una barra invertida.'
    );
  }
  if (quote) {
    throw new Error(
      'Hay una comilla sin cerrar en las opciones de lanzamiento.'
    );
  }
  push();
  return args;
}
