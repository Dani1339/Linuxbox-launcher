import { describe, expect, it } from 'vitest';
import {
  appxPackageFamilyName,
  appxPackageFullName,
  appxPublisherId,
  parseAppxIdentity
} from './appx-package';

const manifest = `<?xml version="1.0" encoding="utf-8"?>
<Package>
  <Identity Name="Microsoft.624F8B84B80" Publisher="CN=Microsoft Corporation, O=Microsoft Corporation, L=Redmond, S=Washington, C=US" Version="3.688.109.0" ProcessorArchitecture="x64" />
  <Applications>
    <Application Id="Forzahorizon5" Executable="ForzaHorizon5.exe" />
  </Applications>
</Package>`;

describe('Appx package identity', () => {
  it('parses the identity attributes and computes the Windows publisher id', () => {
    const identity = parseAppxIdentity(manifest);
    expect(identity).toEqual({
      name: 'Microsoft.624F8B84B80',
      publisher:
        'CN=Microsoft Corporation, O=Microsoft Corporation, L=Redmond, S=Washington, C=US',
      version: '3.688.109.0',
      architecture: 'x64'
    });
    expect(identity && appxPublisherId(identity.publisher)).toBe(
      '8wekyb3d8bbwe'
    );
    expect(identity && appxPackageFamilyName(identity)).toBe(
      'Microsoft.624F8B84B80_8wekyb3d8bbwe'
    );
    expect(identity && appxPackageFullName(identity)).toBe(
      'Microsoft.624F8B84B80_3.688.109.0_x64__8wekyb3d8bbwe'
    );
  });

  it('supports single quotes and XML entities', () => {
    expect(
      parseAppxIdentity(
        "<Identity Name='Test.Game' Publisher='CN=Test &amp; Co' Version='1.2.3.4' />"
      )
    ).toMatchObject({
      name: 'Test.Game',
      publisher: 'CN=Test & Co',
      version: '1.2.3.4',
      architecture: 'x64'
    });
  });

  it('returns undefined without a complete identity', () => {
    expect(parseAppxIdentity('<Package />')).toBeUndefined();
    expect(parseAppxIdentity('<Identity Name="Test.Game" />')).toBeUndefined();
  });
});
