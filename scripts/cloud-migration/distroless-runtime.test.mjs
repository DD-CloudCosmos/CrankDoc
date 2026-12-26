import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const digest = 'sha256:c1d567fe26771fdc8e105374fd74518b8c0b0835854e50002155f8bf0c5b3136';
for (const file of ['Dockerfile.gcp','Dockerfile.maintenance','Dockerfile.reference']) {
  test(file+' uses the signed, pinned shell-free nonroot runtime', () => {
    const source=readFileSync(new URL('../../'+file,import.meta.url),'utf8');
    assert.match(source,new RegExp('FROM gcr\\.io/distroless/cc-debian13:nonroot@'+digest+' AS runtime'));
    const runtime=source.split(' AS runtime\n')[1];
    assert.match(runtime,/^USER 65532:65532$/m);
    assert.ok(runtime.includes('COPY --from='));
    assert.ok(runtime.includes('process.getuid()!==65532'));
    assert.ok(runtime.includes("'/usr/bin/perl'"));
    assert.ok(runtime.includes("'/bin/sh'"));
    assert.ok(runtime.includes('rootCertificates.length'));
    for (const line of runtime.split('\n').filter(l=>l.startsWith('RUN '))) assert.match(line,/^RUN \[/);
    assert.doesNotMatch(runtime,/apt-get\s+(install|upgrade)|npm\s+ci|groupadd|useradd/);
  });
}
