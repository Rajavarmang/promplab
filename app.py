import re
import json
from flask import Flask, render_template, request, jsonify, redirect, url_for, session
from groq import Groq
from dotenv import load_dotenv
import os
import mysql.connector
from werkzeug.security import generate_password_hash, check_password_hash

load_dotenv()
client = Groq(api_key=os.getenv("GROQ_API_KEY"))
app = Flask(__name__)
app.secret_key = "dev-secret-key"

MODEL_NAME = "llama-3.3-70b-versatile"
ROLE_MAP = {
    "programming": {
        "keywords": ["python", "java", "code", "programming", "developer"],
        "role": "programming instructor"
    },
    "medical": {
        "keywords": ["medicine", "doctor", "disease", "health", "treatment"],
        "role": "doctor"
    },
    "legal": {
        "keywords": ["law", "legal", "court", "judge", "case"],
        "role": "legal expert"
    },
    "fitness": {
        "keywords": ["fitness", "gym", "exercise", "workout", "diet", "weight", "nutrition", "muscle", "calories"],
        "role": "fitness trainer"
    }
}

# Default templates used by the frontend; if the prompt exactly matches
# one of these, we should not modify/improve it.
DEFAULT_TEMPLATES = {
    "Learning": "Act as a teacher. Explain Python to a beginner using bullet points.",
    "Coding": "Act as a senior developer. Write a Python program for sorting numbers.",
    "Troubleshoot": "Act as a troubleshooter. Identify likely errors in the following code.",
    "Writing": "Act as a writer. Write a short article about AI in simple language.",
    "Summarize": "Act as a summarization assistant. Summarize the following content in simple steps. For the school students",
    "Compare": "Act as an analyst. Compare two concepts in a table with pros and cons."
}

# Allowed methodology values for validation (rule_based = default, no extra transform)
VALID_METHODOLOGIES = ("rule_based", "few_shot", "constraint", "chaining")

METHODOLOGY_RUBRICS = {
    "rule_based": "Criteria: Role defined, Context/Audience defined, Format specified.",
    "few_shot": "Criteria: First example Q&A pair, Second example Q&A pair, final terminal question present.",
    "constraint": "Criteria: First constraint, Second constraint, Final constraint.",
    "chaining": "Criteria: Sequential steps detected (up to 5 steps)."
}

def detect_role(prompt):
    prompt_lower = prompt.lower()
    for domain in ROLE_MAP.values():
        if any(word in prompt_lower for word in domain["keywords"]):
            return domain["role"]
    return "subject expert"


# --- Rule-based methodology transforms (no LLM calls) ---


def few_shot_transform(prompt: str) -> str:
    """Prepend fixed example Q&A pairs to the user's prompt (in-context learning)."""
    examples = (
        "Example 1 — Q: Explain recursion in programming. A: Recursion is when a function calls itself until a base case is reached.\n"
        "Example 2 — Q: What is a loop? A: A loop repeats a block of code until a condition is false.\n"
        "Example 3 — Q: Define variable scope. A: Scope is where a variable is visible and can be used in the code.\n\n"
    )
    return examples + "User prompt (answer in the same style as the examples above):\n" + prompt.strip()


def constraint_transform(prompt: str) -> str:
    """Enforce rules: max length instruction, required format/keywords."""
    max_words = 200
    required_format = "bullet points"
    prompt_stripped = prompt.strip()
    word_count = len(prompt_stripped.split())
    length_note = f" [Prompt length: {word_count} words.]" if word_count > max_words else ""
    return (
        f"{prompt_stripped}\n\n"
        f"[Constraints: Response must be under {max_words} words; use {required_format}; avoid jargon.]{length_note}"
    )


def chaining_transform(prompt: str) -> str:
    """Split the prompt into subtasks and process sequentially (step-by-step chain)."""
    parts = re.split(r"\.\s+|\s+and\s+|\s+then\s+", prompt.strip(), flags=re.IGNORECASE)
    parts = [p.strip() for p in parts if p.strip()]
    if not parts:
        parts = [prompt.strip()]
    if len(parts) == 1:
        return f"Step 1 — {parts[0]}.\nStep 2 — Produce the final answer."
    chain = []
    for i, subtask in enumerate(parts, start=1):
        suffix = "." if not subtask.endswith(".") else ""
        chain.append(f"Step {i} — {subtask}{suffix}")
    chain.append(f"Step {len(parts) + 1} — Produce the final answer combining the above.")
    return "\n".join(chain)


def apply_methodology_strategy(base_improved_prompt: str, methodology: str | None) -> str:
    """Dispatch to the correct rule-based transform. Returns base prompt if methodology is rule_based, None, or unknown."""
    if methodology in (None, "rule_based"):
        return base_improved_prompt
    if methodology == "few_shot":
        return few_shot_transform(base_improved_prompt)
    if methodology == "constraint":
        return constraint_transform(base_improved_prompt)
    if methodology == "chaining":
        return chaining_transform(base_improved_prompt)
    return base_improved_prompt


METHODOLOGY_SYSTEM_PROMPTS = {
    "rule_based": "You are an expert prompt engineer. Your task is to rewrite the user prompt, not answer it. Enhance the prompt by adding a clear {role}, target audience, and output format. Do not answer the prompt — only rewrite it as a better prompt.",
    "few_shot": "You are an expert prompt engineer. Your task is to rewrite the user prompt, not answer it. Enhance the prompt using a few-shot style by adding 2 clear example Q&A pairs before the user's question. Do not answer the prompt — only rewrite it as a better prompt.",
    "constraint": "You are an expert prompt engineer. Your task is to rewrite the user prompt, not answer it. Enhance the prompt by adding 3 explicit constraints inside [Constraint: ...] tags covering word limit, format, and tone. Do not answer the prompt — only rewrite it as a better prompt.",
    "chaining": "You are an expert prompt engineer. Your task is to rewrite the user prompt, not answer it. Enhance the prompt by rewriting it as sequential Step 1, Step 2, Step 3 instructions. Do not answer the prompt — only rewrite it as a better prompt.",
}


def call_llama(prompt: str, role: str, methodology: str | None) -> str:
    method = methodology or "rule_based"
    system_prompt_template = METHODOLOGY_SYSTEM_PROMPTS.get(method, METHODOLOGY_SYSTEM_PROMPTS["rule_based"])
    system_prompt = system_prompt_template.format(role=role) if "{role}" in system_prompt_template else system_prompt_template
    try:
        response = client.chat.completions.create(
            model=MODEL_NAME,
            max_tokens=1024,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": f"Enhance this prompt:\n{prompt}"}
            ]
        )
        return response.choices[0].message.content.strip()
    except Exception as e:
        return f"[API error: {str(e)[:80]}]"


def score_prompt(prompt: str, methodology: str):
    methodology = methodology or "rule_based"
    rubric = METHODOLOGY_RUBRICS.get(methodology, METHODOLOGY_RUBRICS["rule_based"])
    
    system_prompt = f"""You are an expert prompt analyst. Your task is to analyze the user's prompt against the provided methodology rubric. Provide a clarity score (0-100), the detected role, and 3 specific feedback points.
Detect the role from the prompt and choose only from this list: programming instructor, doctor, legal expert, fitness trainer, graphic designer, content writer, data analyst, subject expert. If none match closely, return subject expert.

Rubric:
{rubric}

You must return ONLY a JSON object with this exact structure (no markdown formatting or extra text):
{{
    "clarity_score": <integer 0-100>,
    "role": "<detected role from the prompt, e.g. subject expert>",
    "feedback": ["<feedback point 1>", "<feedback point 2>", "<feedback point 3>"]
}}"""

    try:
        response = client.chat.completions.create(
            model=MODEL_NAME,
            max_tokens=300,
            temperature=0.7,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": prompt}
            ]
        )
        content = response.choices[0].message.content.strip()
        data = json.loads(content)
        return {
            "clarity_score": int(data.get("clarity_score", 0)),
            "role": str(data.get("role", "subject expert")),
            "feedback": list(data.get("feedback", []))
        }
    except Exception as e:
        return {
            "clarity_score": 0,
            "role": "subject expert",
            "feedback": [f"API Error during analysis: {str(e)[:80]}"]
        }


def get_original_response(prompt: str, role: str) -> str:
    system_prompt = f"You are a {role}. Answer clearly and helpfully."
    try:
        response = client.chat.completions.create(
            model=MODEL_NAME,
            max_tokens=300,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": prompt}
            ]
        )
        return response.choices[0].message.content.strip()
    except Exception as e:
        return ""


@app.route("/")
def home():
    if not session.get("user_email"):
        return redirect(url_for("login_get"))
    return render_template("index.html", model_name=MODEL_NAME)


@app.route("/login", methods=["GET"])
def login_get():
    return render_template("login.html")


def get_db():
    return mysql.connector.connect(
        host="localhost",
        user="root",          # your MySQL username
        password="NewPassword123!",  # your MySQL root password
        database="promptlab"
    )

@app.route("/login", methods=["POST"])
def login_post():
    email    = request.form.get("email", "").strip()
    password = request.form.get("password", "")

    db     = get_db()
    cursor = db.cursor(dictionary=True)
    cursor.execute("SELECT * FROM users WHERE email = %s", (email,))
    user = cursor.fetchone()
    cursor.close()
    db.close()

    if user and check_password_hash(user["password"], password):
        session["user_email"] = email
        return redirect(url_for("home"))

    error = "That email and password combo doesn't look right."
    return render_template("login.html", error=error, email=email)


def analyze_prompt(prompt, methodology=None):
    prompt_stripped = prompt.strip()
    words = prompt_stripped.lower().split()
    word_count = len(words)

    # CALL 1
    scoring_result = score_prompt(prompt_stripped, methodology)
    clarity_score = scoring_result.get("clarity_score", 0)
    role = scoring_result.get("role", "subject expert")
    feedback = scoring_result.get("feedback", [])

    # CALL 2
    original_response = get_original_response(prompt_stripped, role)

    # For default templates, bypass LLM enhancement to save time
    if prompt_stripped in DEFAULT_TEMPLATES.values():
        final_improved_prompt = prompt_stripped
        if not feedback:
            feedback = ["Default template detected; no improvement necessary."]
    else:
        # Build improved prompt using Role + Context + Format
        base_improved_prompt = f"Act as a {role}.\nContext: Provide a clear and detailed answer.\nFormat: Structured and easy to read.\n\n{prompt_stripped}"
        transformed_prompt = apply_methodology_strategy(base_improved_prompt, methodology)
        # CALL 3
        final_improved_prompt = call_llama(transformed_prompt, role, methodology)

    return {
        "clarity_score": clarity_score,
        "word_count": word_count,
        "feedback": feedback,
        "role": role,
        "original_prompt": prompt_stripped,
        "improved_prompt": final_improved_prompt,
        "original_response": original_response,
        "improved_response": "",
        "methodology": methodology,
    }


@app.route("/analyze", methods=["POST"])
def analyze():
    if not request.is_json:
        return jsonify({"error": "Content-Type must be application/json"}), 400

    data = request.get_json(silent=True)
    if data is None:
        return jsonify({"error": "Invalid or missing JSON body"}), 400

    prompt = data.get("prompt", "")
    if not prompt.strip():
        return jsonify({"error": "Prompt cannot be empty"}), 400

    methodology = data.get("methodology")
    if methodology and methodology not in VALID_METHODOLOGIES:
        return jsonify({
            "error": "Invalid methodology",
            "methodology": methodology,
            "valid_options": list(VALID_METHODOLOGIES),
        }), 400

    result = analyze_prompt(prompt, methodology=methodology)
    result["processed_prompt"] = result.get("improved_prompt", prompt)
    result["methodology"] = methodology

    # ── Save to history ──────────────────────────────
    try:
        db     = get_db()
        cursor = db.cursor()
        cursor.execute("""
            INSERT INTO prompt_history 
            (user_email, original_prompt, improved_prompt, methodology, clarity_score, detected_role)
            VALUES (%s, %s, %s, %s, %s, %s)
        """, (
            session.get("user_email"),
            result.get("original_prompt"),
            result.get("improved_prompt"),
            result.get("methodology"),
            result.get("clarity_score"),
            result.get("role"),
        ))
        db.commit()
        cursor.close()
        db.close()
    except Exception as e:
        print(f"History save error: {e}")
    # ─────────────────────────────────────────────────

    return jsonify(result)


@app.route("/history")
def history():
    if not session.get("user_email"):
        return redirect(url_for("login_get"))

    db     = get_db()
    cursor = db.cursor(dictionary=True)
    cursor.execute("""
        SELECT * FROM prompt_history
        WHERE user_email = %s
        ORDER BY created_at DESC
    """, (session.get("user_email"),))
    
    records = cursor.fetchall()
    cursor.close()
    db.close()

    return render_template("history.html", records=records)


@app.route("/history/delete/<int:record_id>", methods=["POST"])
def delete_history(record_id):
    if not session.get("user_email"):
        return jsonify({"error": "Unauthorized"}), 401

    try:
        db     = get_db()
        cursor = db.cursor()
        cursor.execute("""
            DELETE FROM prompt_history 
            WHERE id = %s AND user_email = %s
        """, (record_id, session.get("user_email")))
        db.commit()
        cursor.close()
        db.close()
        return jsonify({"success": True})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    app.run(debug=True)