# Puts an .ico inside an .exe, replacing the icon it came with. Used by build.js.
param([Parameter(Mandatory = $true)][string]$Exe, [Parameter(Mandatory = $true)][string]$Ico)
$ErrorActionPreference = 'Stop'
Add-Type -Namespace Unhop -Name Res -MemberDefinition @'
public delegate bool NameProc(IntPtr h, IntPtr type, IntPtr name, IntPtr p);
[DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] public static extern IntPtr LoadLibraryEx(string f, IntPtr h, uint flags);
[DllImport("kernel32.dll")] public static extern bool FreeLibrary(IntPtr h);
[DllImport("kernel32.dll", CharSet = CharSet.Unicode)] public static extern bool EnumResourceNames(IntPtr h, IntPtr type, NameProc cb, IntPtr p);
[DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] public static extern IntPtr BeginUpdateResource(string f, bool wipe);
[DllImport("kernel32.dll", SetLastError = true)] public static extern bool UpdateResource(IntPtr h, IntPtr type, IntPtr name, ushort lang, byte[] data, uint size);
[DllImport("kernel32.dll", SetLastError = true)] public static extern bool EndUpdateResource(IntPtr h, bool discard);
public static System.Collections.Generic.List<long> Groups(string f) {
  var l = new System.Collections.Generic.List<long>(); IntPtr m = LoadLibraryEx(f, IntPtr.Zero, 2); if (m == IntPtr.Zero) throw new System.ComponentModel.Win32Exception();
  EnumResourceNames(m, (IntPtr)14, (h, t, n, p) => { if (((long)n >> 16) == 0) l.Add((long)n); return true; }, IntPtr.Zero); FreeLibrary(m); return l;
}
'@
$b = [IO.File]::ReadAllBytes($Ico); $n = [BitConverter]::ToUInt16($b, 4)
$ids = @([Unhop.Res]::Groups($Exe)); if (-not $ids.Count) { $ids = @(1) }
$h = [Unhop.Res]::BeginUpdateResource($Exe, $false); if ($h -eq [IntPtr]::Zero) { throw 'Could not open the exe' }
$group = New-Object IO.MemoryStream; $group.Write($b, 0, 6); $ok = $true
for ($i = 0; $i -lt $n; $i++) {
  $o = 6 + 16 * $i; $size = [BitConverter]::ToUInt32($b, $o + 8); $at = [BitConverter]::ToUInt32($b, $o + 12); $id = 900 + $i
  $data = New-Object byte[] $size; [Array]::Copy($b, $at, $data, 0, $size)
  $ok = [Unhop.Res]::UpdateResource($h, [IntPtr]3, [IntPtr]$id, 1033, $data, $size) -and $ok
  $group.Write($b, $o, 12); $group.Write([BitConverter]::GetBytes([uint16]$id), 0, 2)
}
$g = $group.ToArray(); foreach ($x in $ids) { $ok = [Unhop.Res]::UpdateResource($h, [IntPtr]14, [IntPtr]$x, 1033, $g, $g.Length) -and $ok }
if (-not [Unhop.Res]::EndUpdateResource($h, -not $ok) -or -not $ok) { throw 'Could not write the icon' }
"Icon set ($n sizes)"
