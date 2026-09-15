import { getCleanTextFromHTML } from '../lib/text-utils.js';

test('getCleanTextFromHTML strips scripts and entities while keeping readable text', () => {
  const html = `
    <html>
      <head>
        <script>console.log('ignore this');</script>
        <style>.x { color: red; }</style>
      </head>
      <body>
        <h1>Hello</h1>
        <p>World &amp; more</p>
      </body>
    </html>
  `;

  const text = getCleanTextFromHTML(html);

  expect(text).toContain('Hello');
  expect(text).toContain('World & more');
  expect(text).not.toMatch(/console\.log|<script|<style/);
});

test('getCleanTextFromHTML returns empty string for empty input', () => {
  expect(getCleanTextFromHTML('')).toBe('');
});
