@echo off
rem The programs for the automatic starts, into the folder given: listen.exe, d3d12.dll (stand_in.c) and its check.
setlocal
set OUT=%~f1
if not exist "%OUT%" mkdir "%OUT%"
for /f "usebackq delims=" %%i in (`"%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe" -latest -products * -property installationPath`) do set VS=%%i
call "%VS%\VC\Auxiliary\Build\vcvars64.bat" || exit /b 1
cd /d "%~dp0"
cl /nologo /EHsc /std:c++17 /W3 /D_CRT_SECURE_NO_WARNINGS /Fo"%OUT%\\" /Fe"%OUT%\listen.exe" listen.cpp /link advapi32.lib || exit /b 1
cl /nologo /LD /O2 /MT /W3 /D_CRT_SECURE_NO_WARNINGS /Fo"%OUT%\\" /Fe"%OUT%\d3d12.dll" stand_in.c /link /DEF:stand_in.def || exit /b 1
rem Linked with Windows' own import library, not with the one just made.
cl /nologo /EHsc /std:c++17 /W3 /Fo"%OUT%\\" /Fe"%OUT%\stand_in_check.exe" stand_in_check.cpp /link d3d12.lib dxgi.lib || exit /b 1
"%OUT%\stand_in_check.exe"
