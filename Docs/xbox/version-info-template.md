# Version info 0.1.N.0

Copy this to `versions/<version>.md` for each package, put the version in the heading, and leave nothing blank: write
"not tested" or "unknown". Upload it unchanged (not converted to a Google Doc) as `Version info <version>.txt`. The
release audit reads the heading, the Run result and thumbprint rows, and the Files table.

| Field | Value |
| --- | --- |
| Version (`0.1.N.0`) | |
| Built (date, UTC) | |
| Branch and commit | |
| Workflow name, run number and run id | |
| Workflow run link | |
| Artifact name, id and zip SHA-256 | |
| Validator result (passed/total) and validator commit | |
| Run result | |
| Replaces version | |
| Why a new package (shell or bridge change) | |
| Certificate SHA-1 thumbprint | |
| Certificate expires | |

Do not try to install a package after its certificate has expired, and do not change the console's clock to get round it.

## Files

| File | Bytes | SHA-256 |
| --- | --- | --- |
| Veyrmarch_0.1.N.0_x64.msix | | |
| Microsoft.… (one row each) | | |
| Veyrmarch_0.1.N.0_x64.cer | | |
| INSTALL.txt | | |

Checked that the folder holds no `.pfx`, `.pvk`, `.p12`, `.key`, `.pem`, `.snk` or `.env`: yes / no

## On the console

| Check | Result |
| --- | --- |
| Console model and OS version | |
| Installed over the previous version without uninstalling | |
| Runs as a game (no "running as an app" screen) | |
| Report box says GPU / SOFTWARE / UNKNOWN | |
| Frames a second, title screen / Hearthfen | |
| Shell memory used and limit | |
| Picture reaches every edge | |
| Sound: effects / music | |
| Every controller button once | |
| B never closes the game | |
| Controller off and on: pauses and resumes | |
| Save still there after relaunch / update / console restart | |
| Tested by, and date | |
