// --- Globals ---
let originalQuery = '';
let currentSuggestions = {};

// --- Helper Function to convert simple markdown to HTML ---
function markdownToHtml(text) {
    return text
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>') // Bold
        .replace(/\*(.*?)\*/g, '<em>$1</em>')     // Italic
        .replace(/\n/g, '<br>');                  // New lines
}

// --- Main Logic Function ---
function runQueryCompass() {
    const params = new URLSearchParams(window.location.search);
    const newQuery = params.get('q');
    
    if (newQuery && newQuery !== originalQuery) {
        originalQuery = newQuery;
        document.getElementById('query-compass-box')?.remove();
        
        chrome.runtime.sendMessage({ type: 'getAISuggestions', query: originalQuery }, (response) => {
            if (response?.status === 'success' && response.data) {
                currentSuggestions = response.data;
                injectUI(currentSuggestions);
            } else {
                console.error("Query Compass Error:", response?.message || "No data received.");
                injectErrorUI(response?.message);
            }
        });
    }
}

// --- Listener for messages from the service worker ---
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'newSearchPage') {
        runQueryCompass();
    }
});

// --- Initial Execution ---
runQueryCompass();

// --- UI Injection Functions ---
function injectUI(suggestions) {
  document.getElementById('query-compass-box')?.remove();
  document.getElementById('summary-modal')?.remove();
  createMainBox(suggestions);
  createSummaryModal();
  addSummarizeButtons();
}

function injectErrorUI(message) {
    document.getElementById('query-compass-box')?.remove();
    const errorBox = document.createElement('div');
    errorBox.id = 'query-compass-box';
    errorBox.innerHTML = `
        <div class="qc-header"><h3>Query Compass</h3></div>
        <div class="qc-content-area">
            <p class="qc-explanation error">Could not get suggestions.<br><small>${message || ''}</small></p>
        </div>
    `;
    document.body.appendChild(errorBox);
}

function createMainBox(suggestions) {
    const container = document.createElement('div');
    container.id = 'query-compass-box';
    
    // 1. HEADER
    const header = document.createElement('div');
    header.className = 'qc-header';
    header.innerHTML = `<h3>Query Compass</h3>`;
    container.appendChild(header);

    // 2. SCROLLABLE CONTENT AREA
    const contentArea = document.createElement('div');
    contentArea.className = 'qc-content-area';

    // Create the suggestions view
    const suggestionsDiv = document.createElement('div');
    suggestionsDiv.id = 'qc-suggestions-view';
    for (const category in suggestions) {
      const categoryTitle = document.createElement('div');
      categoryTitle.className = 'qc-category-title';
      categoryTitle.textContent = category.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
      suggestionsDiv.appendChild(categoryTitle);
      const list = document.createElement('ul');
      if (Array.isArray(suggestions[category])) {
        suggestions[category].forEach(item => {
          const text = (typeof item === 'object' && item.query) ? item.query : item;
          if (typeof text === 'string') {
            const listItem = document.createElement('li');
            listItem.innerHTML = `<a href="https://www.google.com/search?q=${encodeURIComponent(text)}">${text}</a>`;
            list.appendChild(listItem);
          }
        });
      }
      suggestionsDiv.appendChild(list);
    }
    contentArea.appendChild(suggestionsDiv);

    // Create the (initially empty) explanation view
    const explanationDiv = document.createElement('div');
    explanationDiv.id = 'qc-explanation-view';
    explanationDiv.style.display = 'none'; // Hide it initially
    contentArea.appendChild(explanationDiv);
    
    container.appendChild(contentArea);

    // 3. FOOTER
    const footer = document.createElement('div');
    footer.className = 'qc-footer';

    const explainButton = document.createElement('button');
    explainButton.id = 'qc-explain-btn';
    explainButton.className = 'qc-button-primary';
    explainButton.textContent = 'Explain this path';

    const backButton = document.createElement('button');
    backButton.id = 'qc-back-btn';
    backButton.className = 'qc-button-secondary';
    backButton.textContent = '← Back';
    backButton.style.display = 'none'; // Hide it initially
    
    footer.appendChild(backButton);
    footer.appendChild(explainButton);
    container.appendChild(footer);

    // 4. ADD EVENT LISTENERS
    explainButton.onclick = () => handleExplainClick();
    backButton.onclick = () => {
        explanationDiv.style.display = 'none';
        backButton.style.display = 'none';
        suggestionsDiv.style.display = 'block';
        explainButton.style.display = 'block';
    };

    document.body.appendChild(container);
}

function createSummaryModal() {
    // ... (This function remains the same as before)
    const modal = document.createElement('div');
    modal.id = 'summary-modal';
    modal.innerHTML = `
      <div class="modal-content">
        <span class="close-btn">&times;</span>
        <h3>Summary</h3>
        <p class="summary-source"></p>
        <div id="summary-text">Loading...</div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.querySelector('.close-btn').onclick = () => modal.style.display = 'none';
    window.onclick = (event) => { if (event.target == modal) modal.style.display = 'none'; };
}

function addSummarizeButtons() {
    // ... (This function remains the same as before)
    document.querySelectorAll('div.g a h3').forEach(el => {
        const link = el.parentElement;
        if (link && link.href && !link.querySelector('.summarize-btn')) {
            const button = document.createElement('button');
            button.className = 'summarize-btn';
            button.textContent = 'Summarize';
            button.onclick = (e) => {
                e.preventDefault();
                handleSummarizeClick(link.href);
            };
            el.insertAdjacentElement('afterend', button);
        }
    });
}

// --- Event Handlers ---
function handleSummarizeClick(url) {
    // ... (This function remains the same as before)
    const modal = document.getElementById('summary-modal');
    const summaryText = document.getElementById('summary-text');
    const summarySource = modal.querySelector('.summary-source');
    
    summarySource.textContent = `Source: ${url.substring(0, 70)}...`;
    modal.style.display = 'block';
    summaryText.innerHTML = '<em>Fetching and summarizing content...</em>';

    chrome.runtime.sendMessage({ type: 'getSummary', url: url }, (response) => {
        if (response?.status === 'success') {
            summaryText.innerHTML = markdownToHtml(response.data);
        } else {
            summaryText.textContent = `Error: ${response?.message || 'Could not generate summary.'}`;
        }
    });
}

function handleExplainClick() {
    const suggestionsDiv = document.getElementById('qc-suggestions-view');
    const explanationDiv = document.getElementById('qc-explanation-view');
    const explainButton = document.getElementById('qc-explain-btn');
    const backButton = document.getElementById('qc-back-btn');
    const allSuggestions = Object.values(currentSuggestions).flat();
    if (allSuggestions.length === 0) return;

    explainButton.textContent = 'Generating...';
    explainButton.disabled = true;

    chrome.runtime.sendMessage({ type: 'getExplanation', originalQuery, suggestions: allSuggestions }, (response) => {
        if (response?.status === 'success') {
            explanationDiv.innerHTML = `<p class="qc-explanation">${markdownToHtml(response.data)}</p>`;
        } else {
            explanationDiv.innerHTML = `<p class="qc-explanation error">Error: ${response?.message}</p>`;
        }
        
        // Switch the views
        suggestionsDiv.style.display = 'none';
        explainButton.style.display = 'none';
        explanationDiv.style.display = 'block';
        backButton.style.display = 'block';

        // Reset the explain button for when we come back
        explainButton.textContent = 'Explain this path';
        explainButton.disabled = false;
    });
}