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
