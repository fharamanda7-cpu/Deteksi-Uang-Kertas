import os
import json
import numpy as np
import tensorflow as tf
from PIL import Image
from pathlib import Path
from flask import Flask, render_template, request, jsonify

app = Flask(__name__)

BASE_DIR = Path(__file__).parent
MODEL_PATH = BASE_DIR / "uang_rupiah_model.keras"
LABEL_PATH = BASE_DIR / "label_uang.json"

# Muat model dan label saat server dijalankan
model = tf.keras.models.load_model(MODEL_PATH)
with open(LABEL_PATH, "r", encoding="utf-8") as f:
    categories = json.load(f)


def preprocess_and_predict(image_file):
    image = Image.open(image_file).convert("RGB")
    width, height = image.size

    image_resized = image.resize((224, 224))
    image_array = np.array(image_resized).astype("float32")
    image_array = tf.keras.applications.mobilenet_v2.preprocess_input(image_array)
    image_array = np.expand_dims(image_array, axis=0)

    prediction = model.predict(image_array, verbose=0)[0]
    predicted_index = int(np.argmax(prediction))
    predicted_label = categories[predicted_index]
    confidence = float(prediction[predicted_index]) * 100

    prob_dict = {
        categories[i]: round(float(prediction[i]) * 100, 2)
        for i in range(len(categories))
    }

    return {
        "label": predicted_label,
        "confidence": round(confidence, 2),
        "probabilities": prob_dict,
        "resolution": f"{width} x {height} px"
    }


@app.route("/")
def index():
    return render_template("index.html", categories=categories)


@app.route("/predict", methods=["POST"])
def predict():
    if "image" not in request.files:
        return jsonify({"error": "Tidak ada berkas gambar yang dikirim."}), 400

    file = request.files["image"]
    if file.filename == "":
        return jsonify({"error": "Nama berkas kosong."}), 400

    try:
        result = preprocess_and_predict(file)
        result["filename"] = file.filename
        return jsonify(result)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=True)