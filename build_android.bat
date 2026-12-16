@echo off
call npm.cmd --prefix "%~dp0." run build:android
exit /b %errorlevel%
