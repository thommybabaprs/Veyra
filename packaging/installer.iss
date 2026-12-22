[Setup]
AppId=Veyra.Windows
AppName=Veyra
AppVersion=4.2.1
AppPublisher=thommybabaprs
AppPublisherURL=https://github.com/thommybabaprs/Veyra
DefaultDirName={localappdata}\Programs\Veyra
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
WizardStyle=modern
DisableProgramGroupPage=yes
DisableDirPage=no
SetupIconFile=..\Veyra.ico
UninstallDisplayIcon={app}\Veyra.exe
Compression=lzma2
SolidCompression=yes
Uninstallable=not IsPayloadTest
UsePreviousAppDir=no
CloseApplications=no
OutputDir=..\..\outputs
OutputBaseFilename=Veyra-4.2.1-Windows-x64-Setup
[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "turkish"; MessagesFile: "compiler:Languages\Turkish.isl"
[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; Flags: unchecked
[Files]
Source: "stage\veyra.exe"; DestDir: "{app}"; DestName: "Veyra.exe"; Flags: ignoreversion
Source: "stage\veyra-access.exe"; DestDir: "{app}\resources\access"; DestName: "VeyraAccess.exe"; Flags: ignoreversion
Source: "stage\veyra-roblox.exe"; DestDir: "{app}"; DestName: "VeyraRoblox.exe"; Flags: ignoreversion
Source: "stage\WebView2Loader.dll"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\resources\sound\modes.json"; DestDir: "{app}\resources\sound"; Flags: ignoreversion
Source: "..\Veyra.ico"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\LICENSE"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\THIRD-PARTY.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\README*.md"; DestDir: "{app}"; Flags: ignoreversion
[Icons]
Name: "{autoprograms}\Veyra"; Filename: "{app}\Veyra.exe"; IconFilename: "{app}\Veyra.ico"; Check: not IsPayloadTest
Name: "{autoprograms}\Roblox (Veyra)"; Filename: "{app}\VeyraRoblox.exe"; Parameters: "--best"; IconFilename: "{app}\Veyra.ico"; Check: not IsPayloadTest
Name: "{autodesktop}\Veyra"; Filename: "{app}\Veyra.exe"; IconFilename: "{app}\Veyra.ico"; Tasks: desktopicon
[Run]
Filename: "{app}\Veyra.exe"; Description: "{cm:LaunchProgram,Veyra}"; Flags: nowait postinstall skipifsilent
[Code]
function IsPayloadTest: Boolean;
begin
  Result := WizardSilent and (ExpandConstant('{param:payloadtest|0}') = '1');
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  Cmd: String;
begin
  if CurUninstallStep = usUninstall then
    if RegQueryStringValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run', 'Veyra', Cmd) then
      if CompareText(Cmd, ExpandConstant('"{app}\Veyra.exe" --autostart')) = 0 then
        RegDeleteValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run', 'Veyra');
end;
