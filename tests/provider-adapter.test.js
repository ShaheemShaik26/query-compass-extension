import { generateHeuristicExpansions, categorizeSuggestions } from '../adapters/provider-adapter.js';

test('generateHeuristicExpansions produces templates containing query', () => {
  const q = 'greek mythology';
  const res = generateHeuristicExpansions(q);
  expect(Array.isArray(res)).toBe(true);
  expect(res.some(s => s.includes(q))).toBe(true);
});

test('categorizeSuggestions classifies suggestions', () => {
  const q = 'python programming';
  const raw = [
    'history of python programming',
    'python programming tutorial',
    'what is python programming',
    'applications of python programming'
  ];
  const cat = categorizeSuggestions(raw, q);
  expect(cat).toHaveProperty('Deepen_the_Topic');
  expect(cat).toHaveProperty('Broaden_the_Topic');
  expect(cat).toHaveProperty('Practical_Application');
  expect(cat.Practical_Application.length).toBeGreaterThan(0);
});
