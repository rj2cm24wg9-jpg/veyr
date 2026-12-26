# What the system does to a packaged app, on Windows as from an Xbox's home screen: puts it aside, takes it up again, ends it.
# Read in by the scripts beside it. PowerShell 5.1.
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class Plm {
  [ComImport, Guid("F27C3930-8029-4AD1-94E3-3DBA417810C1"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface ISettings {
    void EnableDebugging([MarshalAs(UnmanagedType.LPWStr)] string package, [MarshalAs(UnmanagedType.LPWStr)] string debugger, IntPtr environment);
    void DisableDebugging([MarshalAs(UnmanagedType.LPWStr)] string package);
    void Suspend([MarshalAs(UnmanagedType.LPWStr)] string package);
    void Resume([MarshalAs(UnmanagedType.LPWStr)] string package);
    void TerminateAllProcesses([MarshalAs(UnmanagedType.LPWStr)] string package);
  }
  static ISettings Settings() { return (ISettings)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("B1AEC16F-2383-4852-B0E9-8F0B1DC66B4D"))); }
  public static void Suspend(string package) { Settings().Suspend(package); }
  public static void Resume(string package) { Settings().Resume(package); }
  public static void End(string package) { Settings().TerminateAllProcesses(package); }
}
'@
function Frozen($Process) {
  $Process.Refresh()
  -not ($Process.Threads | Where-Object { $_.ThreadState -ne 'Wait' -or $_.WaitReason -ne 'Suspended' })
}
function Wait-For([scriptblock]$What, [string]$Else, [int]$Seconds = 15) {
  $t = [Diagnostics.Stopwatch]::StartNew()
  while (-not (& $What)) { if ($t.Elapsed.TotalSeconds -gt $Seconds) { throw $Else }; Start-Sleep -Milliseconds 30 }
  '{0:0.0} s' -f $t.Elapsed.TotalSeconds
}
