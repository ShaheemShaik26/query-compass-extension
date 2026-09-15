// --- Globals ---
let originalQuery = '';
let currentSuggestions = {};
import xbrowser from './lib/xbrowser.js';
import { getCleanTextFromHTML } from './lib/text-utils.js';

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
        
        // Check local provider availability (wasm runtime or self-host) for better UX
        xbrowser.sendRuntimeMessage({ type: 'checkProviderStatus' }, (statusResp) => {
            const hasProviders = statusResp?.status === 'success' && (statusResp.data?.selfHostAvailable || statusResp.data?.wasmAvailable);
            if (!hasProviders) {
                // No local/high-quality provider available — show setup guidance but still attempt suggestions
                injectSetupUI();
            }
            xbrowser.sendRuntimeMessage({ type: 'getAISuggestions', query: originalQuery }, (response) => {
                if (response?.status === 'success' && response.data) {
                    currentSuggestions = response.data;
                    injectUI(currentSuggestions);
                } else {
                    console.error("Query Compass Error:", response?.message || "No data received.");
                    injectErrorUI(response?.message);
                }
            });
        });
    }
}

function injectSetupUI() {
    document.getElementById('query-compass-box')?.remove();
    const container = document.createElement('div');
    container.id = 'query-compass-box';
    container.setAttribute('role', 'region');
    container.setAttribute('aria-label', 'Query Compass Setup');
    container.innerHTML = `
        <div class="qc-header"><h3>Query Compass</h3><div style="display:flex;gap:8px;align-items:center"><button id="qc-settings-btn" class="qc-button-secondary" title="Settings">⚙</button><button id="qc-close-btn" class="qc-button-secondary" title="Close">✕</button></div></div>
        <div class="qc-content-area">
            <p>To get high-quality LLM suggestions you can either run a local model server or add a small in-extension runtime.</p>
            <ul>
                <li>Run a local server (recommended): see <a href="#" id="qc-readme-link">Quick Start</a></li>
                <li>Or enable the demo runtime in the extension (for quick demo)</li>
            </ul>
            <p style="font-size:90%">The extension will still show heuristic suggestions if no local model is available.</p>
            <div style="margin-top:8px"><button id="qc-setup-download" class="qc-button-primary">Open Quick Start</button> <button id="qc-setup-demo" class="qc-button-secondary">Enable Demo Runtime</button></div>
        </div>
    `;
    document.body.appendChild(container);

    const readmeLink = document.getElementById('qc-readme-link');
    const setupBtn = document.getElementById('qc-setup-download');
    const demoBtn = document.getElementById('qc-setup-demo');
    const closeBtn = document.getElementById('qc-close-btn');

    if (readmeLink) readmeLink.onclick = (e) => { e.preventDefault(); try { window.open((chrome && chrome.runtime && chrome.runtime.getURL) ? chrome.runtime.getURL('README.md') : 'README.md', '_blank'); } catch (err) { window.open('README.md', '_blank'); } };
    if (setupBtn) setupBtn.onclick = () => { try { window.open((chrome && chrome.runtime && chrome.runtime.getURL) ? chrome.runtime.getURL('README.md') : 'README.md', '_blank'); } catch (e) { window.open('README.md', '_blank'); } };
    if (demoBtn) demoBtn.onclick = async () => {
        // Toggle the demo runtime by setting a storage flag so the service worker/adapter may prefer the demo runtime
        try { await xbrowser.setStorage({ qc_demo_runtime: true }); alert('Demo runtime enabled for this browser session. Reload the page to use it.'); } catch (e) { alert('Could not enable demo runtime.'); }
    };
    if (closeBtn) closeBtn.onclick = () => container.remove();
}

// --- Listener for messages from the service worker ---
xbrowser.onRuntimeMessage((message, sender, sendResponse) => {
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
  document.getElementById('qc-settings-modal')?.remove();
  const mainBox = createMainBox(suggestions);
  createSummaryModal();
  createSettingsModal();
  addSummarizeButtons(mainBox);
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
    container.setAttribute('role', 'region');
    container.setAttribute('aria-label', 'Query Compass');

    const closeBtn = document.createElement('button');
    closeBtn.id = 'qc-close-btn';
    closeBtn.className = 'qc-button-secondary';
    closeBtn.title = 'Close';
    closeBtn.textContent = '✕';
    closeBtn.onclick = async () => {
        container.remove();
        try { await xbrowser.setStorage({ qc_hidden: true }); } catch (e) {}
    };

    // 1. HEADER
    const header = document.createElement('div');
    header.className = 'qc-header';
    header.innerHTML = `<h3>Query Compass</h3><div style="display:flex;gap:8px;align-items:center"><button id="qc-settings-btn" class="qc-button-secondary" title="Settings">⚙</button></div>`;
    header.querySelector('#qc-settings-btn').insertAdjacentElement('afterend', closeBtn);
    container.appendChild(header);

    // 2. SCROLLABLE CONTENT AREA
    const contentArea = document.createElement('div');
    contentArea.className = 'qc-content-area';

    // Create the suggestions view
    const suggestionsDiv = document.createElement('div');
    suggestionsDiv.id = 'qc-suggestions-view';
    suggestionsDiv.setAttribute('role', 'list');
    suggestionsDiv.tabIndex = 0; // make focusable for keyboard nav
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
                        listItem.setAttribute('role', 'listitem');
                        listItem.innerHTML = `<a href="https://www.google.com/search?q=${encodeURIComponent(text)}" tabindex="0" target="_blank" rel="noopener">${text}</a>`;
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
    explainButton.setAttribute('aria-label', 'Explain why these suggestions help');

    const backButton = document.createElement('button');
    backButton.id = 'qc-back-btn';
    backButton.className = 'qc-button-secondary';
    backButton.textContent = '← Back';
    backButton.style.display = 'none'; // Hide it initially
    backButton.setAttribute('aria-label', 'Back to suggestions');
    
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

    // Settings button aria + focus
    const settingsBtn = document.getElementById('qc-settings-btn');
    if (settingsBtn) settingsBtn.setAttribute('aria-label', 'Open Query Compass settings');

        // On mobile (narrow screens) insert under the search form if possible so suggestions appear at start
        const isMobile = window.innerWidth <= 480;
        if (isMobile) {
            // Try common selectors for the Google search input/form container
            const searchForm = document.querySelector('form[action="/search"]') || document.getElementById('searchform') || document.querySelector('div[role="search"]') || document.querySelector('#search');
            if (searchForm && searchForm.parentNode) {
                // Insert after the search form so it appears near the top of results
                if (searchForm.nextSibling) searchForm.parentNode.insertBefore(container, searchForm.nextSibling);
                else searchForm.parentNode.appendChild(container);
            } else {
                // Fallback: prepend to body
                document.body.insertBefore(container, document.body.firstChild);
            }
        } else {
            // Desktop: fixed small box top-right
            document.body.appendChild(container);
        }

        // Keyboard navigation for suggestions: arrow keys move focus between links
        suggestionsDiv.addEventListener('keydown', (e) => {
            const links = Array.from(suggestionsDiv.querySelectorAll('a'));
            if (!links.length) return;
            const active = document.activeElement;
            const idx = links.indexOf(active);
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                const next = links[Math.min(links.length - 1, Math.max(0, idx + 1))];
                next.focus();
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                const prev = links[Math.max(0, idx - 1)];
                prev.focus();
            } else if (e.key === 'Enter' && active && active.tagName === 'A') {
                // let link activate normally
            }
        });

        return container;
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

function addSummarizeButtons(container) {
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

    if (!container) return;

    // Respect persisted hidden state
    (async () => {
        try {
            const items = await xbrowser.getStorage(['qc_hidden']);
            if (items && items.qc_hidden) container.remove();
        } catch (e) { /* ignore */ }
    })();

    // Escape key closes the box when focused inside
    container.addEventListener('keydown', async (e) => {
        if (e.key === 'Escape') {
            container.remove();
            try { await xbrowser.setStorage({ qc_hidden: true }); } catch (err) {}
        }
    });
}

// --- Event Handlers ---
function handleSummarizeClick(url) {
    const modal = document.getElementById('summary-modal');
    const summaryText = document.getElementById('summary-text');
    const summarySource = modal.querySelector('.summary-source');

    summarySource.textContent = `Source: ${url.substring(0, 70)}...`;
    modal.style.display = 'block';
    summaryText.innerHTML = '<em>Fetching and summarizing content...</em>';

    xbrowser.sendRuntimeMessage({ type: 'getSummary', url: url }, (response) => {
        if (response?.status === 'success') {
            const text = typeof response.data === 'string' ? response.data : JSON.stringify(response.data);
            summaryText.innerHTML = markdownToHtml(text);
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

    xbrowser.sendRuntimeMessage({ type: 'getExplanation', originalQuery, suggestions: allSuggestions }, (response) => {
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

function createSettingsModal() {
    const modal = document.createElement('div');
    modal.id = 'qc-settings-modal';
    modal.innerHTML = `
        <div class="modal-content">
            <span class="close-settings">&times;</span>
            <h3>Settings</h3>
            <label>Provider:</label>
            <select id="qc-provider-select">
                <option value="auto">Auto (on-device → self-host → heuristic)</option>
                <option value="local">On-Device (local)</option>
                <option value="selfhost">Self-hosted local server</option>
                <option value="heuristic">Heuristic + Autocomplete</option>
            </select>
            <div style="margin-top:10px">
                <label><input type="checkbox" id="qc-telemetry-checkbox"> Enable anonymous telemetry (opt-in)</label>
            </div>
            <div style="margin-top:10px">
                <button id="qc-save-settings" class="qc-button-primary">Save</button>
                <button id="qc-cancel-settings" class="qc-button-secondary">Cancel</button>
                <button id="qc-privacy-btn" class="qc-button-secondary" style="margin-left:8px">Privacy</button>
            </div>
        </div>`;
    document.body.appendChild(modal);

    const openBtn = document.getElementById('qc-settings-btn');
    const closeBtn = modal.querySelector('.close-settings');
    const saveBtn = modal.querySelector('#qc-save-settings');
    const cancelBtn = modal.querySelector('#qc-cancel-settings');

    function openModal() {
        // Load stored prefs (cross-browser)
        (async () => {
            try {
                const items = await xbrowser.getStorage(['qc_provider', 'qc_telemetry']);
                const provider = (items && items.qc_provider) ? items.qc_provider : 'auto';
                const telemetry = !!(items && items.qc_telemetry);
                modal.querySelector('#qc-provider-select').value = provider;
                modal.querySelector('#qc-telemetry-checkbox').checked = telemetry;
            } catch (e) {
                modal.querySelector('#qc-provider-select').value = 'auto';
                modal.querySelector('#qc-telemetry-checkbox').checked = false;
            }
            modal.style.display = 'block';
        })();
    }

    if (openBtn) openBtn.onclick = openModal;
    closeBtn.onclick = () => modal.style.display = 'none';
    cancelBtn.onclick = () => modal.style.display = 'none';

    const privacyBtn = modal.querySelector('#qc-privacy-btn');
    if (privacyBtn) privacyBtn.onclick = () => {
        try { const url = (chrome && chrome.runtime && chrome.runtime.getURL) ? chrome.runtime.getURL('privacy.html') : 'privacy.html'; window.open(url, '_blank'); } catch (e) { window.open('privacy.html', '_blank'); }
    };

    saveBtn.onclick = () => {
        const provider = modal.querySelector('#qc-provider-select').value;
        const telemetry = !!modal.querySelector('#qc-telemetry-checkbox').checked;
        (async () => {
            try {
                await xbrowser.setStorage({ qc_provider: provider, qc_telemetry: telemetry });
            } catch (e) { /* ignore */ }
            modal.style.display = 'none';
        })();
    };
    window.onclick = (event) => { if (event.target == modal) modal.style.display = 'none'; };
}