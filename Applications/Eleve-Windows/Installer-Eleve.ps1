# A distribuer avec le ZIP officiel, dans le contexte du compte destinataire.
# Aucun droit eleve. Aucune inscription au demarrage ni modification de Live.
[CmdletBinding()]
param([string]$Archive = (Join-Path $PSScriptRoot 'Studio-Link-0.1.4-student-win32-x64.zip'), [switch]$Telecharger)
$ErrorActionPreference = 'Stop'
$expected = 'bdd7d9e9034dac92b3c37ab0c0bf9416b6d8c83e45b067a956b676a2ceac0784'
$root = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'StudioLink'
$destination = Join-Path $root 'Eleve-0.1.4'
$title = 'Studio Link ' + [char]0xC9 + 'l' + [char]0xE8 + 've'
$relative = "$title-win32-x64\$title.exe"
$program = Join-Path $destination $relative
if (-not (Test-Path -LiteralPath $destination)) {
    $stage = Join-Path $root ([guid]::NewGuid().ToString())
    New-Item -ItemType Directory -Path $stage -Force | Out-Null
    try {
        $copy = Join-Path $stage 'StudioLink.zip'
        if ($Telecharger) {
            $url = 'https://media.githubusercontent.com/media/cianreid29-collab/Studio-Link/dev/Applications/Eleve-Windows/Studio-Link-0.1.4-student-win32-x64.zip'
            Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $copy
        } else {
            Copy-Item -LiteralPath $Archive -Destination $copy
        }
        if ((Get-FileHash -LiteralPath $copy -Algorithm SHA256).Hash -ne $expected) {
            throw 'ZIP incorrect. Utiliser le lien direct du dossier Eleve-Windows sur GitHub.'
        }
        $extract = Join-Path $stage 'package'
        Expand-Archive -LiteralPath $copy -DestinationPath $extract
        if (-not (Test-Path -LiteralPath (Join-Path $extract $relative) -PathType Leaf)) {
            throw 'Executable manquant.'
        }
        [IO.Directory]::Move($extract, $destination)
    } finally {
        Remove-Item -LiteralPath $stage -Recurse -Force
    }
}
if (-not (Test-Path -LiteralPath $program -PathType Leaf)) { throw 'Installation incomplete.' }
$menu = [Environment]::GetFolderPath('Programs')
$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $menu "$title.lnk"))
$shortcut.TargetPath = $program
$shortcut.WorkingDirectory = Split-Path -LiteralPath $program
$shortcut.Save()
Write-Output $program
