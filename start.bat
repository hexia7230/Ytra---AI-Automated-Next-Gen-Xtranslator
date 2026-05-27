@echo off
cd /d "%~dp0"

if not exist "venv\Scripts\activate.bat" (
    echo Creating venv...
    python -m venv venv
)
call venv\Scripts\activate.bat

echo Installing requirements...
pip install -q flask requests huggingface_hub
pip install -q llama-cpp-python --extra-index-url https://abetlen.github.io/llama-cpp-python/whl/cpu --prefer-binary

echo Downloading model if needed (first run only)...
python download_setup.py

echo Starting...
start http://127.0.0.1:5000
python app.py
pause
