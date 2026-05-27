import os
import sys
import subprocess

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
MODELS_DIR = os.path.join(SCRIPT_DIR, "models")

def setup_model():
    os.makedirs(MODELS_DIR, exist_ok=True)
    try:
        from huggingface_hub import hf_hub_download
    except ImportError:
        subprocess.check_call([sys.executable, "-m", "pip", "install", "huggingface_hub"])
        from huggingface_hub import hf_hub_download

    filename = "gemma-4-E4B-it-Q4_K_M.gguf"
    local_path = os.path.join(MODELS_DIR, filename)
    if os.path.exists(local_path):
        print(f"Model exists: {local_path}")
        return local_path

    print(f"Downloading {filename} ...")
    hf_hub_download(
        repo_id="ggml-org/gemma-4-E4B-it-GGUF",
        filename=filename,
        local_dir=MODELS_DIR,
        local_dir_use_symlinks=False
    )
    print("Model downloaded.")
    return local_path

if __name__ == "__main__":
    setup_model()
    print("SETUP COMPLETE")
