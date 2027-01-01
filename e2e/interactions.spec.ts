import { test, expect } from "@playwright/test";

// 交互回归（production-readiness §2.4 关键路径补全）：语言切换、投票、收藏。
// 均基于 localStorage 本地态 + 同源 `/api/*` 云同步；每个用例前清空本地态，避免相互污染。

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try {
      localStorage.clear();
    } catch {
      /* 无痕模式下忽略 */
    }
  });
  await page.goto("/");
  await page.waitForSelector("#grid .card", { timeout: 30000 });
});

test("语言按钮按 zh → tw → en 循环并更新 html lang", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const lang = () => page.evaluate(() => document.documentElement.lang);

  expect(await lang()).toBe("zh");
  await page.locator("#lang-btn").click();
  expect(await lang()).toBe("zh-Hant");
  await page.locator("#lang-btn").click();
  expect(await lang()).toBe("en");
  await page.locator("#lang-btn").click();
  expect(await lang()).toBe("zh");
  expect(errors).toEqual([]);
});

test("投票可累加、可撤销，并写入本地状态", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const voteBtn = page.locator("#grid .card .vote-up").first();
  const name = await voteBtn.getAttribute("data-name");
  expect(name).toBeTruthy();

  await voteBtn.click();
  await expect(voteBtn).toHaveAttribute("data-voted", "true");
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("ash-votes") || "{}"));
  expect(Object.keys(stored)).toContain(name);

  // 撤销按钮在该票行出现，点击后计数归零且本地状态清空
  const row = page.locator(`#grid .card .card-vote:has(.vote-up[data-name="${name}"])`).first();
  await row.locator(".vote-undo").click();
  await expect(page.locator(`#grid .card .vote-up[data-name="${name}"]`).first()).toHaveAttribute("data-voted", "false");
  const after = await page.evaluate(() => localStorage.getItem("ash-votes") || "{}");
  expect(after).not.toContain(`"${name}"`);
  expect(errors).toEqual([]);
});

test("收藏可切换，并写入本地状态", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const favBtn = page.locator("#grid .card .fav-btn").first();
  const name = await favBtn.getAttribute("data-fav-name");
  expect(name).toBeTruthy();
  // 页面加载会把云端已收藏技能同步进本地态，故不能假设初始为「未收藏」：
  // 断言点击后的状态必须与点击前相反，且本地数组与按钮状态一致。
  const initial = (await favBtn.getAttribute("class"))?.includes("bookmarked") ?? false;
  const readFavs = () => page.evaluate(() => JSON.parse(localStorage.getItem("ash-favorites") || "[]"));

  await favBtn.click();
  if (initial) {
    await expect(favBtn).not.toHaveClass(/bookmarked/);
    expect(await readFavs()).not.toContain(name);
  } else {
    await expect(favBtn).toHaveClass(/bookmarked/);
    expect(await readFavs()).toContain(name);
  }

  await favBtn.click();
  if (initial) await expect(favBtn).toHaveClass(/bookmarked/);
  else await expect(favBtn).not.toHaveClass(/bookmarked/);
  const finalFavs = await readFavs();
  expect(finalFavs.includes(name)).toBe(initial);
  expect(errors).toEqual([]);
});

test("无匹配结果时显示空状态，一键清除筛选可恢复列表", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.locator("#search-input").fill("zzz-nonexistent-skill");
  await expect(page.locator("#empty-state")).toBeVisible({ timeout: 10000 });
  await page.locator("#clear-filters").click();
  await expect(page.locator("#empty-state")).toHaveCount(0);
  expect(await page.locator("#grid .card").count()).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test("收藏夹筛选在无收藏时显示空状态（内存过滤路径）", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const total = await page.locator("#grid .card").count();
  expect(total).toBeGreaterThan(0);
  await page.locator("#fav-toggle-btn").click();
  // 本地态已清空：仅看收藏必然无结果，应落到空状态而非残留旧卡片
  await expect(page.locator("#empty-state")).toBeVisible({ timeout: 10000 });
  await page.locator("#fav-toggle-btn").click();
  await expect(page.locator("#grid .card")).not.toHaveCount(0);
  expect(errors).toEqual([]);
});

test("详情弹窗可按 ESC 关闭并把焦点送回列表", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.locator("#grid .card .card-open").first().click();
  await expect(page.locator("#dialog.show")).toHaveCount(1, { timeout: 10000 });
  await page.keyboard.press("Escape");
  await expect(page.locator("#dialog.show")).toHaveCount(0, { timeout: 5000 });
  const focusInsideGrid = await page.evaluate(() => {
    const active = document.activeElement;
    const grid = document.getElementById("grid");
    return Boolean(active && grid && grid.contains(active));
  });
  expect(focusInsideGrid).toBe(true);
  expect(errors).toEqual([]);
});

test("分页可翻到第 2 页且内容与第 1 页不同", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const firstOnPage1 = await page.locator("#grid .card").first().getAttribute("data-name");
  const page2 = page.locator('#pager .pg-btn.num[data-page="1"]');
  await expect(page2).toBeVisible({ timeout: 10000 });
  await page2.click();
  await expect(page2).toHaveAttribute("aria-current", "page", { timeout: 10000 });
  const firstOnPage2 = await page.locator("#grid .card").first().getAttribute("data-name");
  expect(firstOnPage2).toBeTruthy();
  expect(firstOnPage2).not.toBe(firstOnPage1);
  expect(errors).toEqual([]);
});

test("标签筛选可收窄结果，再点一次恢复全量", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const total = await page.locator("#grid .card").count();
  const tag = page.locator('#tag-chips .chip:not(#tag-chip-all)').first();
  const tagName = await tag.getAttribute("data-tag");
  expect(tagName).toBeTruthy();
  await tag.click();
  await expect(tag).toHaveClass(/active/, { timeout: 10000 });
  const filtered = await page.locator("#grid .card").count();
  expect(filtered).toBeGreaterThan(0);
  expect(filtered).toBeLessThanOrEqual(total);
  await tag.click();
  await expect(tag).not.toHaveClass(/active/);
  expect(await page.locator("#grid .card").count()).toBe(total);
  expect(errors).toEqual([]);
});
