# PromptLab Engineering Workbench

An AI-powered prompt enhancement web app using Flask + Claude API.

## Project Structure

```
promptlab/
├── app.py                  # Flask backend (routes + logic)
├── .env                    # API key (never commit this!)
├── requirements.txt        # Python dependencies
├── README.md
├── templates/
│   ├── index.html          # Main workbench UI
│   └── login.html          # Login page
└── static/
    ├── script.js           # Frontend logic (fetch + UI)
    └── style.css           # Styles + methodology themes
```

## Setup & Run

### 1. Install dependencies
```bash
pip install -r requirements.txt
```

### 2. Add your API key
Open `.env` and replace the placeholder:
```
ANTHROPIC_API_KEY=your-api-key-here
```
Get your key from: https://console.anthropic.com

### 3. Run the app
```bash
python app.py
```

### 4. Open in browser
```
http://127.0.0.1:5000
```

## Login Credentials
| Field    | Value                  |
|----------|------------------------|
| Email    | admin@promptlab.com    |
| Password | password123            |

## Methodologies
| Method       | Description                              |
|--------------|------------------------------------------|
| Rule-based   | Injects Role + Context + Format          |
| Few-shot     | Prepends example Q&A pairs              |
| Constraint   | Adds word limit + format rules           |
| Chaining     | Splits prompt into sequential steps     |
