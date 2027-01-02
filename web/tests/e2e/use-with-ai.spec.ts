// The "Use with AI" page (docs/design/use-with-ai.md): reached from the menu, with commands
// that are easy to copy.
import { expect, test } from "./site";

const COMMAND = "claude mcp add --scope user climate-diary -- uvx climate-diary-mcp";

test("the menu leads to the page, which gives the steps and answers", async ({
  page,
  isMobile,
}) => {
  await page.goto("/about/");
  if (isMobile) await page.getByRole("button", { name: "Menu" }).tap();
  const link = page.getByRole("link", { name: "Use with AI" });
  await (isMobile ? link.tap() : link.click());
  await expect(page).toHaveURL(/\/use-with-ai\/$/);
  await expect(page.getByRole("heading", { level: 1, name: "Use with AI" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Download the install file" })).toHaveAttribute(
    "href",
    /\/releases\/download\/mcp-v[\d.]+\/climate-diary-mcp-[\d.]+\.mcpb$/,
  );
  await expect(page.locator("[data-examples] dt")).toHaveCount(3);
  await expect(page.locator("[data-examples] dd").first()).toContainText("°C per decade");
});

test("a command is copied with its button", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/use-with-ai/");
  const button = page.getByRole("button", { name: "Copy: Claude Code" });
  await button.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "Copied" })).toHaveCount(1);
  await expect(button).toHaveText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(COMMAND);
  await expect(button).toHaveText("Copy");
});

test("a command is selected by the keyboard, and where copying is refused", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error("refused"));
  });
  await page.goto("/use-with-ai/");
  const selected = () => page.evaluate(() => getSelection()?.toString().trim());
  const command = page.getByRole("group", { name: "Command: Claude Code" });
  await command.focus();
  expect(await selected()).toBe(COMMAND);
  await page.evaluate(() => getSelection()?.removeAllRanges());
  await page.getByRole("button", { name: "Copy: Claude Code" }).press("Enter");
  await expect.poll(selected).toBe(COMMAND);
});
