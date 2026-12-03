import { describe, expect, it } from 'vitest';
import { parseLaunchOptions } from './launch-options';

describe('launch options parser', () => {
  it('splits whitespace-separated arguments', () => {
    expect(parseLaunchOptions('-novid -windowed')).toEqual([
      '-novid',
      '-windowed'
    ]);
  });

  it('supports single and double quotes', () => {
    expect(
      parseLaunchOptions(`-name "Daniel Tecno" --flag='a b'`)
    ).toEqual(['-name', 'Daniel Tecno', '--flag=a b']);
  });

  it('keeps escaped spaces inside one argument', () => {
    expect(parseLaunchOptions('a\\ b')).toEqual(['a b']);
  });

  it('rejects unmatched quotes', () => {
    expect(() => parseLaunchOptions('"unclosed')).toThrow(
      /comilla sin cerrar/i
    );
  });

  it('keeps shell metacharacters as literal arguments', () => {
    expect(parseLaunchOptions('$(rm -rf /) ; echo')).toEqual([
      '$(rm',
      '-rf',
      '/)',
      ';',
      'echo'
    ]);
  });
});
