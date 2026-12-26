import { execFile } from 'node:child_process'

export const canReadLocally = () => process.platform === 'win32' && process.env.WIKI_LOCAL_LOOPBACK === '1'

// Only this fixed command is executable. Text is passed over stdin, never interpolated.
const script = `
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$text=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::ReadLine()))
$speaker=New-Object System.Speech.Synthesis.SpeechSynthesizer
$stream=New-Object System.IO.MemoryStream
try {
  $voices=$speaker.GetInstalledVoices().VoiceInfo | Where-Object { $_.Culture.Name -eq 'pt-BR' }
  $voice=$voices | Sort-Object { $_.Gender -ne 'Male' } | Select-Object -First 1
  if(!$voice){throw 'Sem voz em português'}
  $speaker.SelectVoice($voice.Name)
  $speaker.SetOutputToWaveStream($stream)
  $speaker.Speak($text)
  $speaker.SetOutputToNull()
  [Console]::Write([Convert]::ToBase64String($stream.ToArray()))
} finally { $speaker.Dispose();$stream.Dispose() }
`
export async function windowsSpeech(text: string): Promise<string | null> {
  if (!canReadLocally()) return null
  return new Promise((resolve) => {
    const child = execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
      { windowsHide: true, timeout: 20000, maxBuffer: 12 * 1024 * 1024, encoding: 'utf8' },
      (err, out) => resolve(!err && out.startsWith('UklG') ? 'data:audio/wav;base64,' + out : null),
    )
    child.stdin?.on('error', () => resolve(null))
    child.stdin?.end(Buffer.from(text).toString('base64') + '\n')
  })
}
