@echo off
rem Start an ordinary Brave session with a per-launch GPU preference.
if exist "%ProgramFiles%\BraveSoftware\Brave-Browser\Application\brave.exe" (
  start "" "%ProgramFiles%\BraveSoftware\Brave-Browser\Application\brave.exe" --force-high-performance-gpu
) else (
  echo Brave was not found in Program Files.
  pause
)
