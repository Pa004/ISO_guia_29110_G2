param(
  [string]$ChromePath = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
)

$root = Split-Path -Parent $PSScriptRoot
$directories = @('docs', 'evidencias')

if (-not (Test-Path -LiteralPath $ChromePath)) {
  throw "No se encontró Chrome en $ChromePath"
}

function Export-HtmlToPdf([string]$sourcePath, [string]$target) {
  for ($attempt = 1; $attempt -le 4; $attempt++) {
    $chromeProfile = Join-Path $env:TEMP ('iso-guia-chrome-' + [guid]::NewGuid().ToString('N'))
    $source = [System.Uri]::new($sourcePath).AbsoluteUri
    $arguments = @(
      '--headless=new', '--disable-gpu', '--no-sandbox',
      "--user-data-dir=$chromeProfile", "--print-to-pdf=$target", $source
    )
    Start-Process -FilePath $ChromePath -ArgumentList $arguments -Wait -NoNewWindow | Out-Null

    for ($tick = 0; $tick -lt 20; $tick++) {
      if (Test-Path -LiteralPath $target) {
        Write-Output "PDF: $target"
        return
      }
      Start-Sleep -Milliseconds 250
    }
  }
  throw "No se generó el PDF de $sourcePath"
}

foreach ($directory in $directories) {
  Get-ChildItem -LiteralPath (Join-Path $root $directory) -Filter '*.html' | ForEach-Object {
    $target = Join-Path $_.DirectoryName ($_.BaseName + '.pdf')
    Export-HtmlToPdf -sourcePath $_.FullName -target $target
  }
}
