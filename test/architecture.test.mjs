/**
 * Правило зависимостей слоёв из AGENTS.md:
 *   presentation → application → adapters, все могут импортировать shared;
 *   временное исключение: application → presentation/telegram/presenters/*.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
const LAYERS = ['presentation', 'application', 'adapters', 'shared'];

/** Какие слои кому можно импортировать (кроме самого себя). */
const ALLOWED = {
  presentation: ['application', 'shared'],
  application: ['adapters', 'shared'],
  adapters: ['shared'],
  shared: [],
};
const PRESENTERS = path.join(SRC, 'presentation', 'telegram', 'presenters') + path.sep;

function filesIn(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? filesIn(path.join(dir, e.name)) : e.name.endsWith('.mjs') ? [path.join(dir, e.name)] : [],
  );
}

const layerOf = (file) => LAYERS.find((l) => file.startsWith(path.join(SRC, l) + path.sep)) ?? null;

test('импорты между слоями идут только в разрешённых направлениях', () => {
  const violations = [];
  for (const layer of LAYERS) {
    for (const file of filesIn(path.join(SRC, layer))) {
      const source = readFileSync(file, 'utf8');
      for (const [, spec] of source.matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+)'/g)) {
        const target = path.resolve(path.dirname(file), spec);
        const targetLayer = layerOf(target);
        if (!targetLayer || targetLayer === layer || ALLOWED[layer].includes(targetLayer)) continue;
        if (layer === 'application' && target.startsWith(PRESENTERS)) continue; // временное исключение
        violations.push(`${path.relative(SRC, file)} → ${path.relative(SRC, target)}`);
      }
    }
  }
  assert.deepEqual(violations, []);
});

test('presenter\'ы названы <команда>Presenter.mjs и экспортируют одноимённый объект', () => {
  for (const file of filesIn(PRESENTERS)) {
    const name = path.basename(file, '.mjs');
    if (name === 'numbers') continue; // общий помощник форматирования чисел
    assert.match(name, /^[a-z]+Presenter$/, file);
    assert.match(readFileSync(file, 'utf8'), new RegExp(`export const ${name} = \\{`), file);
  }
});

test('юзкейсы и адаптеры не содержат текстов для пользователя', () => {
  // Пользовательские тексты — кириллица в строковых литералах; комментарии не считаются.
  for (const layer of ['application', 'adapters']) {
    for (const file of filesIn(path.join(SRC, layer))) {
      const code = readFileSync(file, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '');
      const literals = [...code.matchAll(/(['`])((?:(?!\1).)*[а-яё](?:(?!\1).)*)\1/gi)].map((m) => m[2]);
      // В деталях для лога (details:) кириллица допустима — пользователь их не видит.
      const userFacing = literals.filter((s) => !code.includes(`details: \`${s}\``) && !code.includes(`details: '${s}'`));
      assert.deepEqual(userFacing, [], path.relative(SRC, file));
    }
  }
});
