import test from 'node:test';
import assert from 'node:assert/strict';
import { HF_COMMENTS, pageText, parseFeed } from '../scripts/web.mjs';

test('a page gives its main text, without menus, scripts and markup', () => {
  const html = `<nav>Menu</nav><main><!-- it's --><header>Share</header><h1>GPT&#8209;6.3</h1><script>var a = "<p>no</p>"</script>
    <div class="[&>a]:hidden">Fast&#8203;er &amp; cheaper<span> (opens in a new window)</span>: 1,353&nbsp;tokens</div></main><footer>Legal</footer>`;
  assert.equal(pageText(html), 'GPT‑6.3 Faster & cheaper : 1,353 tokens');
  assert.equal(pageText('<p>no main element</p>'), '');
});
test('a feed entry keeps its short snippet and gives its full text', () => {
  const [entry] = parseFeed(`<rss><item><title>Charts</title><link>https://example.org/a</link><description>Short.</description>
    <content:encoded><![CDATA[<p>Full &#8220;text&#8221;</p><script>x()</script><p>More</p>]]></content:encoded></item></rss>`);
  assert.deepEqual([entry.snippet, entry.text], ['Short.', 'Full “text” More']);
});
test('Atom text that is escaped twice becomes plain text', () => {
  const [entry] = parseFeed('<feed><entry><title>A</title><link href="https://example.org/b"/><summary type="html">&lt;p&gt;Claude &amp;amp; GPT&lt;/p&gt;</summary></entry></feed>');
  assert.equal(entry.text, 'Claude & GPT');
});
test('comments on a Hugging Face post stay out, and if their place is unknown the post has no text', () => {
  const page = (target) => `<main><p>Our model is fast.</p> <div class="SVELTE_HYDRATER contents" data-target="${target}"><p>Buy mine!</p></div></main>`;
  assert.equal(pageText(page('DiscussionEvents'), HF_COMMENTS), 'Our model is fast.');
  assert.equal(pageText(page('NewComments'), HF_COMMENTS), '');
});
