; Makes Unhop-Setup-<version>.exe from a finished build. GitHub runs this for each release (.github/workflows/release.yml).
;   iscc /DAppVersion=0.3.1 tools\setup.iss
; It installs for one person, so Windows doesn't ask for an administrator. It never touches %APPDATA%\Unhop, where notes and settings are.
#ifndef AppVersion
  #error Say which version, such as /DAppVersion=0.3.1
#endif
#ifndef Built
  #define Built "..\out\Unhop"
#endif

[Setup]
; AppId is how Windows knows an update from a new app, so it must stay the same
AppId=Unhop
AppName=Unhop
AppVersion={#AppVersion}
AppVerName=Unhop {#AppVersion}
VersionInfoVersion={#AppVersion}
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
DefaultDirName={code:Home}
DisableDirPage=yes
DisableProgramGroupPage=yes
CloseApplications=no
WizardStyle=modern
SetupIconFile=..\ui\unhop.ico
UninstallDisplayIcon={app}\Unhop.exe
OutputDir=..
OutputBaseFilename=Unhop-Setup-{#AppVersion}

[InstallDelete]
; so nothing is left over from the version before
Type: filesandordirs; Name: "{app}\resources\app"

[Files]
Source: "{#Built}\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[Icons]
; the id matches app.setAppUserModelId in main.js, so notifications and the taskbar use this shortcut
Name: "{autoprograms}\Unhop"; Filename: "{app}\Unhop.exe"; AppUserModelID: "{app}\Unhop.exe"

[Run]
Filename: "{app}\Unhop.exe"; Description: "Open Unhop"; Flags: nowait postinstall skipifsilent

[Messages]
ConfirmUninstall=Remove %1 from this PC? It will close if it's open. Your notes and settings stay in %%APPDATA%%\Unhop.

[Code]
var Folder: String; // known once setup is about to start copying

// A copy made with npm run build is updated where it is, so there's never a second one.
function Home(Param: String): String;
begin
  Result := GetEnv('USERPROFILE') + '\Apps\Unhop';
  if not FileExists(Result + '\Unhop.exe') then Result := ExpandConstant('{localappdata}\Programs\Unhop');
end;

function IsOpen: Boolean;
var Code: Integer;
begin
  Result := Exec(ExpandConstant('{cmd}'), '/c tasklist /FI "IMAGENAME eq Unhop.exe" | find /I "Unhop.exe"', '', SW_HIDE, ewWaitUntilTerminated, Code) and (Code = 0);
end;

// Closing the window only hides Unhop, so it has to be ended. It saves after every change, so only a note still being typed can be lost.
function CloseUnhop: Boolean;
var Code, I: Integer;
begin
  for I := 1 to 10 do begin
    if not IsOpen then break;
    Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /IM Unhop.exe', '', SW_HIDE, ewWaitUntilTerminated, Code);
    Sleep(500);
  end;
  Result := not IsOpen;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  Result := '';
  Folder := ExpandConstant('{app}');
  if not IsOpen then exit;
  if (SuppressibleMsgBox('Unhop is open and has to close before setup can continue. If you''re writing a note, save it first.', mbInformation, MB_OKCANCEL, IDOK) <> IDOK) or not CloseUnhop then
    Result := 'Unhop is still open. Right-click it in the tray, choose Quit, then try again.';
end;

// When Unhop updates itself (lib/update.js) it adds /REOPEN=yes. It opens again even if the update failed, so you're never left without it.
procedure DeinitializeSetup;
var Code: Integer;
begin
  if (Folder <> '') and (ExpandConstant('{param:REOPEN|no}') = 'yes') and FileExists(Folder + '\Unhop.exe') and not IsOpen then
    Exec(Folder + '\Unhop.exe', '', Folder, SW_SHOWNORMAL, ewNoWait, Code);
end;

procedure CurUninstallStepChanged(Step: TUninstallStep);
begin
  if Step = usUninstall then CloseUnhop;
  if Step = usPostUninstall then begin // Start with Windows, if it was on
    RegDeleteValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run', ExpandConstant('{app}\Unhop.exe'));
    RegDeleteValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run', ExpandConstant('{app}\Unhop.exe'));
  end;
end;
