@echo off
setlocal
if /i "%~1"=="-AtLogon" (set "logon=-AtLogon") else (set "logon=")
powershell.exe -NoProfile -File "%~dp0verification\resend-original.ps1" -Action StartResend -StartApp %logon%
exit /b %ERRORLEVEL%
