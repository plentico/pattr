import { describe, it, expect } from 'vitest';
import { setupPattr } from './setup.js';

describe('Pico component prop spreads', () => {
    it('spreads fields before explicit props and component defaults', async () => {
        const { document, Pattr } = setupPattr(`<!DOCTYPE html>
            <html><head><script id="p-root-data" type="application/json">{
                "component": {"fields": {"title": "Spread", "paragraphs": ["A", "B"]}}
            }</script></head><body>
                <section p-scope="{...component?.fields}; title = 'Explicit'; paragraphs = []; count = paragraphs.length;">
                    <h2 id="title" p-text="title"></h2>
                    <p id="count" p-text="count"></p>
                </section>
            </body></html>
        `);

        await Pattr.start();

        expect(document.getElementById('title').innerText).toBe('Explicit');
        expect(document.getElementById('count').innerText).toBe('0');
    });

    it('keeps component defaults for missing spread objects and omitted fields', async () => {
        const { document, Pattr } = setupPattr(`<!DOCTYPE html>
            <html><head><script id="p-root-data" type="application/json">{
                "component": null
            }</script></head><body>
                <section p-scope="{...component?.fields}; title = 'Default'; paragraphs = []; count = paragraphs.length;">
                    <h2 id="title" p-text="title"></h2>
                    <p id="count" p-text="count"></p>
                </section>
            </body></html>
        `);

        await Pattr.start();

        expect(document.getElementById('title').innerText).toBe('Default');
        expect(document.getElementById('count').innerText).toBe('0');
    });

    it('refreshes spread props and restores defaults when fields disappear', async () => {
        const { document, Pattr } = setupPattr(`<!DOCTYPE html>
            <html><head><script id="p-root-data" type="application/json">{
                "fields": {"title": "Before", "paragraphs": ["One"]}
            }</script></head><body>
                <section p-scope="{...fields}; title = Object.prototype.hasOwnProperty.call(_p_target, 'title') ? title : 'Default';">
                    <h2 id="title" p-text="title"></h2>
                    <p id="count" p-text="paragraphs.length"></p>
                    <button id="change" p-on:click="fields = {paragraphs: ['One', 'Two']}">Change</button>
                </section>
            </body></html>
        `);

        await Pattr.start();
        document.getElementById('change').click();

        expect(document.getElementById('title').innerText).toBe('Default');
        expect(document.getElementById('count').innerText).toBe('2');
    });
});
