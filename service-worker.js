// Import the API key from our secret config file
import { GEMINI_API_KEY } from './config.js';

// --- Reusable Cloud AI Fallback Function ---
async function callCloudGemini(prompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`;
  
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        safetySettings: [
            { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
            { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
            { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
            { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' },
        ]
      }),
    });

    if (!response.ok) {
      const errorBody = await response.json();
      throw new Error(`API Error: ${response.status} - ${errorBody.error.message}`);
    }

    const data = await response.json();
    return data?.candidates?.[0]?.content?.parts?.[0]?.text || '';

  } catch (error) {
    console.error("Cloud Gemini API call failed:", error);
    throw new Error("Could not connect to the cloud AI service.");
  }
}

// SIMPLIFIED HELPER: Use DOMParser directly in the service worker
function getCleanTextFromHTML(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const article = doc.querySelector('article') || doc.querySelector('main') || doc.body;
  return article.innerText;
}

// ROBUST FUNCTION: Extracts a JSON object from a string
function extractJson(str) {
  const match = str.match(/\{[\s\S]*\}/);
  if (match) {
    return JSON.parse(match[0]);
  }
  throw new Error("No valid JSON object found in the AI response.");
}

// --- Main Message Listener with Hybrid Logic ---
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Route 1: Get Search Suggestions (Hybrid)
  if (message.type === 'getAISuggestions') {
    (async () => {
      try {
        let resultText;
        const prompt = `You are a helpful research assistant. A user has just searched for: "${message.query}". Based on this query, generate 3-5 potential next search queries. Categorize them into "Deepen the Topic", "Broaden the Topic", and "Practical Application". Provide the output as a clean JSON object ONLY. Do not add any other text or markdown. Example format: { "Deepen the Topic": ["query 1", "query 2"], "Broaden the Topic": ["query 3"] }`;

        if ('LanguageModel' in self && await LanguageModel.availability() === 'available') {
          console.log("Using On-Device AI for suggestions...");
          const session = await LanguageModel.create();
          resultText = await session.prompt(prompt);
          session.destroy();
        } else {
          console.log("On-Device AI unavailable. Falling back to Cloud AI for suggestions...");
          resultText = await callCloudGemini(prompt);
        }
        const jsonData = extractJson(resultText);
        sendResponse({ status: 'success', data: jsonData });
      } catch (e) {
        sendResponse({ status: 'error', message: e.message });
      }
    })();
    return true;
  }

  // Route 2: Get a Page Summary (Hybrid)
  else if (message.type === 'getSummary') {
    (async () => {
      try {
        const response = await fetch(message.url);
        const html = await response.text();
        const cleanText = getCleanTextFromHTML(html);

        if (cleanText.length < 100) {
           sendResponse({ status: 'error', message: 'Page content is too short.' });
           return;
        }
        let summary;
        const prompt = `Provide a short, key-points summary of the following text, formatted with '*' for bullet points:\n\n${cleanText}`;
        if ('Summarizer' in self && await Summarizer.availability() === 'available') {
          summary = (await (await Summarizer.create({ type: 'key-points', length: 'short' })).summarize(cleanText)).destroy();
        } else {
          summary = await callCloudGemini(prompt);
        }
        sendResponse({ status: 'success', data: summary });
      } catch (e) {
        sendResponse({ status: 'error', message: e.message });
      }
    })();
    return true;
  }

  // Route 3: Get an Explanation (Hybrid)
  else if (message.type === 'getExplanation') {
    (async () => {
      try {
        let explanation;
        // NEW IMPROVED PROMPT for better readability
        const prompt = `A user searched for "${message.originalQuery}". Explain in a short, helpful paragraph why exploring topics like "${message.suggestions.join(', ')}" is a logical and effective next step for their research. Use markdown for emphasis (*italic*) and (**bold**). Use line breaks (\n) to create short, readable paragraphs.`;

        if ('Writer' in self && await Writer.availability() === 'available') {
          explanation = (await (await Writer.create({ tone: 'neutral', length: 'short' })).write(prompt)).destroy();
        } else {
          explanation = await callCloudGemini(prompt);
        }
        sendResponse({ status: 'success', data: explanation });
      } catch (e) {
        sendResponse({ status: 'error', message: e.message });
      }
    })();
    return true;
  }
});

// NEW LISTENER: Detects when the user navigates to a new Google search page
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    // Check if the URL has changed and it's a Google search results page
    if (changeInfo.url && changeInfo.url.includes("google.com/search")) {
        // Send a message to the content script in that tab to re-run its logic
        chrome.tabs.sendMessage(tabId, { type: 'newSearchPage' });
    }
});