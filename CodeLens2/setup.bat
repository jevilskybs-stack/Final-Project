@echo off
echo Start Ollama before continuing.
choice /C 73 /M "Choose Qwen2.5-Coder size: 7 for 7B, 3 for 3B"
if errorlevel 2 (
 ollama pull qwen2.5-coder:3b
) else (
 ollama pull qwen2.5-coder:7b
)
if errorlevel 1 echo Check Ollama installation and connection.
pause
