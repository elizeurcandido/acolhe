const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const KEY = 'acolhe-mvp-v11';
const INDEX = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
let server;
let browser;
let origin;

function child(id, overrides = {}) {
  const nome = id === 'crianca-a' ? 'Criança Fictícia A' : 'Criança Fictícia B';
  return {
    id,
    nome,
    nascimento: '2015-01-10',
    acolhimento: '2026-12-01',
    abrigo: 'Serviço Fictício',
    vara: 'Referência Jurídica Fictícia',
    mae: 'Familiar Fictício A',
    pai: 'Familiar Fictício B',
    motivo: 'Exemplo sintético',
    escola: 'Escola Fictícia',
    ubs: 'Unidade Fictícia',
    cras: 'Serviço Fictício de Referência',
    irmaos: '',
    medicacao: 'nao',
    piaContexto: `Contexto sintético de ${nome}.`,
    piaContextoFonte: 'Equipe Fictícia',
    piaContextoData: '2026-12-03',
    piaNaoSeAplica: { contribuicoes: true, revisoes: true },
    piaAportes: [],
    piaRevisoes: [],
    pia: [{
      area: 'Educação',
      situacao: 'Necessidade sintética de acompanhamento.',
      objetivo: 'Objetivo fictício de acompanhamento.',
      acao: 'Ação sintética de acompanhamento.',
      responsavel: 'Equipe Fictícia',
      prazo: '2027-02-01',
      monitoramento: 'Em acompanhamento',
      evidencia: 'Resultado fictício de teste.',
      revisadoEm: '2026-12-10',
      na: {}
    }],
    relatorio: `Relatório sintético de ${nome}.`,
    aprovacao: null,
    conferencia: null,
    ...overrides
  };
}

function state(children) {
  return {
    user: { nome: 'Profissional Sintético', funcao: 'Coordenação' },
    selectedId: children[0].id,
    children
  };
}

async function newPage(savedState, options = {}) {
  const context = options.context || await browser.newContext({ acceptDownloads: true });
  const ownsContext = !options.context;
  const page = await context.newPage();
  page.on('dialog', dialog => dialog.accept());
  if (options.blockPopups) {
    await page.addInitScript(() => { window.open = () => null; });
  }
  await page.goto(origin, { waitUntil: 'load' });
  if (savedState !== undefined) {
    await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [KEY, savedState]);
    await page.reload({ waitUntil: 'load' });
  }
  return { context, page, ownsContext };
}

async function closePage(session) {
  if (session.ownsContext) await session.context.close();
  else await session.page.close();
}

async function check(name, fn) {
  await fn();
  process.stdout.write(`PASS ${name}\n`);
}

async function startServer() {
  server = http.createServer((request, response) => {
    const pathname = new URL(request.url, 'http://127.0.0.1').pathname;
    if (pathname !== '/' && pathname !== '/index.html') {
      response.writeHead(404);
      response.end('Not found');
      return;
    }
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(INDEX);
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  origin = `http://127.0.0.1:${server.address().port}/`;
}

async function main() {
  const scripts = [...INDEX.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
  assert.equal(scripts.length, 2, 'expected two inline JavaScript blocks');
  scripts.forEach((match, index) => new vm.Script(match[1], { filename: `index-inline-${index + 1}.js` }));
  process.stdout.write('PASS sintaxe dos scripts JavaScript embutidos\n');

  await startServer();
  const systemChromium = ['/usr/bin/chromium', '/usr/bin/chromium-browser'].find(fs.existsSync);
  const launchOptions = { headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] };
  if (process.env.CHROMIUM_PATH) launchOptions.executablePath = process.env.CHROMIUM_PATH;
  else if (systemChromium) launchOptions.executablePath = systemChromium;
  browser = await chromium.launch(launchOptions);

  try {
    await check('pendências bloqueiam aprovação e “não se aplica” exige seleção explícita', async () => {
      const incomplete = child('crianca-a');
      incomplete.pia[0].evidencia = '';
      incomplete.pia[0].na = {};
      const session = await newPage(state([incomplete]));
      try {
        const { page } = session;
        await page.locator('nav.steps a[href="#secAprovacao"]').click();
        await page.evaluate(() => renderAprovacao());
        const pending = await page.evaluate(() => ({
          blockers: piaEstado(child()).bloqueantes,
          printDisabled: document.querySelector('#btnImprimir').disabled,
          message: document.querySelector('#statusAprovacao').textContent
        }));
        assert(pending.blockers.some(item => item.includes('Área 1: evidência / resultado')));
        assert.equal(pending.printDisabled, true);
        assert.match(pending.message, /aprovação e exportação bloqueadas/i);
        await page.locator('#btnAprovar').click();
        assert.equal(await page.evaluate(() => child().aprovacao), null, 'approval must not be saved while required fields are pending');

        await page.locator('nav.steps a[href="#secPia"]').click();
        await page.locator('[data-pia-na="0"][data-k-na="evidencia"]').check();
        await page.evaluate(() => renderAprovacao());
        const explicitNa = await page.evaluate(() => ({
          selected: child().pia[0].na.evidencia === true,
          blockers: piaEstado(child()).bloqueantes
        }));
        assert.equal(explicitNa.selected, true);
        assert.deepEqual(explicitNa.blockers, []);

        await page.evaluate(async () => {
          const c = child();
          c.conferencia = { hash: await hashConteudo(c), texto: 'Conferência sintética concluída.' };
          save();
          await renderAprovacao();
        });
        await page.locator('nav.steps a[href="#secAprovacao"]').click();
        await page.locator('#btnAprovar').click();
        const approved = await page.evaluate(async () => ({
          exists: !!child().aprovacao,
          valid: await aprovacaoValida(child()),
          printDisabled: document.querySelector('#btnImprimir').disabled
        }));
        assert.equal(approved.exists, true);
        assert.equal(approved.valid, true);
        assert.equal(approved.printDisabled, false);
      } finally {
        await closePage(session);
      }
    });

    await check('a seleção de cadastro mantém PIA e relatório isolados', async () => {
      const first = child('crianca-a', { mae: 'Mãe Sintética A' });
      const second = child('crianca-b', {
        mae: 'Mãe Sintética B',
        piaContexto: 'Contexto exclusivo sintético B.',
        relatorio: 'Relatório exclusivo sintético B.'
      });
      const session = await newPage(state([first, second]));
      try {
        const { page } = session;
        assert.equal(await page.locator('#piaContexto').inputValue(), first.piaContexto);
        assert.equal(await page.locator('#relatorio').inputValue(), first.relatorio);
        const sourceA = await page.locator('#piaIdentificacao').textContent();
        assert.match(sourceA, /Criança Fictícia A/);
        assert.match(sourceA, /Mãe Sintética A/);
        await page.locator('#listaCriancas .childbtn').nth(1).click();
        assert.equal(await page.locator('#piaContexto').inputValue(), second.piaContexto);
        assert.equal(await page.locator('#relatorio').inputValue(), second.relatorio);
        const sourceB = await page.locator('#piaIdentificacao').textContent();
        assert.match(sourceB, /Criança Fictícia B/);
        assert.match(sourceB, /Mãe Sintética B/);
        assert.doesNotMatch(sourceB, /Mãe Sintética A/);
        await page.locator('#listaCriancas .childbtn').nth(0).click();
        assert.equal(await page.locator('#piaContexto').inputValue(), first.piaContexto);
        assert.equal(await page.locator('#relatorio').inputValue(), first.relatorio);
      } finally {
        await closePage(session);
      }
    });

    await check('áreas, status e contribuições aceitam escolhas guiadas e valores personalizados no documento', async () => {
      const session = await newPage(state([child('crianca-a')]));
      try {
        const { page } = session;
        await page.locator('nav.steps a[href="#secPia"]').click();
        const source = await page.locator('#piaIdentificacao').textContent();
        assert.match(source, /Criança Fictícia A/);
        assert.match(source, /Familiar Fictício A/);
        assert.match(source, /Não informado no cadastro/);
        assert.equal(await page.locator('#pia-area-choice-0 option').count(), 10);
        assert.equal(await page.locator('#pia-status-choice-0 option').count(), 12);

        await page.locator('#pia-area-choice-0').selectOption('__outra__');
        await page.locator('[data-pia-custom-field="area"]').fill('Área Sintética Personalizada');
        await page.locator('#pia-status-choice-0').selectOption('__outra__');
        await page.locator('[data-pia-custom-field="monitoramento"]').fill('Status Sintético Personalizado');

        await page.locator('#piaAporteOrigem').selectOption('__outra__');
        await page.locator('#piaAporteOrigemOutro').fill('Origem Sintética Personalizada');
        await page.locator('#piaAporteFonte').fill('Participante Sintético');
        await page.locator('#piaAporteData').fill('2026-12-30');
        await page.locator('#piaAporteTexto').fill('Contribuição sintética de teste.');
        await page.locator('#btnPiaAporte').click();

        const result = await page.evaluate(() => {
          const c = child();
          return {
            area: c.pia[0].area,
            status: c.pia[0].monitoramento,
            origin: c.piaAportes[0]?.origem,
            preview: renderPiaDocumento(c, value => value, idade(c))
          };
        });
        assert.equal(result.area, 'Área Sintética Personalizada');
        assert.equal(result.status, 'Status Sintético Personalizado');
        assert.equal(result.origin, 'Origem Sintética Personalizada');
        assert.match(result.preview, /Criança Fictícia A/);
        assert.match(result.preview, /Familiar Fictício A/);
        assert.match(result.preview, /Área Sintética Personalizada/);
        assert.match(result.preview, /Status Sintético Personalizado/);
        assert.match(result.preview, /Origem Sintética Personalizada/);
      } finally {
        await closePage(session);
      }
    });

    await check('layout móvel do PIA mantém cartões, navegação e controlos utilizáveis sem overflow horizontal', async () => {
      const session = await newPage(state([child('crianca-a')]));
      try {
        const { page } = session;
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator('nav.steps a[href="#secPia"]').click();
        const metrics = await page.evaluate(() => {
          const card = document.querySelector('#piaBody .pia-card');
          const fields = document.querySelector('#piaBody .pia-card-fields');
          const select = document.querySelector('#pia-area-choice-0');
          const nav = document.querySelector('nav.steps a[href="#secPia"]');
          return {
            viewport: window.innerWidth,
            documentWidth: document.documentElement.scrollWidth,
            cardWidth: card.scrollWidth,
            cardClientWidth: card.clientWidth,
            columns: getComputedStyle(fields).gridTemplateColumns,
            selectHeight: select.getBoundingClientRect().height,
            navHeight: nav.getBoundingClientRect().height,
            cards: document.querySelectorAll('#piaBody .pia-card').length
          };
        });
        assert.equal(metrics.cards, 1);
        assert.equal(metrics.cardWidth, metrics.cardClientWidth);
        assert.ok(metrics.documentWidth <= metrics.viewport, `document overflow: ${metrics.documentWidth} > ${metrics.viewport}`);
        assert.ok(metrics.selectHeight >= 44, `select height ${metrics.selectHeight}px`);
        assert.ok(metrics.navHeight >= 44, `navigation height ${metrics.navHeight}px`);
        assert.equal(metrics.columns.split(' ').length, 1, `expected one mobile column, got ${metrics.columns}`);
      } finally {
        await closePage(session);
      }
    });

    await check('a recuperação preserva o valor inválido até o utilizador descarregar a cópia', async () => {
      const malformed = { user: null, children: [null], selectedId: null };
      const raw = JSON.stringify(malformed);
      const session = await newPage(malformed);
      try {
        const { page } = session;
        const before = await page.evaluate(key => ({
          visible: !document.querySelector('#storageRecovery').classList.contains('hidden'),
          stored: localStorage.getItem(key),
          freshDisabled: document.querySelector('#btnStartFreshStorage').disabled
        }), KEY);
        assert.equal(before.visible, true);
        assert.equal(before.stored, raw);
        assert.equal(before.freshDisabled, true);

        const [download] = await Promise.all([
          page.waitForEvent('download'),
          page.locator('#btnDownloadStorageRecovery').click()
        ]);
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'acolhe-ci-'));
        const file = path.join(directory, download.suggestedFilename());
        await download.saveAs(file);
        assert.equal(fs.readFileSync(file, 'utf8'), raw);
        const after = await page.evaluate(key => ({
          stored: localStorage.getItem(key),
          backupDownloaded: stateStorageBackupDownloaded,
          freshDisabled: document.querySelector('#btnStartFreshStorage').disabled
        }), KEY);
        assert.equal(after.stored, raw);
        assert.equal(after.backupDownloaded, true);
        assert.equal(after.freshDisabled, false);
        fs.rmSync(directory, { recursive: true, force: true });
      } finally {
        await closePage(session);
      }
    });

    await check('abas simultâneas não sobrescrevem um snapshot mais recente', async () => {
      const context = await browser.newContext();
      const firstPage = await context.newPage();
      const secondPage = await context.newPage();
      try {
        await firstPage.goto(origin, { waitUntil: 'load' });
        await firstPage.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [KEY, state([child('crianca-a')])]);
        await firstPage.reload({ waitUntil: 'load' });
        await secondPage.goto(origin, { waitUntil: 'load' });
        await firstPage.evaluate(() => { child().nome = 'Alteração Sintética da Aba A'; return save(); });
        await secondPage.waitForFunction(() => stateStorageConflict === true);
        const result = await secondPage.evaluate(() => {
          child().nome = 'Alteração Sintética da Aba B';
          const saved = save();
          return { saved, storedName: JSON.parse(localStorage.getItem(KEY)).children[0].nome, conflict: stateStorageConflict };
        });
        assert.equal(result.saved, false);
        assert.equal(result.storedName, 'Alteração Sintética da Aba A');
        assert.equal(result.conflict, true);
      } finally {
        await context.close();
      }
    });

    await check('datas impossíveis, IDs maliciosos e nomes acessíveis são tratados com segurança', async () => {
      const invalidDate = child('crianca-a', { piaContextoData: '2026-02-31' });
      let session = await newPage(state([invalidDate]));
      try {
        const result = await session.page.evaluate(() => ({
          blockers: piaEstado(child()).bloqueantes,
          preview: renderPiaDocumento(child(), value => value, null)
        }));
        assert(result.blockers.some(item => item.includes('Síntese técnica: data do registro: data inválida')));
        assert.match(result.preview, /PENDENTE — data inválida/);
      } finally {
        await closePage(session);
      }

      const malicious = 'fictitious"><svg onload="window.__xss=1">';
      const hostile = child(malicious);
      hostile.id = malicious;
      session = await newPage(state([hostile]));
      try {
        await session.page.waitForTimeout(50);
        const inert = await session.page.evaluate(() => ({
          fired: !!window.__xss,
          svg: !!document.querySelector('#listaCriancas svg'),
          dataId: document.querySelector('#listaCriancas button').dataset.id
        }));
        assert.equal(inert.fired, false);
        assert.equal(inert.svg, false);
        assert.equal(inert.dataId, malicious);

        await session.page.locator('nav.steps a[href="#secCadastro"]').click();
        const ui = await session.page.evaluate(() => ({
          hidden: document.querySelector('#secCadastro').classList.contains('fechado'),
          unlabeled: Array.from(document.querySelectorAll('input,select,textarea'))
            .filter(element => element.type !== 'hidden' && !element.labels?.length && !element.getAttribute('aria-label') && !element.getAttribute('aria-labelledby'))
            .map(element => element.id || element.dataset.f || element.tagName)
        }));
        assert.equal(ui.hidden, false);
        assert.deepEqual(ui.unlabeled, []);
      } finally {
        await closePage(session);
      }
    });

    await check('o documento aprovado tem conteúdo no modo de impressão e ao abrir', async () => {
      const session = await newPage(state([child('crianca-a')]));
      try {
        const { page } = session;
        await page.evaluate(async () => {
          const c = child();
          c.conferencia = { hash: await hashConteudo(c), texto: 'Conferência sintética concluída.' };
          c.aprovacao = { aprovador: 'Aprovador Sintético', funcao: 'Coordenação', quando: '2026-12-31 12:00', hash: '' };
          c.aprovacao.hash = await hashVersao(c);
          await renderAprovacao();
        });
        await page.locator('nav.steps a[href="#secDoc"]').click();
        await page.emulateMedia({ media: 'print' });
        const printable = await page.evaluate(() => ({
          app: getComputedStyle(document.querySelector('#app')).display,
          section: getComputedStyle(document.querySelector('#secDoc')).display,
          text: document.querySelector('#docFinal').textContent
        }));
        assert.equal(printable.app, 'block');
        assert.equal(printable.section, 'block');
        assert.match(printable.text, /Relatório sintético de Criança Fictícia A/);

        await page.emulateMedia({ media: 'screen' });
        const popupPromise = page.waitForEvent('popup');
        await page.locator('#btnImprimir').click();
        const popup = await popupPromise;
        await popup.locator('#docFinal').waitFor({ state: 'attached' });
        const opened = await popup.locator('#docFinal').textContent();
        assert.match(opened, /Relatório sintético de Criança Fictícia A/);
        await popup.emulateMedia({ media: 'print' });
        assert.notEqual(await popup.locator('#docFinal').evaluate(element => getComputedStyle(element).display), 'none');
        await popup.close();
      } finally {
        await closePage(session);
      }
    });

    await check('exportações oferecem HTML quando o navegador bloqueia pop-ups', async () => {
      const session = await newPage(state([child('crianca-a')]), { blockPopups: true });
      try {
        const { page } = session;
        await page.locator('#listaCriancas .childbtn').first().click();
        await page.locator('nav.steps a[href="#secMedOrientador"]').click();
        let downloadPromise = page.waitForEvent('download');
        await page.locator('#btnBaixarMed').click();
        assert.equal((await downloadPromise).suggestedFilename(), 'ficha-medicacao-orientador.html');

        await page.evaluate(async () => {
          const c = child();
          c.conferencia = { hash: await hashConteudo(c), texto: 'Conferência sintética concluída.' };
          c.aprovacao = { aprovador: 'Aprovador Sintético', funcao: 'Coordenação', quando: '2026-12-31 12:00', hash: '' };
          c.aprovacao.hash = await hashVersao(c);
          save();
          await renderAprovacao();
        });
        await page.locator('nav.steps a[href="#secDoc"]').click();
        downloadPromise = page.waitForEvent('download');
        await page.locator('#btnImprimir').click();
        assert.equal((await downloadPromise).suggestedFilename(), 'relatorio-final.html');
        downloadPromise = page.waitForEvent('download');
        await page.locator('#btnBaixarPia').click();
        assert.equal((await downloadPromise).suggestedFilename(), 'pia-completo.html');
      } finally {
        await closePage(session);
      }
    });
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
