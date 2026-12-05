import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  PENDING_TAB_MESSAGE,
  shouldAutoOpenLichess,
  openPendingLichessTab,
  finalizeLichessTab,
  closePendingLichessTab,
} from "../src/ui/lichessTab.js";

function createFakeTab() {
  const writtenChunks = [];
  return {
    closed: false,
    location: { href: "about:blank" },
    document: {
      open() {},
      write(chunk) {
        writtenChunks.push(chunk);
      },
      close() {},
    },
    close() {
      this.closed = true;
    },
    getWrittenHtml() {
      return writtenChunks.join("");
    },
  };
}

describe("lichessTab", () => {
  it("detects when action requires auto-opening Lichess", () => {
    assert.equal(shouldAutoOpenLichess("lichess"), true);
    assert.equal(shouldAutoOpenLichess("editor"), true);
    assert.equal(shouldAutoOpenLichess("show"), false);
  });

  it("writes the converting message immediately so the tab is never blank", () => {
    const fakeTab = createFakeTab();
    const handle = openPendingLichessTab(() => fakeTab);

    assert.equal(handle.blocked, false);
    assert.ok(handle.tab.getWrittenHtml().includes(PENDING_TAB_MESSAGE));
  });

  it("navigates the pending tab to Lichess when conversion completes", () => {
    const fakeTab = createFakeTab();
    const handle = openPendingLichessTab(() => fakeTab);
    const targetUrl = "https://lichess.org/analysis/8/8/8/8/8/8/8/8_w_-_-_0_1";

    const result = finalizeLichessTab(handle, targetUrl);
    assert.deepEqual(result, { navigated: true, blocked: false });
    assert.equal(fakeTab.location.href, targetUrl);
  });

  it("reports blocked when the browser blocks popup opening", () => {
    const handle = openPendingLichessTab(() => null);
    assert.equal(handle.blocked, true);

    const result = finalizeLichessTab(handle, "https://lichess.org/analysis/test");
    assert.deepEqual(result, { navigated: false, blocked: true });
  });

  it("closes the pending tab if conversion fails", () => {
    const fakeTab = createFakeTab();
    const handle = openPendingLichessTab(() => fakeTab);

    closePendingLichessTab(handle);
    assert.equal(fakeTab.closed, true);
  });
});
