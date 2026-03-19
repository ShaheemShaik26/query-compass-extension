// Demo runtime: not a real LLM. Provides deterministic, template-based responses
// to allow end-to-end testing of the extension without heavy model files.

export async function createRuntime() {
  return {
    async loadModel(url) {
      // no-op for demo
      return true;
    },
    async generate(prompt, opts = {}) {
      // Very small heuristic generator: extract nouns/keywords and return JSON
      const qMatch = prompt.match(/search(ed|ed for)?:?\s*"([^"]+)"/i) || prompt.match(/searched for: "([^"]+)"/i);
      const base = (qMatch && qMatch[2]) ? qMatch[2] : (qMatch && qMatch[1]) ? qMatch[1] : null;
      const seed = base || 'topic';
      const keywords = seed.split(/\s+/).slice(0,3).map(s => s.replace(/[^a-zA-Z0-9]/g,'')).filter(Boolean);
      const gens = [
        `history of ${seed}`,
        `introduction to ${seed}`,
        `how ${seed} works`,
        `applications of ${seed}`,
        `tutorial ${seed}`
      ];
      // Return a JSON string expected by `extractJson` in the adapter
      const obj = {
        "Deepen the Topic": gens.slice(0,2),
        "Broaden the Topic": gens.slice(2,4),
        "Practical_Application": gens.slice(3,5)
      };
      return JSON.stringify(obj);
    }
  };
}
