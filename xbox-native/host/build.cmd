@echo off
rem Builds Veyrmarch.exe into the folder given. Needs Visual Studio 2022 with the C++ tools for Universal Windows apps.
setlocal
set OUT=%~f1
if not exist "%OUT%" mkdir "%OUT%"
for /f "usebackq delims=" %%i in (`"%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe" -latest -property installationPath`) do set VS=%%i
call "%VS%\VC\Auxiliary\Build\vcvarsall.bat" x64 uwp 10.0.22621.0 || exit /b 1
cd /d "%~dp0"
rem The headers show all of Windows; the linker only knows what an app may use (WindowsApp.lib).
cl /nologo /std:c++20 /EHsc /MD /O2 /W3 /permissive- /utf-8 /bigobj /MP /Zi /DUNICODE /D_UNICODE /DNOMINMAX /DWIN32_LEAN_AND_MEAN /DWINAPI_FAMILY=100 /DWINVER=0x0A00 /D_WIN32_WINNT=0x0A00 ^
  /I"%WindowsSdkDir%Include\10.0.22621.0\cppwinrt" /Fo"%OUT%\\" /Fd"%OUT%\Veyrmarch.pdb" /Fe"%OUT%\Veyrmarch.exe" ^
  app.cpp journal.cpp machine.cpp pads.cpp report.cpp ^
  /link /APPCONTAINER /SUBSYSTEM:WINDOWS /DYNAMICBASE /NXCOMPAT /DEBUG /OPT:REF /OPT:ICF /MAP:"%OUT%\Veyrmarch.map" ^
  /NODEFAULTLIB:kernel32.lib /NODEFAULTLIB:ole32.lib /NODEFAULTLIB:oleaut32.lib WindowsApp.lib d3d11.lib d3d12.lib dxgi.lib d2d1.lib dwrite.lib dxguid.lib uuid.lib || exit /b 1
