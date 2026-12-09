import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Adaptadores gravam em %LOCALAPPDATA% e %APPDATA% (launcher.ini do larp-launcher,
// launcher-config.json do VODKA): nos testes, nunca nos reais.
process.env['LOCALAPPDATA'] = mkdtempSync(join(tmpdir(), 'lvi-localappdata-'))
process.env['APPDATA'] = mkdtempSync(join(tmpdir(), 'lvi-appdata-'))
