import os
import xml.etree.ElementTree as ET
from flask import Flask, request, jsonify, render_template

app = Flask(__name__)
app.config['SEND_FILE_MAX_AGE_DEFAULT'] = 0

CURRENT_XML_TREE = None
CURRENT_XML_PATH = None
STRINGS_DICT = {}

# Lazy load LLM in process
_llm_instance = None

def get_llm():
    global _llm_instance
    if _llm_instance is None:
        from llama_cpp import Llama
        model_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models", "gemma-4-E4B-it-Q4_K_M.gguf")
        if not os.path.exists(model_path):
            raise FileNotFoundError(f"Model file not found at {model_path}. Please run start.bat first.")
        # Load the model locally using llama-cpp-python
        _llm_instance = Llama(
            model_path=model_path,
            n_ctx=4096,
            n_threads=4,
            verbose=False
        )
    return _llm_instance

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/load', methods=['POST'])
def load_xml():
    global CURRENT_XML_TREE, CURRENT_XML_PATH, STRINGS_DICT
    data = request.json
    path = data.get('path', '')
    if not os.path.exists(path):
        return jsonify({'error': 'File not found'}), 404
    try:
        tree = ET.parse(path)
        CURRENT_XML_TREE = tree
        CURRENT_XML_PATH = path
        root = tree.getroot()
        strings = []
        STRINGS_DICT.clear()
        for idx, string_elem in enumerate(root.findall('.//String')):
            edid = string_elem.find('EDID').text if string_elem.find('EDID') is not None else ''
            rec = string_elem.find('REC').text if string_elem.find('REC') is not None else ''
            source = string_elem.find('Source').text if string_elem.find('Source') is not None else ''
            dest = string_elem.find('Dest').text if string_elem.find('Dest') is not None else ''
            STRINGS_DICT[idx] = string_elem
            if source and len(source.strip()) > 0:
                strings.append({'id': idx, 'edid': edid, 'rec': rec, 'source': source, 'dest': dest})
        return jsonify({'success': True, 'total': len(strings), 'strings': strings})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/save', methods=['POST'])
def save_xml():
    global CURRENT_XML_TREE, CURRENT_XML_PATH
    if not CURRENT_XML_TREE or not CURRENT_XML_PATH:
        return jsonify({'error': 'No XML loaded'}), 400
    data = request.json
    save_path = data.get('path', CURRENT_XML_PATH)
    updates = data.get('updates', [])
    try:
        for update in updates:
            idx = update.get('id')
            new_dest = update.get('dest', '')
            if idx in STRINGS_DICT:
                dest_elem = STRINGS_DICT[idx].find('Dest')
                if dest_elem is not None:
                    dest_elem.text = new_dest
        CURRENT_XML_TREE.write(save_path, encoding='utf-8', xml_declaration=True)
        return jsonify({'success': True, 'path': save_path})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/translate', methods=['POST'])
def translate():
    data = request.json
    text = data.get('text', '')
    prompt = data.get('prompt', '')
    direction = data.get('direction', 'en_to_jp')
    if not text:
        return jsonify({'error': 'No text provided'}), 400

    if direction == 'en_to_jp':
        system_prompt = f"You are a professional translator for a fantasy RPG game. Translate the following English text to Japanese. Output ONLY the translated text. No explanation, no commentary. {prompt}"
    else:
        system_prompt = f"You are a professional translator for a fantasy RPG game. Translate the following Japanese text to English. Output ONLY the translated text. No explanation, no commentary. {prompt}"

    try:
        llm = get_llm()
    except Exception as e:
        import traceback
        return jsonify({'error': f'Model load failed: {str(e)}', 'trace': traceback.format_exc()}), 500

    try:
        response = llm.create_chat_completion(
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": text}
            ],
            temperature=0.3,
            max_tokens=512
        )
        translated_text = response['choices'][0]['message']['content']
        return jsonify({'success': True, 'translated': translated_text.strip()})
    except Exception as e:
        import traceback
        return jsonify({'error': f'Inference failed: {str(e)}', 'trace': traceback.format_exc()}), 500

@app.route('/api/status', methods=['GET'])
def status():
    model_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'models', 'gemma-4-E4B-it-Q4_K_M.gguf')
    model_exists = os.path.exists(model_path)
    model_loaded = _llm_instance is not None
    return jsonify({'model_exists': model_exists, 'model_loaded': model_loaded, 'model_path': model_path})

if __name__ == '__main__':
    # use_reloader=False is CRITICAL: prevents Flask from starting a second process
    # which would cause the model to be loaded twice and run out of memory
    app.run(host='127.0.0.1', port=5000, debug=False, use_reloader=False)
