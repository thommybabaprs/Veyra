#![windows_subsystem = "windows"]
use std::os::windows::process::CommandExt;
fn main() {
    let best=std::env::args().any(|a|a=="--best");
    let test = std::env::args().any(|a| a == "--check");
    let ps = std::path::PathBuf::from(std::env::var_os("SystemRoot").unwrap())
        .join("System32/WindowsPowerShell/v1.0/powershell.exe");
    let script = r#"
$ErrorActionPreference='Stop'
try {
 $pac=(Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings').AutoConfigURL
 if ($pac -notmatch '^http://127\.0\.0\.1:([0-9]{1,5})/(nexist|veyra)\.pac$') {throw 'Connect Veyra Access first.'}
 $port=[int]$Matches[1]
 $addr="http://127.0.0.1:$port"
 $base=Join-Path $env:LOCALAPPDATA 'Roblox\Versions'
 $registered=(Get-Item 'HKCU:\Software\Classes\roblox-player\shell\open\command' -ErrorAction SilentlyContinue)
 $exe=$null
 if($registered -and $registered.GetValue('') -match '^"([^"]+RobloxPlayerBeta\.exe)"'){ $exe=Get-Item -LiteralPath $Matches[1] -ErrorAction SilentlyContinue }
 if(!$exe){$exe=Get-ChildItem "$base\*\RobloxPlayerBeta.exe" | Sort-Object LastWriteTime -Descending | Select-Object -First 1}
 if(!$exe -or !$exe.FullName.StartsWith($base+'\',[StringComparison]::OrdinalIgnoreCase)){throw 'Install Roblox Player first.'}
 $sig=Get-AuthenticodeSignature -LiteralPath $exe.FullName
 if($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch '^CN=Roblox Corporation,'){throw 'Roblox signature check failed.'}
 & "$env:SystemRoot\System32\curl.exe" -q -fsS --max-time 12 --proxy $addr -o NUL https://clientsettingscdn.roblox.com/v2/client-version/WindowsPlayer
 if($LASTEXITCODE){throw 'Roblox settings are unavailable via Access.'}

 & "$env:SystemRoot\System32\curl.exe" -q -fsS --max-time 12 --retry 1 --proxy $addr -o NUL https://clientsettingscdn.roblox.com/v2/settings/application/PCDesktopClient
 if($LASTEXITCODE){throw 'Roblox desktop settings are unavailable via Access.'}
 $env:HTTPS_PROXY=$addr
 $env:HTTP_PROXY=$addr
 if($env:VEYRA_BEST -eq 'yes'){
__JOIN__
 }
 if($env:VEYRA_TEST -eq 'yes'){exit 0}
 Start-Process -FilePath $exe.FullName -WorkingDirectory $exe.DirectoryName
} catch {
 Write-Output $_.Exception.Message
 if($env:VEYRA_TEST -ne 'yes'){
 Add-Type -AssemblyName System.Windows.Forms
 [void][System.Windows.Forms.MessageBox]::Show($_.Exception.Message,'Veyra | Roblox')
 }
 exit 1
}
"#;
    let script=script.replace("__JOIN__",include_str!("quick-join.ps1"));
    let result = std::process::Command::new(ps)
        .args(["-NoProfile", "-NonInteractive", "-Command", &script])
        .env("VEYRA_BEST", if best {"yes"}else{"no"})
        .env("VEYRA_TEST", if test { "yes" } else { "no" })
        .creation_flags(0x08000000)
        .env_remove("PSModulePath")
        .status();
    if !result.is_ok_and(|s| s.success()) {
        std::process::exit(1)
    }
}
