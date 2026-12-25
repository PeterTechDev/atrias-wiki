# Preserve verified source changes

Append the absolute file URL of `scripts/opencode/checkpoint.mjs` to the OpenCode `plugin` array. This opt-in hook stays inactive unless you supply `ATRIAS_CHECKPOINT`. Set it only for the intended process. Example for PowerShell in a dedicated terminal:

```powershell
$env:ATRIAS_CHECKPOINT = @{
  files = @('src/lib/characterMedia.ts', 'src/app/characters/page.tsx')
  verifier = 'C:\checks\portrait.cjs'
} | ConvertTo-Json -Compress
```

Supply your own trusted Node verifier outside the checkout. After an edit, write or patch, the hook copies the listed files to a fresh temporary directory and runs the verifier there with that directory as its first argument. The verifier must test the copy, resolve dependencies itself, finish in 30 seconds, and exit zero only when all checks pass. It runs with your normal permissions. A temporary directory is not a sandbox.

The tool output identifies passing snapshots. Compare one with the current files before restoring any changes. The hook never restores automatically. Remove saved copies when done. A snapshot covers only the listed files. Run the full relevant tests before accepting a patch.

Run `node --test tests/checkpoint.test.mjs` to exercise preservation after a bad edit.
