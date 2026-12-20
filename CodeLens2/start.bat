@echo off
cd /d "%~dp0"
python -c "import sys; assert sys.version_info >= (3,9)" >nul 2>&1
if errorlevel 1 (
 py -3 review.py
) else (
 python review.py
)
pause
