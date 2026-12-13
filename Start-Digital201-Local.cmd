@echo off
setlocal
set "DIGITAL201_PROJECT=%~dp0"
if not exist "%DIGITAL201_PROJECT%scripts\local-runtime.cjs" set "DIGITAL201_PROJECT=C:\Users\USER\Documents\Eminence HRIS - Copy\"
if not exist "%DIGITAL201_PROJECT%scripts\local-runtime.cjs" (
  echo Cannot find the Digital 201 project. Open this launcher from the project folder.
  pause
  exit /b 1
)
cd /d "%DIGITAL201_PROJECT%"
node "%DIGITAL201_PROJECT%scripts\local-runtime.cjs"
pause
endlocal
