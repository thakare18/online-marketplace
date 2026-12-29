$ErrorActionPreference = 'Stop'
$installDir = Join-Path $env:LOCALAPPDATA 'OnlineMarketplace\ai'
New-Item -ItemType Directory -Force -Path $installDir | Out-Null
function Get-VerifiedFile($Url, $Name, $ExpectedHash) {
    $target = Join-Path $installDir $Name
    if ((Test-Path -LiteralPath $target) -and (Get-FileHash -LiteralPath $target).Hash -eq $ExpectedHash) { return $target }
    $partial = "$target.download"
    curl.exe --fail --location --retry 2 $Url --output $partial
    if ($LASTEXITCODE -ne 0) { throw "Download failed for $Name" }
    if ((Get-FileHash -LiteralPath $partial).Hash -ne $ExpectedHash) { throw "Checksum mismatch for $Name" }
    Move-Item -LiteralPath $partial -Destination $target -Force
    return $target
}
$archive = Get-VerifiedFile 'https://github.com/ggml-org/llama.cpp/releases/download/b13729/llama-b13729-bin-win-cpu-x64.zip' 'runtime.zip' '3B6294CCE190079E62D8D331557991D0CE88108451F1D34B4B187679EB6E1F4A'
Expand-Archive -LiteralPath $archive -DestinationPath (Join-Path $installDir 'bin') -Force
Get-VerifiedFile 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf' 'qwen2.5-0.5b-instruct-q4_k_m.gguf' '74A4DA8C9FDBCD15BD1F6D01D621410D31C6FC00986F5EB687824E7B93D7A9DB' | Out-Null
Write-Host 'Local AI runtime and model are ready.'
