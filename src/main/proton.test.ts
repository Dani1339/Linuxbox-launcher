import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  compareProtonNames,
  parseProtonDisplayName,
  pickDefaultProton,
  ProtonService,
  type ProtonVersion
} from './proton';

function proton(name: string, isGE = false): ProtonVersion {
  return {
    id: `/tools/${name}`,
    name,
    path: `/tools/${name}/proton`,
    directory: `/tools/${name}`,
    isGE
  };
}

describe('Proton discovery', () => {
  it('reads display names from compatibilitytool.vdf', () => {
    expect(
      parseProtonDisplayName(
        '"compatibilitytools" { "compat_tools" { "x" { "display_name" "GE-Proton11-12" } } }'
      )
    ).toBe('GE-Proton11-12');
    expect(parseProtonDisplayName('nothing')).toBeUndefined();
  });

  it('compares numeric Proton versions and Latest aliases', () => {
    expect(compareProtonNames('GE-Proton11-12', 'GE-Proton11-5')).toBeGreaterThan(
      0
    );
    expect(compareProtonNames('GE-Proton11-12', 'Proton-GE Latest')).toBeGreaterThan(
      0
    );
  });

  it('defaults to the newest GE-Proton', () => {
    const versions = [
      proton('Proton-CachyOS Latest'),
      proton('GE-Proton11-6-x86_64', true),
      proton('GE-Proton11-12-x86_64', true),
      proton('Proton-GE Latest', true)
    ];
    expect(pickDefaultProton(versions)?.name).toBe('GE-Proton11-12-x86_64');
  });

  it('scans compatibilitytools.d and validates the proton script', async () => {
    const root = await fs.mkdtemp(
      path.join(os.tmpdir(), 'linuxbox-proton-')
    );
    try {
      const tool = path.join(root, 'GE-Proton11-12-x86_64');
      await fs.mkdir(tool);
      await fs.writeFile(path.join(tool, 'proton'), '#!/bin/sh\n');
      await fs.chmod(path.join(tool, 'proton'), 0o755);
      await fs.writeFile(
        path.join(tool, 'compatibilitytool.vdf'),
        '"display_name" "GE-Proton11-12-x86_64"'
      );
      await fs.mkdir(path.join(root, 'not-a-tool'));

      const service = new ProtonService({ root });
      const versions = await service.refresh();
      expect(versions).toHaveLength(1);
      expect(versions[0]).toMatchObject({
        name: 'GE-Proton11-12-x86_64',
        isGE: true
      });
      expect(service.default()?.name).toBe('GE-Proton11-12-x86_64');
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });
});
