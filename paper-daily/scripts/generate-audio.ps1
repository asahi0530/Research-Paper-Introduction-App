$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$speaker = [System.Speech.Synthesis.SpeechSynthesizer]::new()
$voice = $speaker.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -like 'en-*' } | Select-Object -First 1
if (-not $voice) { throw 'An installed English Windows voice is required.' }
$speaker.SelectVoice($voice.VoiceInfo.Name)
$speaker.Rate = -2
$assetDirectory = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../assets'))
[System.IO.Directory]::CreateDirectory($assetDirectory) | Out-Null
$bank = [ordered]@{}
$words = @('entity','relation','embedding','extraction','inference','scalable','corpus','tuple','prediction','translation','alignment','semantic','knowledge','graph','subject','predicate','object','ontology','evaluation','precision','recall','accuracy','similarity','threshold','representation','context','knowledge graph','relation extraction','entity alignment','semantic change')
try {
    foreach ($word in $words) {
        $wavPath = Join-Path $assetDirectory (([Guid]::NewGuid().ToString()) + '.wav')
        try {
            $speaker.SetOutputToWaveFile($wavPath)
            $speaker.Speak($word)
            $speaker.SetOutputToNull()
            $bytes = [System.IO.File]::ReadAllBytes($wavPath)
            if ($bytes.Length -lt 1000 -or [System.Text.Encoding]::ASCII.GetString($bytes,0,4) -ne 'RIFF') { throw 'Invalid audio output.' }
            $bank[$word] = [Convert]::ToBase64String($bytes)
        } finally { if (Test-Path -LiteralPath $wavPath) { Remove-Item -LiteralPath $wavPath } }
    }
    $json = @{ voice=$voice.VoiceInfo.Name; language=$voice.VoiceInfo.Culture.Name; kind='Windows synthesized English speech'; audio=$bank } | ConvertTo-Json -Depth 4 -Compress
    [System.IO.File]::WriteAllText((Join-Path $assetDirectory 'pronunciations.json'),$json,[System.Text.UTF8Encoding]::new($false))
    Write-Output ('Generated and validated ' + $bank.Count + ' English WAV clips.')
} finally { $speaker.Dispose() }
