// Methodologies dropdown state — rule_based is default and pre-selected
let selectedMethodology = "rule_based";

function toggleMethodologies() {
    const wrap = document.querySelector(".methodologies-wrap");
    const btn = document.getElementById("methodologiesBtn");
    const dropdown = document.getElementById("methodologiesDropdown");
    const isOpen = wrap.classList.toggle("is-open");
    btn.setAttribute("aria-expanded", isOpen);
    dropdown.setAttribute("aria-hidden", !isOpen);
    if (isOpen) {
        document.addEventListener("click", closeMethodologiesOnOutsideClick);
    } else {
        document.removeEventListener("click", closeMethodologiesOnOutsideClick);
    }
}

function closeMethodologiesOnOutsideClick(e) {
    const wrap = document.querySelector(".methodologies-wrap");
    if (wrap && !wrap.contains(e.target)) {
        wrap.classList.remove("is-open");
        document.getElementById("methodologiesBtn").setAttribute("aria-expanded", "false");
        document.getElementById("methodologiesDropdown").setAttribute("aria-hidden", "true");
        document.removeEventListener("click", closeMethodologiesOnOutsideClick);
    }
}

var methodologyLabels = {
    rule_based: "Role-based",
    few_shot: "Few-shot",
    constraint: "Constraint-based",
    chaining: "Prompt Chaining"
};

// Theme mapping for methodologies (rule_based = soft violet default)
const themeMap = {
    rule_based: "theme-rule-based",
    few_shot: "theme-few-shot",
    constraint: "theme-constraint",
    chaining: "theme-chaining"
};

function selectMethodology(value, optionEl) {
    selectedMethodology = value;
    document.querySelectorAll(".methodology-option").forEach(el => el.classList.remove("selected"));
    if (optionEl) optionEl.classList.add("selected");

    var btn = document.getElementById("methodologiesBtn");
    var label = methodologyLabels[value] || "Methodologies";
    btn.innerHTML = label + ' <span class="methodologies-chevron" aria-hidden="true">▾</span>';

    var themes = ["theme-rule-based", "theme-few-shot", "theme-constraint", "theme-chaining"];
    document.body.classList.remove(...themes);
    if (themeMap[value]) document.body.classList.add(themeMap[value]);

    toggleMethodologies();
}

/** Sync UI to current methodology (button label + theme). Call on page load so rule_based is pre-selected. */
function initMethodologyUI() {
    var btn = document.getElementById("methodologiesBtn");
    var label = methodologyLabels[selectedMethodology] || "Methodologies";
    btn.innerHTML = label + ' <span class="methodologies-chevron" aria-hidden="true">▾</span>';
    var themes = ["theme-rule-based", "theme-few-shot", "theme-constraint", "theme-chaining"];
    document.body.classList.remove(...themes);
    if (themeMap[selectedMethodology]) document.body.classList.add(themeMap[selectedMethodology]);
    var option = document.querySelector(".methodology-option[data-value=\"" + selectedMethodology + "\"]");
    document.querySelectorAll(".methodology-option").forEach(el => el.classList.remove("selected"));
    if (option) option.classList.add("selected");
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initMethodologyUI);
} else {
    initMethodologyUI();
}

function useTemplate(type) {
    const templates = {
        Learning: "Act as a teacher. Explain Python to a beginner using bullet points.",
        Coding: "Act as a senior developer. Write a Python program for sorting numbers.",
        Troubleshoot: "Act as a troubleshooter. Identify likely errors in the following code.",
        Writing: "Act as a writer. Write a short article about AI in simple language.",
        Summarize: "Act as a summarization assistant. Summarize the following content in simple steps. For the school students",
        Compare: "Act as an analyst. Compare two concepts in a table with pros and cons."
    };
    document.getElementById("promptInput").value = templates[type] || "";
}

function analyzePrompt() {
    const promptInput = document.getElementById("promptInput");
    const resultsDiv = document.getElementById("results");
    const analyzeBtn = document.getElementById("analyzeBtn") || document.querySelector(".analyze-btn");

    const prompt = promptInput ? promptInput.value : "";

    if (!prompt.trim()) {
        if (resultsDiv) {
            resultsDiv.style.display = "none";
        }
        return;
    }

    if (analyzeBtn) {
        analyzeBtn.disabled = true;
        analyzeBtn.innerHTML = '<span class="btn-spinner" aria-hidden="true"></span><span class="btn-spinner-label">Analyzing…</span>';
    }

    document.body.classList.add("is-loading");

    function initScoreGauges(container) {
        const scope = container || document;
        const gauges = scope.querySelectorAll(".score-gauge");

        gauges.forEach(gauge => {
            const scoreAttr = gauge.getAttribute("data-score");
            const rawScore = parseFloat(scoreAttr);
            const score = isNaN(rawScore) ? 0 : Math.max(0, Math.min(100, rawScore));

            const arc = gauge.querySelector(".score-gauge__arc");
            if (!arc) return;

            const radius = arc.r.baseVal.value;
            const circumference = 2 * Math.PI * radius;

            arc.style.strokeDasharray = `${circumference}`;
            arc.style.strokeDashoffset = `${circumference}`;

            let color = "#34d399";
            if (score < 40) {
                color = "#f87171";
            } else if (score < 70) {
                color = "#fbbf24";
            }
            gauge.style.setProperty("--gauge-color", color);

            let current = 0;
            const target = score;
            const targetOffset = circumference * (1 - target / 100);

            function animate() {
                current += (target - current) * 0.18;
                const progressOffset = circumference * (1 - current / 100);
                arc.style.strokeDashoffset = `${progressOffset}`;

                if (Math.abs(current - target) > 0.5) {
                    requestAnimationFrame(animate);
                } else {
                    arc.style.strokeDashoffset = `${targetOffset}`;
                }
            }

            requestAnimationFrame(animate);
        });
    }

    fetch("/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, methodology: selectedMethodology })
    })
        .then(res => res.json())
        .then(data => {
            if (!resultsDiv) return;

            resultsDiv.style.display = "grid";
            resultsDiv.style.gridTemplateColumns = "1fr 1fr";

            resultsDiv.innerHTML = `
            <div class="dashboard-card">
                <div class="card-header">🧠 Prompt Health</div>
                <div class="score-display">
                    <div class="score-gauge" data-score="${data.clarity_score}">
                        <svg class="score-gauge__svg" viewBox="0 0 120 120">
                            <circle class="score-gauge__track" cx="60" cy="60" r="46"></circle>
                            <circle class="score-gauge__arc" cx="60" cy="60" r="46"></circle>
                        </svg>
                        <div class="score-gauge__center">
                            <div class="score-gauge__value">${data.clarity_score}</div>
                            <div class="score-gauge__max">/ 100</div>
                        </div>
                    </div>
                    <div>
                        <div style="font-weight: 600;">Clarity Rating</div>
                        <div style="font-size: 0.8rem; color: var(--text-secondary);">${data.word_count} words analyzed</div>
                    </div>
                </div>
            </div>

            <div class="dashboard-card">
                <div class="card-header">📋 Diagnostics</div>
                <div class="feedback-item">
                    <span class="feedback-icon">👤</span>
                    <span>Detected Role: ${data.role}</span>
                </div>
                ${data.feedback.map(item => {
                    let icon = 'ℹ️';
                    if (item.includes('Perfect') || item.includes('detected') || item.includes('found') || item.includes('defined') || item.includes('specified') || item.includes('example')) icon = '✅';
                    if (item.includes('Missing') || item.includes('Add')) icon = '⚠️';
                    return `
                        <div class="feedback-item">
                            <span class="feedback-icon">${icon}</span>
                            <span>${item.trim()}</span>
                        </div>
                    `;
                }).join('')}
            </div>

            <div class="dashboard-card" style="grid-column: 1 / -1;">
                <div class="card-header" style="display: flex; justify-content: space-between; align-items: center;">
                    <span>✨ Refined Engineering Prompt</span>
                    <button class="copy-btn" onclick="copyText('#improvedPrompt')" style="position: static;">Copy</button>
                </div>
                <div class="improved-prompt-area">
                    <pre id="improvedPrompt" style="margin: 0; white-space: pre-wrap;">${data.improved_prompt}</pre>
                </div>
            </div>

            <div class="dashboard-card" style="grid-column: 1 / -1;">
                <div class="card-header">
                    <span>🔁 Original vs Enhanced Prompt</span>
                </div>
                <div class="comparison-grid">
                    <div class="comparison-box">
                        <div class="comparison-label">📝 Your Original Prompt</div>
                        <div style="color: var(--text-secondary); line-height: 1.6; font-style: italic; background: rgba(0,0,0,0.2); padding: 0.75rem; border-radius: 8px; white-space: pre-wrap;">"${data.original_prompt}"</div>
                    </div>
                    <div class="comparison-box" style="border-color: var(--secondary-accent); border-width: 2px;">
                        <div class="comparison-label">✨ Enhanced Prompt</div>
                        <div style="color: #fff; line-height: 1.6; background: rgba(255,255,255,0.05); padding: 0.75rem; border-radius: 8px; white-space: pre-wrap;">${data.improved_prompt}</div>
                        <button class="copy-btn" onclick="copyTextRaw('${data.improved_prompt.replace(/'/g, "\\'").replace(/\n/g, "\\n")}')" style="margin-top: 1rem; position: static;">Copy Result</button>
                    </div>
                </div>
            </div>
        `;

            initScoreGauges(resultsDiv);
            resultsDiv.scrollIntoView({ behavior: 'smooth' });
        })
        .catch(err => {
            console.error("Error analyzing prompt:", err);
        })
        .finally(() => {
            if (analyzeBtn) {
                analyzeBtn.disabled = false;
                analyzeBtn.textContent = "Analyze Prompt";
            }
            document.body.classList.remove("is-loading");
        });
}

function copyText(selector) {
    const text = document.querySelector(selector).textContent;
    navigator.clipboard.writeText(text).then(() => {
        const btn = event.target;
        const originalText = btn.textContent;
        btn.textContent = 'Copied!';
        setTimeout(() => btn.textContent = originalText, 2000);
    });
}

function copyTextRaw(text) {
    navigator.clipboard.writeText(text).then(() => {
        const btn = event.target;
        const originalText = btn.textContent;
        btn.textContent = 'Copied!';
        setTimeout(() => btn.textContent = originalText, 2000);
    });
}

function handleLogin(event) {
    const form = event.target;
    const emailInput = form.querySelector('input[name="email"]');
    const passwordInput = form.querySelector('input[name="password"]');
    const errorEl = document.getElementById("loginError");
    const card = document.querySelector(".login-card");

    if (!emailInput || !passwordInput || !errorEl) {
        return true;
    }

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    let message = "";
    const emailPattern = /^\S+@\S+\.\S+$/;

    if (!emailPattern.test(email)) {
        message = "Add a valid email so we know where to find you.";
    } else if (password.length < 6) {
        message = "Password needs at least 6 characters.";
    }

    if (message) {
        event.preventDefault();
        errorEl.textContent = message;
        if (card) {
            card.classList.remove("shake");
            void card.offsetWidth;
            card.classList.add("shake");
        }
        return false;
    }

    errorEl.textContent = "";
    return true;
}
