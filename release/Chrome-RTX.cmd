@echo off
rem Start an ordinary Chrome session with a per-launch GPU preference.
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" --force-high-performance-gpu
) else (
  echo Chrome was not found in Program Files.
  pause
)
