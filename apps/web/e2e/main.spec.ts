import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';

const plain = (text: string | null) => (text ?? '').replaceAll(' ', ' ').trim();
const price = async (page: Page) => plain(await page.getByTestId('price').textContent());
const total = async (page: Page) => plain(await page.getByTestId('draft-total').textContent());
/** The same button is in the panel on a computer and in the bottom bar on a phone. */
const addButton = (page: Page) =>
  page.getByRole('button', { name: /^(Добавить в оферту|В оферту)$/ }).filter({ visible: true });

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
});
test.afterEach(() => expect(errors).toEqual([]));

async function addClient(page: Page, name: string) {
  await page.goto('/clients');
  await page.getByRole('button', { name: 'Новый клиент' }).click();
  await page.getByLabel('Имя', { exact: true }).fill(name);
  await page.getByLabel('Телефон', { exact: true }).fill('069 123 456');
  await page.getByRole('button', { name: 'Добавить клиента' }).click();
  await expect(page.getByText(name)).toBeVisible();
}

async function pickClient(page: Page, name: string) {
  await page.getByRole('combobox', { name: 'Клиент' }).click();
  await page.getByPlaceholder('Имя, телефон, адрес').fill(name.toUpperCase());
  await page.getByRole('button', { name }).click();
}

test('from a client to a PDF', async ({ page }, info) => {
  const name = `Клиент ${info.project.name}`;
  await addClient(page, name);

  await page.goto('/');
  expect(await price(page)).toBe('5 859 лей');
  const assembly = page.getByRole('checkbox', { name: 'Сборка' });
  await assembly.click();
  await expect(page.getByTestId('price')).toHaveText(/6.009.лей/);
  await assembly.click();
  await expect(page.getByTestId('price')).toHaveText(/5.859.лей/);
  await addButton(page).click();
  await page.getByRole('button', { name: 'Дверь одностворчатая' }).click();
  await addButton(page).click();
  expect(await total(page)).toBe('13 768 лей');
  await page.getByRole('button', { name: '20%', exact: true }).click();
  expect(await total(page)).toBe('11 014 лей');

  await page.getByRole('button', { name: 'Сохранить оферту' }).click();
  await expect(page.getByText('Выберите клиента').first()).toBeVisible();
  await pickClient(page, name);
  await page.getByRole('button', { name: 'Сохранить оферту' }).click();

  await expect(page.getByRole('heading', { name: /^Оферта 2\d{3}-\d{3}$/ })).toBeVisible();
  await expect(page.getByText(/11.014.лей/).first()).toBeVisible();
  await expect(page.getByLabel('Текст сообщения')).toHaveValue(/Итого: 11.014.лей/);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Скачать PDF', exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^Оферта \d{4}-\d{3}\.pdf$/);
  const bytes = await readFile(await file.path());
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  expect(bytes.length).toBeGreaterThan(10_000);

  await page.getByRole('radio', { name: 'Română' }).click();
  await expect(page.getByLabel('Текст сообщения')).toHaveValue(/Total: 11.014.lei/);
  await expect(page.getByText('Ofertă comercială nr.').first()).toBeVisible();

  await page.getByRole('link', { name: 'Размеры для цеха' }).click();
  await expect(page.getByRole('cell', { name: 'Импост вертикальный' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Порог обычный' })).toBeVisible();
  await expect(page.getByText(/лей/)).toHaveCount(0);
  await expect(page.getByLabel('Текст сообщения')).toHaveValue(/^Размеры для цеха: оферта/);
  const sizes = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Скачать PDF', exact: true }).click();
  expect((await sizes).suggestedFilename()).toMatch(/^Размеры \d{4}-\d{3}\.pdf$/);

  await page.goto('/offers');
  await page.getByPlaceholder('Номер, клиент, телефон').fill(name);
  await expect(page.getByRole('listitem')).toHaveCount(1);
});

test('back and forward, also after a reload', async ({ page }) => {
  await page.goto('/');
  const back = page.getByRole('button', { name: 'Назад' });
  const forward = page.getByRole('button', { name: 'Вперёд' });
  await expect(back).toBeDisabled();
  await page.getByRole('button', { name: 'Конструктор' }).click();

  const width = page.getByLabel('Ширина');
  await width.click();
  await width.pressSequentially('1650');
  await page.getByRole('button', { name: 'Трёхстворчатое окно' }).click();
  await expect(width).toHaveValue('2000');
  await back.click();
  await expect(width).toHaveValue('1650');
  await page.reload();
  await expect(width).toHaveValue('1650');
  await back.click();
  await expect(width).toHaveValue('1300');
  await page.keyboard.press('ControlOrMeta+Shift+KeyZ');
  await expect(width).toHaveValue('1650');
  await page.keyboard.press('ControlOrMeta+KeyZ');
  await expect(width).toHaveValue('1300');
  await forward.click();
  await forward.click();
  await expect(width).toHaveValue('2000');
  await expect(forward).toBeDisabled();
});

test('an old offer keeps its price until a recalculation', async ({ page, baseURL }, info) => {
  const { prices } = await (await page.request.get('/api/v1/prices')).json();
  const name = `Старый ${info.project.name}`;
  await addClient(page, name);
  await page.goto('/');
  await addButton(page).click();
  await pickClient(page, name);
  const before = await total(page);
  await page.getByRole('button', { name: 'Сохранить оферту' }).click();
  const heading = page.getByRole('heading', { name: /^Оферта 2/ });
  await expect(heading).toBeVisible();

  await page.goto('/prices');
  const mount = page.getByLabel('Монтаж: цена', { exact: true });
  const old = Number(await mount.inputValue());
  await mount.fill(String(old + 100));
  await page.getByRole('button', { name: 'Сохранить прайс' }).click();
  await expect(page.getByText('Прайс сохранён').first()).toBeVisible();

  await page.goto('/offers');
  await page.getByPlaceholder('Номер, клиент, телефон').fill(name);
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await page.getByRole('button', { name: /Действия с офертой/ }).click();
  await page.getByRole('menuitem', { name: 'Изменить' }).click();
  await expect(page.getByRole('heading', { name: /Правка оферты/ })).toBeVisible();
  expect(await total(page)).toBe(before);

  await page.getByRole('button', { name: 'Пересчитать по новому прайсу' }).click();
  await page.getByRole('button', { name: 'Пересчитать', exact: true }).click();
  const after = await total(page);
  expect(after).not.toBe(before);
  await page.getByRole('button', { name: 'Назад' }).click();
  expect(await total(page)).toBe(before);
  await page.getByRole('button', { name: 'Вперёд' }).click();
  await page.getByRole('button', { name: 'Сохранить изменения' }).click();
  await expect(heading).toBeVisible();
  await expect(page.getByLabel('Текст сообщения')).toHaveValue(
    new RegExp(`Итого: ${after.replaceAll(' ', '.')}`),
  );

  const headers = { origin: baseURL! };
  await page.request.put('/api/v1/prices', { data: prices, headers });
});

test('a 100 % discount asks first', async ({ page }, info) => {
  const name = `Даром ${info.project.name}`;
  await addClient(page, name);
  await page.goto('/');
  await addButton(page).click();
  await pickClient(page, name);
  await page.getByRole('button', { name: '100%', exact: true }).click();
  expect(await total(page)).toBe('0 лей');
  await page.getByRole('button', { name: 'Сохранить оферту' }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.getByRole('button', { name: 'Отмена' }).click();
  await expect(page.getByRole('heading', { name: 'Новая оферта' })).toBeVisible();
});

test('a wrong size shows a message instead of a price', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Конструктор' }).click();
  await page.getByLabel('Ширина').fill('100');
  await expect(page.getByText('Ширина должна быть от 300 до 6000 мм')).toBeVisible();
  await page.getByRole('link', { name: 'Готово' }).filter({ visible: true }).click();
  await expect(page.getByText('Ширина должна быть от 300 до 6000 мм')).toBeVisible();
  await expect(addButton(page)).toBeDisabled();
});

test('the constructor goes on with the product and keeps it after leaving', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Конструктор' }).click();
  // The same window drawn by parts costs the same.
  await expect(page.getByTestId('price')).toHaveText(/5.859.лей/);
  await page.getByRole('button', { name: /^Часть колонка 1,/ }).click();
  await page.getByRole('button', { name: 'Поставить горизонтальный' }).click();
  await page.getByRole('button', { name: /^Часть колонка 1, ряд 2,/ }).click();
  await page.getByRole('radio', { name: 'Сэндвич-панель' }).click();
  await page.getByLabel('Ряд 2, мм').fill('500');
  await page.goto('/offers');
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Конструктор', pressed: true })).toBeVisible();
  await page.getByRole('button', { name: 'Конструктор' }).click();
  await expect(
    page.getByRole('button', { name: /^Часть колонка 1, ряд 2, 650 × 500/ }),
  ).toBeVisible();
});

for (const path of ['/', '/constructor', '/offers', '/clients', '/prices']) {
  test(`${path} fits the width of the screen`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });
}

test('warns when backups have stopped, and only then', async ({ page }) => {
  const warning = page.getByText(/резервная копия:/);
  await page.goto('/');
  await expect(page.getByTestId('price')).toBeVisible();
  await expect(warning).toHaveCount(0);

  await page.route('**/api/v1/backup-status', (route) =>
    route.fulfill({ json: { lastAt: '2026-11-30T01:00:00.000Z', stale: true } }),
  );
  await page.reload();
  await expect(warning).toContainText('Последняя удачная резервная копия: 30.11.2026');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0);
  await page.getByRole('link', { name: 'скачайте копию' }).click();
  await expect(page.getByRole('button', { name: 'Скачать копию' })).toBeVisible();
});
