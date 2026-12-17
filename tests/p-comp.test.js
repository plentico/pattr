import { describe, test, expect, vi } from 'vitest';
import { setupPattr } from './setup.js';

// Shared component registry (inert templates Pico would emit at the end of <body>)
const REGISTRY = `
  <template p-comp-src="hero">
    <section class="hero-comp">
      <h2 p-text="comp.fields.title"></h2>
      <input class="title-input" p-model="comp.fields.title">
      <button class="shout" p-on:click="comp.fields.title = comp.fields.title + '!'">Append !</button>
      <button class="remove-me" p-on:click="comps = comps.filter(c => c !== comp)">Remove me</button>
    </section>
  </template>
  <template p-comp-src="quote">
    <blockquote class="quote-comp" p-text="comp.fields.text"></blockquote>
  </template>
  <template p-comp-src="multi">
    <h3 class="multi-a" p-text="comp.fields.title"></h3>
    <p class="multi-b" p-text="comp.fields.text"></p>
  </template>
  <template p-comp-src="listy">
    <ul class="listy-comp">
      <template p-for="item of comp.fields.items">
        <li p-text="item"></li>
      </template>
    </ul>
  </template>
  <template p-comp-src="banner">
    <div class="banner" p-text="title"></div>
  </template>
  <template p-comp-src="other">
    <span class="other" p-text="title"></span>
  </template>
`;

const COMPS_DATA = {
  comps: [
    { name: 'hero', fields: { title: 'Welcome', text: 'Hero text' } },
    { name: 'quote', fields: { text: 'A nice quote' } }
  ]
};

function buildHtml({ data = {}, body = '' } = {}) {
  return `<!DOCTYPE html>
    <html>
      <head>
        <script id="p-root-data" type="application/json">${JSON.stringify(data)}</script>
      </head>
      <body>
        ${body}
        ${REGISTRY}
      </body>
    </html>
  `;
}

const COMPS_LOOP = `
  <div id="comps">
    <template p-for="comp of comps">
      <template p-comp="comp.name"></template>
    </template>
  </div>
`;

describe('p-comp directive', () => {
  describe('standalone anchors', () => {
    test('inflates a component from the registry after the anchor', async () => {
      const { document, Pattr } = setupPattr(buildHtml({
        data: { title: 'Hello', current: 'banner' },
        body: `<div id="slot"><template p-comp="current"></template></div>`
      }));

      await Pattr.start();

      const banner = document.querySelector('.banner');
      expect(banner).toBeTruthy();
      expect(banner.innerText).toBe('Hello');
      // No wrapper: the component root is a direct child of the anchor's parent
      expect(banner.parentElement.id).toBe('slot');
      // Anchor stays in the DOM, content inserted right after it
      const anchor = document.querySelector('template[p-comp]');
      expect(anchor).toBeTruthy();
      expect(anchor.nextElementSibling).toBe(banner);
    });

    test('renders nothing when the name is falsy', async () => {
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { document, Pattr } = setupPattr(buildHtml({
        data: { title: 'Hello', current: null },
        body: `<div id="slot"><template p-comp="current"></template></div>`
      }));

      await Pattr.start();

      expect(document.querySelector('#slot').children.length).toBe(1); // anchor only
      expect(errSpy).not.toHaveBeenCalled();
      errSpy.mockRestore();
    });
    test('swaps the component when the name changes', async () => {
      const { document, Pattr } = setupPattr(buildHtml({
        data: { title: 'Hello', current: 'banner' },
        body: `
          <div id="slot"><template p-comp="current"></template></div>
          <button id="to-other" p-on:click="current = 'other'">Other</button>
          <button id="to-banner" p-on:click="current = 'banner'">Banner</button>
        `
      }));

      await Pattr.start();
      expect(document.querySelector('.banner')).toBeTruthy();

      document.getElementById('to-other').click();
      expect(document.querySelector('.banner')).toBeFalsy();
      expect(document.querySelector('.other')).toBeTruthy();
      expect(document.querySelector('.other').innerText).toBe('Hello');

      document.getElementById('to-banner').click();
      expect(document.querySelector('.other')).toBeFalsy();
      expect(document.querySelector('.banner')).toBeTruthy();
    });

    test('removes the component when the name becomes falsy', async () => {
      const { document, Pattr } = setupPattr(buildHtml({
        data: { title: 'Hello', current: 'banner' },
        body: `
          <div id="slot"><template p-comp="current"></template></div>
          <button id="clear" p-on:click="current = null">Clear</button>
        `
      }));

      await Pattr.start();
      expect(document.querySelector('.banner')).toBeTruthy();

      document.getElementById('clear').click();
      expect(document.querySelector('.banner')).toBeFalsy();
      // Only the anchor remains
      expect(document.querySelector('#slot').children.length).toBe(1);
    });

    test('appears later when a falsy name resolves to a registered name', async () => {
      const { document, Pattr } = setupPattr(buildHtml({
        data: { title: 'Hello', current: null },
        body: `
          <div id="slot"><template p-comp="current"></template></div>
          <button id="set" p-on:click="current = 'banner'">Set</button>
        `
      }));

      await Pattr.start();
      expect(document.querySelector('.banner')).toBeFalsy();

      document.getElementById('set').click();
      expect(document.querySelector('.banner')).toBeTruthy();
      expect(document.querySelector('.banner').innerText).toBe('Hello');
    });

    test('logs an error for a missing registry entry and does not crash', async () => {
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { document, Pattr } = setupPattr(buildHtml({
        data: {},
        body: `<div id="slot"><template p-comp="'nope'"></template></div>`
      }));

      await Pattr.start();

      expect(errSpy).toHaveBeenCalledWith(
        expect.stringContaining('no component registered under name "nope"')
      );
      expect(document.querySelector('#slot').children.length).toBe(1); // anchor only
      errSpy.mockRestore();
    });

    test('warns when p-comp is used on a non-template element', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { Pattr } = setupPattr(buildHtml({
        data: {},
        body: `<div p-comp="'banner'"></div>`
      }));

      await Pattr.start();

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('p-comp is only supported on <template> elements'),
        expect.anything()
      );
      warnSpy.mockRestore();
    });
  });


  describe('inside p-for loops', () => {
    test('renders a component per item with loop scope bindings', async () => {
      const { document, Pattr } = setupPattr(buildHtml({
        data: COMPS_DATA,
        body: COMPS_LOOP
      }));

      await Pattr.start();

      const hero = document.querySelector('.hero-comp');
      const quote = document.querySelector('.quote-comp');
      expect(hero).toBeTruthy();
      expect(hero.querySelector('h2').innerText).toBe('Welcome');
      expect(quote).toBeTruthy();
      expect(quote.innerText).toBe('A nice quote');

      // No wrapper: component roots are direct children of the loop container
      expect(hero.parentElement.id).toBe('comps');
      expect(quote.parentElement.id).toBe('comps');

      // Anchors stay in the DOM, one per item
      expect(document.querySelectorAll('#comps > template[p-comp]').length).toBe(2);

      // Structure: p-for template, anchor, hero, anchor, quote
      const children = Array.from(document.getElementById('comps').children);
      expect(children[0].tagName).toBe('TEMPLATE'); // p-for
      expect(children[1].tagName).toBe('TEMPLATE'); // anchor 0
      expect(children[2].className).toBe('hero-comp');
      expect(children[3].tagName).toBe('TEMPLATE'); // anchor 1
      expect(children[4].className).toBe('quote-comp');
    });

    test('adds a component when an item is added', async () => {
      const { document, Pattr } = setupPattr(buildHtml({
        data: COMPS_DATA,
        body: COMPS_LOOP + `
          <button id="add" p-on:click="comps = [...comps, {name: 'quote', fields: {text: 'Added at runtime'}}]">Add</button>
        `
      }));

      await Pattr.start();
      document.getElementById('add').click();

      const quotes = document.querySelectorAll('.quote-comp');
      expect(quotes.length).toBe(2);
      expect(quotes[1].innerText).toBe('Added at runtime');

      // Order preserved: hero, quote, quote
      const children = Array.from(document.getElementById('comps').children);
      const rendered = children.filter(el => el.className);
      expect(rendered.map(el => el.className)).toEqual(['hero-comp', 'quote-comp', 'quote-comp']);
    });

    test('removes a component when its item is removed (button inside component)', async () => {
      const { document, Pattr } = setupPattr(buildHtml({
        data: COMPS_DATA,
        body: COMPS_LOOP
      }));

      await Pattr.start();
      document.querySelector('.hero-comp .remove-me').click();

      expect(document.querySelector('.hero-comp')).toBeFalsy();
      expect(document.querySelector('.quote-comp')).toBeTruthy();
      expect(document.querySelectorAll('#comps > template[p-comp]').length).toBe(1);
    });

    test('reorders components when items are reordered', async () => {
      const { document, Pattr } = setupPattr(buildHtml({
        data: COMPS_DATA,
        body: COMPS_LOOP + `
          <button id="reverse" p-on:click="comps = [...comps].reverse()">Reverse</button>
        `
      }));

      await Pattr.start();
      document.getElementById('reverse').click();

      const rendered = Array.from(document.getElementById('comps').children).filter(el => el.className);
      expect(rendered.map(el => el.className)).toEqual(['quote-comp', 'hero-comp']);
    });


    test('updates bindings inside a component without re-inflating it', async () => {
      const { document, Pattr } = setupPattr(buildHtml({
        data: COMPS_DATA,
        body: COMPS_LOOP
      }));

      await Pattr.start();

      const heroBefore = document.querySelector('.hero-comp');
      document.querySelector('.hero-comp .shout').click();

      const heroAfter = document.querySelector('.hero-comp');
      expect(heroAfter.querySelector('h2').innerText).toBe('Welcome!');
      // Field update did not tear down / re-inflate the component (local state preserved)
      expect(heroAfter).toBe(heroBefore);
    });

    test('retains focused component inputs during CMS data updates', async () => {
      const { document, Pattr } = setupPattr(buildHtml({
        data: COMPS_DATA,
        body: COMPS_LOOP
      }));

      await Pattr.start();
      const input = document.querySelector('.title-input');
      input.focus();

      const firstUpdate = JSON.parse(JSON.stringify(Pattr.data.comps));
      firstUpdate[0].fields.title = 'H';
      Pattr.data.comps = firstUpdate;
      Pattr.walkDom(Pattr.root, Pattr.data, false);
      expect(document.activeElement.classList.contains('title-input')).toBe(true);
      expect(document.querySelector('.hero-comp h2').innerText).toBe('H');

      document.activeElement.value = 'He';
      const secondUpdate = JSON.parse(JSON.stringify(Pattr.data.comps));
      secondUpdate[0].fields.title = document.activeElement.value;
      Pattr.data.comps = secondUpdate;
      Pattr.walkDom(Pattr.root, Pattr.data, false);

      expect(document.activeElement.classList.contains('title-input')).toBe(true);
      expect(document.querySelector('.hero-comp h2').innerText).toBe('He');
      expect(document.querySelector('.title-input').value).toBe('He');
    });

    test('keeps accepting input after the first keystroke', async () => {
      const { document, Pattr } = setupPattr(buildHtml({
        data: COMPS_DATA,
        body: COMPS_LOOP
      }));

      await Pattr.start();
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      const type = async value => {
        const input = document.activeElement?.classList.contains('title-input')
          ? document.activeElement
          : document.querySelector('.title-input');
        input.focus();
        input.value = value;
        input.dispatchEvent(new window.Event('input', { bubbles: true }));
        await frame();
      };

      await type('H');
      expect(document.activeElement.classList.contains('title-input')).toBe(true);
      await type('He');

      expect(Pattr.data.comps[0].fields.title).toBe('He');
      expect(document.querySelector('.hero-comp h2').innerText).toBe('He');
      expect(document.querySelector('.title-input').value).toBe('He');
    });

    test('does not duplicate components on unrelated state changes', async () => {
      const { document, Pattr } = setupPattr(buildHtml({
        data: { ...COMPS_DATA, count: 0 },
        body: COMPS_LOOP + `
          <button id="bump" p-on:click="count++">Bump</button>
        `
      }));

      await Pattr.start();
      document.getElementById('bump').click();
      document.getElementById('bump').click();

      expect(document.querySelectorAll('.hero-comp').length).toBe(1);
      expect(document.querySelectorAll('.quote-comp').length).toBe(1);
      expect(document.querySelectorAll('#comps > template[p-comp]').length).toBe(2);
    });

    test('renders multi-root components as siblings after the anchor', async () => {
      const { document, Pattr } = setupPattr(buildHtml({
        data: { comps: [{ name: 'multi', fields: { title: 'Title', text: 'Body' } }] },
        body: COMPS_LOOP
      }));

      await Pattr.start();

      const anchor = document.querySelector('#comps template[p-comp]');
      expect(anchor.nextElementSibling.className).toBe('multi-a');
      expect(anchor.nextElementSibling.nextElementSibling.className).toBe('multi-b');
      expect(document.querySelector('.multi-a').innerText).toBe('Title');
      expect(document.querySelector('.multi-b').innerText).toBe('Body');
    });

    test('hydrates nested p-for templates inside components', async () => {
      const { document, Pattr } = setupPattr(buildHtml({
        data: { comps: [{ name: 'listy', fields: { items: ['a', 'b'] } }] },
        body: COMPS_LOOP
      }));

      await Pattr.start();

      const items = document.querySelectorAll('.listy-comp li');
      expect(items.length).toBe(2);
      expect(items[0].innerText).toBe('a');
      expect(items[1].innerText).toBe('b');
    });

    test('works when the anchor is nested inside a loop item wrapper', async () => {
      const { document, Pattr } = setupPattr(buildHtml({
        data: COMPS_DATA,
        body: `
          <div id="comps">
            <template p-for="comp of comps">
              <div class="item">
                <template p-comp="comp.name"></template>
              </div>
            </template>
          </div>
        `
      }));

      await Pattr.start();

      const items = document.querySelectorAll('#comps > .item');
      expect(items.length).toBe(2);
      expect(items[0].querySelector('.hero-comp')).toBeTruthy();
      expect(items[1].querySelector('.quote-comp')).toBeTruthy();
      // Content is inside the wrapper, right after the anchor
      expect(items[0].querySelector('template[p-comp]').nextElementSibling.className).toBe('hero-comp');
    });

    test('stamps p-for-key on inflated component content to match loop siblings', async () => {
      const { document, Pattr } = setupPattr(buildHtml({
        data: COMPS_DATA,
        body: COMPS_LOOP
      }));

      await Pattr.start();

      const heroKey = document.querySelector('.hero-comp').getAttribute('p-for-key');
      const quoteKey = document.querySelector('.quote-comp').getAttribute('p-for-key');

      // Same scoped format the loop stamps on regular elements: <scopeId>:<index>
      expect(heroKey).toMatch(/^s\d+:0$/);
      expect(quoteKey).toMatch(/^s\d+:1$/);
      expect(heroKey.split(':')[0]).toBe(quoteKey.split(':')[0]);
    });

    test('restores focus and cursor for a p-model input inside a component after re-render', async () => {
      // Loop over primitives with a static component whose input edits the item
      // itself: each keystroke changes the item, so refreshLoop tears down and
      // re-inflates the component. The stamped p-for-key lets the rAF
      // focus-restoration lookup find the new input inside the re-inflated
      // content (previously the walk-up found no key and focus was dropped).
      const { window, document, Pattr } = setupPattr(buildHtml({
        data: { items: ['hello', 'world'] },
        body: `
          <div id="editors">
            <template p-for="[i, item] of items.entries()">
              <template p-comp="'editor'"></template>
            </template>
          </div>
          <template p-comp-src="editor">
            <div class="editor-comp"><input type="text" p-model="items[i]" /></div>
          </template>
        `
      }));

      await Pattr.start();

      const first = document.querySelectorAll('.editor-comp input')[0];
      expect(first.value).toBe('hello');

      // Place cursor at position 3 ("hel|lo") then simulate deleting one character
      first.value = 'helo';
      first.setSelectionRange(3, 3);
      first.dispatchEvent(new window.Event('input', { bubbles: true }));

      // rAF is polyfilled synchronously (tests/setup.js): by now the loop has
      // re-rendered and focus + cursor were restored to the new input
      const restored = document.querySelectorAll('.editor-comp input')[0];
      expect(restored.value).toBe('helo');
      expect(restored.selectionStart).toBe(3);
      expect(restored.selectionEnd).toBe(3);
      expect(document.activeElement).toBe(restored);
    });

  });


  describe('SSR hydration', () => {
    test('keeps sibling component classes isolated when one loop item changes', async () => {
      const { document, Pattr } = setupPattr(`<!DOCTYPE html>
        <html><head><script id="p-root-data" type="application/json">${JSON.stringify({
          blocks: [
            { name: 'text-panel', fields: { title: 'First', density: 'compact' } },
            { name: 'text-panel', fields: { title: 'Second', density: 'compact' } }
          ]
        })}</script></head><body>
          <button id="change-first" p-on:click="blocks = blocks.map((block, index) => index === 0 ? {...block, fields: {...block.fields, density: 'expanded'}} : block)">Change first</button>
          <main>
            <template p-for="block of blocks">
              <template p-comp="block.name"></template>
            </template>
            <template p-comp="block.name" p-for-key="s1:0" p-comp-node="text-panel" p-scope="block = blocks[0]"></template>
            <section p-comp-node="text-panel" p-for-key="s1:0" p-scope="{...block.fields}; density = Object.prototype.hasOwnProperty.call(_p_target, 'density') ? density : 'compact';">
              <h2 p-text="title">First</h2>
              <div class="panel compact" p-class="\`panel \${density}\`"></div>
            </section>
            <template p-comp="block.name" p-for-key="s1:1" p-comp-node="text-panel" p-scope="block = blocks[1]"></template>
            <section p-comp-node="text-panel" p-for-key="s1:1" p-scope="{...block.fields}; density = Object.prototype.hasOwnProperty.call(_p_target, 'density') ? density : 'compact';">
              <h2 p-text="title">Second</h2>
              <div class="panel expanded" p-class-ssr="panel expanded" p-class="\`panel \${density}\`"></div>
            </section>
          </main>
          <template p-comp-src="text-panel">
            <section p-scope="{...block.fields}; density = Object.prototype.hasOwnProperty.call(_p_target, 'density') ? density : 'compact';">
              <h2 p-text="title"></h2>
              <div class="panel" p-class="\`panel \${density}\`"></div>
            </section>
          </template>
        </body></html>
      `);

      await Pattr.start();
      const originalPanels = document.querySelectorAll('main .panel');
      expect(Array.from(originalPanels, panel => panel.className))
        .toEqual(['panel compact', 'panel compact']);

      document.getElementById('change-first').click();

      expect(Array.from(document.querySelectorAll('main .panel'), panel => panel.className))
        .toEqual(['panel expanded', 'panel compact']);
    });

    test('isolates adjacent identical components nested in another component', async () => {
      const { document, Pattr } = setupPattr(`<!DOCTYPE html>
        <html><head><script id="p-root-data" type="application/json">${JSON.stringify({
          content: { fields: { components: [
            { name: 'service-content', fields: { title: 'First', layout: 'article', variant: 'light' } },
            { name: 'service-content', fields: { title: 'Second', layout: 'centered', variant: 'surface' } }
          ] } }
        })}</script></head><body>
          <button id="change-first" p-on:click="const updated = content.fields.components.map((component, index) => index === 0 ? {...component, fields: {...component.fields, layout: 'narrow', variant: 'dark'}} : component); content = {...content, fields: {...content.fields, components: updated}}">Change first</button>
          <button id="change-second" p-on:click="const updated = content.fields.components.map((component, index) => index === 1 ? {...component, fields: {...component.fields, layout: 'narrow'}} : component); content = {...content, fields: {...content.fields, components: updated}}">Change second</button>
          <template p-comp="'page'"></template>
          <main p-comp-node="page">
            <template p-for="component of content.fields.components"><template p-comp="component.name"></template></template>
            <template p-comp="component.name" p-for-key="s1:0" p-comp-node="page" p-scope="component = content.fields.components[0]"></template>
            <section p-comp-node="service-content" p-for-key="s1:0" p-scope="{...component.fields}; layout = Object.prototype.hasOwnProperty.call(_p_target, 'layout') ? layout : 'narrow';">
              <div class="container article-grid" p-class-ssr="container article-grid" p-class="\`container \${layout === 'centered' ? 'narrow centered' : layout === 'narrow' ? 'narrow' : ''} \${layout === 'article' ? 'article-grid' : ''}\`"></div>
            </section>
            <template p-comp="component.name" p-for-key="s1:1" p-comp-node="page" p-scope="component = content.fields.components[1]"></template>
            <section p-comp-node="service-content" p-for-key="s1:1" p-scope="{...component.fields}; layout = Object.prototype.hasOwnProperty.call(_p_target, 'layout') ? layout : 'narrow';">
              <div class="container narrow centered" p-class-ssr="container narrow centered" p-class="\`container \${layout === 'centered' ? 'narrow centered' : layout === 'narrow' ? 'narrow' : ''} \${layout === 'article' ? 'article-grid' : ''}\`"></div>
            </section>
          </main>
          <template p-comp-src="page"><main><template p-for="component of content.fields.components"><template p-comp="component.name"></template></template></main></template>
          <template p-comp-src="service-content"><section class="content-section section-light" p-class-ssr="content-section section-light" p-class="\`content-section section-\${variant}\`" p-scope="{...component.fields}; layout = Object.prototype.hasOwnProperty.call(_p_target, 'layout') ? layout : 'narrow';"><h2 p-text="title"></h2><div class="container article-grid" p-class-ssr="container article-grid" p-class="\`container \${layout === 'centered' ? 'narrow centered' : layout === 'narrow' ? 'narrow' : ''} \${layout === 'article' ? 'article-grid' : ''}\`"></div></section></template>
        </body></html>
      `);

      await Pattr.start();
      expect(Array.from(document.querySelectorAll('section > div'), el => el.className))
        .toEqual(['container article-grid', 'container narrow centered']);

      document.getElementById('change-first').click();

      expect(Array.from(document.querySelectorAll('section > div'), el => el.className))
        .toEqual(['container narrow', 'container narrow centered']);
      expect(Array.from(document.querySelectorAll('main > section'), el => el.className))
        .toEqual(['content-section section-dark', 'content-section section-surface']);
      expect(Array.from(document.querySelectorAll('main > section > h2'), el => el.innerText))
        .toEqual(['First', 'Second']);

      document.getElementById('change-second').click();

      expect(Array.from(document.querySelectorAll('main > section > h2'), el => el.innerText))
        .toEqual(['First', 'Second']);
      expect(Array.from(document.querySelectorAll('section > div'), el => el.className))
        .toEqual(['container narrow', 'container narrow']);
      expect(Array.from(document.querySelectorAll('main > section'), el => el.className))
        .toEqual(['content-section section-dark', 'content-section section-surface']);
    });

    test('adopts standalone SSR siblings marked p-comp-node instead of re-inflating', async () => {
      const { document, Pattr } = setupPattr(buildHtml({
        data: { title: 'Hello', current: 'banner' },
        body: `
          <div id="slot">
            <template p-comp="current"></template>
            <div class="banner" p-comp-node="banner" id="ssr-banner" p-text="title"></div>
          </div>
        `
      }));

      await Pattr.start();

      // The SSR node is adopted (kept), not duplicated
      const banners = document.querySelectorAll('.banner');
      expect(banners.length).toBe(1);
      expect(banners[0].id).toBe('ssr-banner');
      // Its bindings were hydrated against scope
      expect(banners[0].innerText).toBe('Hello');
    });

    test('hydrates SSR components inside p-for without duplicating', async () => {
      const { document, Pattr } = setupPattr(buildHtml({
        data: COMPS_DATA,
        body: `
          <div id="comps">
            <template p-for="comp of comps">
              <template p-comp="comp.name"></template>
            </template>
            <template p-comp="comp.name" p-for-key="s3:0"></template>
            <section class="hero-comp" p-comp-node="hero" p-for-key="s3:0"><h2 p-text="comp.fields.title">SSR Hero</h2></section>
            <template p-comp="comp.name" p-for-key="s3:1"></template>
            <blockquote class="quote-comp" p-comp-node="quote" p-for-key="s3:1" p-text="comp.fields.text">SSR quote</blockquote>
          </div>
        `
      }));

      await Pattr.start();

      // No duplicates
      expect(document.querySelectorAll('.hero-comp').length).toBe(1);
      expect(document.querySelectorAll('.quote-comp').length).toBe(1);
      // Content ends up driven by scope data (same as any other loop re-render)
      expect(document.querySelector('.hero-comp h2').innerText).toBe('Welcome');
      expect(document.querySelector('.quote-comp').innerText).toBe('A nice quote');
      expect(document.querySelectorAll('#comps > template[p-comp]').length).toBe(2);
    });

    test('hydrates nested SSR dynamic components inside an outer component loop', async () => {
      const { document, Pattr } = setupPattr(buildHtml({
        data: { content: { type: 'page', fields: { components: [{ name: 'hero', fields: { title: 'Welcome', variant: 'dark', layout: 'narrow' } }] } } },
        registry: `
          <template p-comp-src="page">
            <template p-for="component of content.fields.components"><template p-comp="component.name"></template></template>
          </template>
          <template p-comp-src="hero">
            <section class="content-section section-light" p-scope="{...component.fields};title = Object.prototype.hasOwnProperty.call(_p_target, 'title') ? title : undefined;variant = Object.prototype.hasOwnProperty.call(_p_target, 'variant') ? variant : 'light';layout = Object.prototype.hasOwnProperty.call(_p_target, 'layout') ? layout : 'wide'" p-class="\`content-section section-\${variant}\`"><h2 p-text="title"></h2><div class="container" p-class="layout === 'narrow' ? 'narrow' : ''"></div></section>
          </template>
        `,
        body: `
          <div id="page">
            <template p-comp="content.type"></template>
            <template p-for="component of content.fields.components" p-comp-node="page"><template p-comp="component.name"></template></template>
            <template p-comp="component.name" p-for-key="s1:0" p-comp-node="hero" p-scope="component = content.fields.components[0]"></template>
            <section id="ssr" class="content-section section-dark" p-comp-node="hero" p-for-key="s1:0" p-scope="{...component.fields};title = Object.prototype.hasOwnProperty.call(_p_target, 'title') ? title : undefined;variant = Object.prototype.hasOwnProperty.call(_p_target, 'variant') ? variant : 'light';layout = Object.prototype.hasOwnProperty.call(_p_target, 'layout') ? layout : 'wide'" p-class="\`content-section section-\${variant}\`"><h2 p-text="title">Welcome</h2><div class="container narrow" p-class="layout === 'narrow' ? 'narrow' : ''"></div></section>
          </div>
        `
      }));

      await Pattr.start();

      expect(document.querySelectorAll('#page > section')).toHaveLength(1);
      expect(document.querySelector('#ssr').classList.contains('section-dark')).toBe(true);
      expect(document.querySelector('#ssr').classList.contains('section-light')).toBe(false);
      expect(document.querySelector('#ssr .container').classList.contains('narrow')).toBe(true);
    });

    test('hydrates scoped spread props and SSR classes without duplicating', async () => {
      const { document, Pattr } = setupPattr(buildHtml({
        data: { component: { name: 'hero', fields: { title: 'Welcome', variant: 'dark', layout: 'narrow' } } },
        registry: `
          <template p-comp-src="hero">
            <section class="content-section section-light" p-scope="{...component.fields};title = Object.prototype.hasOwnProperty.call(_p_target, 'title') ? title : undefined;variant = Object.prototype.hasOwnProperty.call(_p_target, 'variant') ? variant : 'light';layout = Object.prototype.hasOwnProperty.call(_p_target, 'layout') ? layout : 'wide'" p-class="\`content-section section-\${variant}\`">
              <h2 p-text="title">SSR Hero</h2>
              <div class="container" p-class="layout === 'narrow' ? 'narrow' : ''"></div>
            </section>
          </template>
        `,
        body: `
          <div id="comps">
            <template p-comp="component.name"></template>
            <section id="ssr" class="content-section section-dark" p-comp-node="hero" p-scope="{...component.fields};title = Object.prototype.hasOwnProperty.call(_p_target, 'title') ? title : undefined;variant = Object.prototype.hasOwnProperty.call(_p_target, 'variant') ? variant : 'light';layout = Object.prototype.hasOwnProperty.call(_p_target, 'layout') ? layout : 'wide'" p-class="\`content-section section-\${variant}\`">
              <h2 p-text="title">SSR Hero</h2>
              <div class="container narrow" p-class="layout === 'narrow' ? 'narrow' : ''"></div>
            </section>
          </div>
        `
      }));

      await Pattr.start();

      expect(document.querySelectorAll('#comps > section')).toHaveLength(1);
      expect(document.querySelector('#ssr').classList.contains('section-dark')).toBe(true);
      expect(document.querySelector('#ssr').classList.contains('section-light')).toBe(false);
      expect(document.querySelector('#ssr .container').classList.contains('narrow')).toBe(true);
    });

    test('stamps adopted SSR roots with component identity and loop scope', () => {
      const { document, Pattr } = setupPattr(buildHtml({
        body: `
          <div id="comps">
            <template p-comp="comp.name"></template>
            <section class="hero-comp" p-comp-node="hero" p-for-key="s3:0">
              <h2 p-text="comp.fields.title">SSR Hero</h2>
            </section>
          </div>
        `
      }));

      const scope = { comp: COMPS_DATA.comps[0] };
      Pattr.handleComp(document.querySelector('template[p-comp]'), scope, true);

      const hero = document.querySelector('.hero-comp');
      expect(hero._pCompRoot).toBe(true);
      expect(hero._scope).toBe(scope);
      expect(hero._scope.comp.fields.title).toBe('Welcome');
    });

    test('keeps nested loop content scoped to each adopted component item', async () => {
      const { document, Pattr } = setupPattr(buildHtml({
        data: { sections: [
          { title: 'First', paragraphs: ['First one', 'First two'] },
          { title: 'Second', paragraphs: ['Second one', 'Second two'] }
        ] },
        registry: `
          <template p-comp-src="split">
            <template p-for="section of sections"><div><h2 p-text="section.title"></h2><template p-for="paragraph of section.paragraphs"><p><span p-scope="content = paragraph" p-html="content"></span></p></template></div></template>
          </template>
        `,
        body: `
          <div id="page">
            <template p-comp="'split'"></template>
            <template p-for="section of sections" p-comp-node="split"><div><h2 p-text="section.title"></h2><template p-for="paragraph of section.paragraphs"><p><span p-scope="content = paragraph" p-html="content"></span></p></template></div></template>
            <div p-comp-node="split" p-for-key="s1:0"><h2 p-text="section.title">First</h2><template p-for="paragraph of section.paragraphs"><p><span p-scope="content = paragraph" p-html="content"></span></p></template><p p-for-key="s2:0"><span p-scope="content = paragraph" p-html="content">First one</span></p><p p-for-key="s2:1"><span p-scope="content = paragraph" p-html="content">First two</span></p></div>
            <div p-comp-node="split" p-for-key="s1:1"><h2 p-text="section.title">Second</h2><template p-for="paragraph of section.paragraphs"><p><span p-scope="content = paragraph" p-html="content"></span></p></template><p p-for-key="s3:0"><span p-scope="content = paragraph" p-html="content">Second one</span></p><p p-for-key="s3:1"><span p-scope="content = paragraph" p-html="content">Second two</span></p></div>
          </div>
        `
      }));

      const ssrSections = document.querySelectorAll('#page > div[p-for-key]');
      const ssrParagraphs = document.querySelectorAll('#page p[p-for-key]');
      await Pattr.start();

      const sections = document.querySelectorAll('#page > div[p-for-key]');
      expect(Array.from(sections)).toEqual(Array.from(ssrSections));
      expect(Array.from(document.querySelectorAll('#page p[p-for-key]'))).toEqual(Array.from(ssrParagraphs));
      expect(sections).toHaveLength(2);
      expect(Array.from(sections, section => ({
        heading: section.querySelector('h2').innerText,
        paragraphs: Array.from(section.querySelectorAll('p > span'), span => span.textContent)
      }))).toEqual([
        { heading: 'First', paragraphs: ['First one', 'First two'] },
        { heading: 'Second', paragraphs: ['Second one', 'Second two'] }
      ]);
    });

    test('adopted SSR content is torn down when the item is removed', async () => {
      const { document, Pattr } = setupPattr(buildHtml({
        data: COMPS_DATA,
        body: `
          <div id="comps">
            <template p-for="comp of comps">
              <template p-comp="comp.name"></template>
            </template>
            <template p-comp="comp.name" p-for-key="s3:0"></template>
            <section class="hero-comp" p-comp-node="hero" p-for-key="s3:0">
              <h2>SSR Hero</h2>
              <button class="remove-me" p-on:click="comps = comps.filter(c => c !== comp)">Remove me</button>
            </section>
            <template p-comp="comp.name" p-for-key="s3:1"></template>
            <blockquote class="quote-comp" p-comp-node="quote" p-for-key="s3:1">SSR quote</blockquote>
          </div>
        `
      }));

      await Pattr.start();
      document.querySelector('.hero-comp .remove-me').click();

      expect(document.querySelector('.hero-comp')).toBeFalsy();
      expect(document.querySelector('.quote-comp')).toBeTruthy();
    });
  });
});

